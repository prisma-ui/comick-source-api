import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  getAllSourceInfo,
  getAllScrapers,
  getScraper,
  getScraperByName,
} from "@/lib/scrapers";
import { BaseScraper } from "@/lib/scrapers/base";
import {
  getAllFrontpageInfo,
  getFrontpage,
  getFrontpageSourceIds,
} from "@/lib/frontpages";
import { SHUTDOWN_SOURCE_IDS } from "@/lib/shutdown-sources";
import {
  checkAllSourcesHealth,
  SourceHealthResult,
} from "@/lib/utils/source-health";
import { openApiSpec, renderHomeHtml, swaggerDocsHtml } from "./docs";

export type Bindings = {
  CORS_ORIGIN?: string;
};

const SCRAPER_TIMEOUT_MS = 20000;
const SEARCH_CONCURRENCY = 8;
const HEALTH_CACHE_DURATION_MS = 5 * 60 * 1000;
const HEALTH_KEEP_ALIVE_MS = 5000;

interface StreamingSearchResult {
  source: string;
  results: unknown[];
  error?: string;
  done: boolean;
}

interface FinalSummary {
  done: true;
  totalSources: number;
  completedSources: number;
  failedSources: number;
}

// Health cache shared across requests in long-running VPS process or warm Worker isolate
let cachedHealth: {
  data: Record<string, SourceHealthResult>;
  timestamp: number;
} | null = null;
let inflightHealth: Promise<Record<string, SourceHealthResult>> | null = null;

async function searchWithTimeout(
  scraper: BaseScraper,
  query: string,
  timeoutMs: number,
): Promise<StreamingSearchResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const results = await Promise.race([
      scraper.search(query),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () => {
          reject(new Error(`Timeout after ${timeoutMs}ms`));
        });
      }),
    ]);

    return {
      source: scraper.getName(),
      results,
      done: false,
    };
  } catch (error) {
    console.error(`[Search] Error searching ${scraper.getName()}:`, error);
    return {
      source: scraper.getName(),
      results: [],
      error: error instanceof Error ? error.message : "Search failed",
      done: false,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

function handleAllSourcesSearch(query: string): Response {
  const scrapers = getAllScrapers();
  let completedCount = 0;
  let failedCount = 0;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const queue = [...scrapers];

      const worker = async () => {
        while (queue.length > 0) {
          const scraper = queue.shift();
          if (!scraper) return;

          const result = await searchWithTimeout(
            scraper,
            query,
            SCRAPER_TIMEOUT_MS,
          );

          completedCount++;
          if (result.error) {
            failedCount++;
          }

          controller.enqueue(encoder.encode(JSON.stringify(result) + "\n"));
        }
      };

      await Promise.all(
        Array.from(
          { length: Math.min(SEARCH_CONCURRENCY, scrapers.length) },
          worker,
        ),
      );

      const summary: FinalSummary = {
        done: true,
        totalSources: scrapers.length,
        completedSources: completedCount,
        failedSources: failedCount,
      };
      controller.enqueue(encoder.encode(JSON.stringify(summary) + "\n"));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

async function runHealthCheck(): Promise<Record<string, SourceHealthResult>> {
  const scrapers = getAllScrapers().filter(
    (scraper) => !SHUTDOWN_SOURCE_IDS.has(scraper.getId()),
  );
  const healthMap = await checkAllSourcesHealth(scrapers);
  return Object.fromEntries(healthMap);
}

function streamHealthJson(produce: () => Promise<unknown>): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(" "));
      const keepAlive = setInterval(
        () => controller.enqueue(encoder.encode(" ")),
        HEALTH_KEEP_ALIVE_MS,
      );
      try {
        controller.enqueue(encoder.encode(JSON.stringify(await produce())));
      } catch (error: unknown) {
        console.error("Health check error:", error);
        controller.enqueue(
          encoder.encode(
            JSON.stringify({
              error:
                error instanceof Error
                  ? error.message
                  : "Failed to check source health",
            }),
          ),
        );
      } finally {
        clearInterval(keepAlive);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

const app = new Hono<{ Bindings: Bindings }>();

// Global CORS for all API endpoints (works on both VPS and Cloudflare Workers)
app.use(
  "/api/*",
  cors({
    origin: (origin, c) => {
      const envOrigin: string =
        (c.env as Bindings | undefined)?.CORS_ORIGIN ||
        (typeof process !== "undefined" ? process.env?.CORS_ORIGIN : undefined) ||
        "*";
      if (envOrigin === "*") return "*";
      const allowed = envOrigin.split(",").map((s: string) => s.trim());
      return allowed.includes(origin) ? origin : allowed[0];
    },
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400,
  }),
);

// Landing & Interactive Docs
app.get("/", (c) => {
  const sources = getAllSourceInfo();
  const frontpageIds = getFrontpageSourceIds();
  return c.html(renderHomeHtml(sources.length, frontpageIds));
});

app.get("/openapi.json", (c) => c.json(openApiSpec));
app.get("/docs", (c) => c.html(swaggerDocsHtml));

// GET /api/ping — Fast zero-network liveness probe
app.get("/api/ping", (c) => {
  return c.json(
    {
      status: "ok",
      timestamp: new Date().toISOString(),
    },
    200,
    {
      "Cache-Control": "no-store",
    },
  );
});

// GET /api/sources
app.get("/api/sources", (c) => {
  try {
    const sources = getAllSourceInfo();
    return c.json({ sources });
  } catch (error: unknown) {
    console.error("Sources error:", error);
    return c.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to fetch sources",
      },
      500,
    );
  }
});

// POST /api/search
app.post("/api/search", async (c) => {
  let body: { query?: string; source?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON request body" }, 400);
  }

  try {
    const { query, source } = body;

    if (!query || !query.trim()) {
      return c.json({ error: "Search query is required" }, 400);
    }

    if (!source || source === "all") {
      return handleAllSourcesSearch(query.trim());
    }

    const scraper = getScraperByName(source);
    if (!scraper) {
      const availableSources = getAllScrapers().map((s) => s.getId());
      return c.json(
        {
          error: `Unsupported source. Available sources: ${availableSources.join(", ")}`,
        },
        400,
      );
    }

    const results = await scraper.search(query.trim());
    return c.json({ results, source: scraper.getName() });
  } catch (error: unknown) {
    console.error("Search error:", error);
    return c.json(
      { error: error instanceof Error ? error.message : "Failed to search" },
      500,
    );
  }
});

// POST /api/chapters
app.post("/api/chapters", async (c) => {
  let body: { url?: string; source?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON request body" }, 400);
  }

  try {
    const { url, source } = body;

    if (!url) {
      return c.json({ error: "URL is required" }, 400);
    }

    let scraper = source ? getScraperByName(source) : undefined;
    if (!scraper) {
      scraper = getScraper(url);
    }

    if (!scraper) {
      return c.json(
        {
          error:
            "No scraper found for this URL. Please provide a valid manga URL or source name.",
        },
        400,
      );
    }

    const chapters = await scraper.getChapterList(url);
    return c.json({
      chapters,
      source: scraper.getName(),
      totalChapters: chapters.length,
    });
  } catch (error: unknown) {
    console.error("Chapters error:", error);
    return c.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to fetch chapters",
      },
      500,
    );
  }
});

// GET /api/health
function handleHealthGet() {
  const now = Date.now();
  if (cachedHealth && now - cachedHealth.timestamp < HEALTH_CACHE_DURATION_MS) {
    return new Response(
      JSON.stringify({
        sources: cachedHealth.data,
        cached: true,
        cacheAge: Math.floor((now - cachedHealth.timestamp) / 1000),
      }),
      {
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  return streamHealthJson(async () => {
    if (!inflightHealth) {
      inflightHealth = runHealthCheck().finally(() => {
        inflightHealth = null;
      });
    }
    const healthResults = await inflightHealth;
    cachedHealth = { data: healthResults, timestamp: Date.now() };
    return { sources: healthResults, cached: false };
  });
}

app.get("/api/health", () => handleHealthGet());

// POST /api/health — Force refresh cache
app.post("/api/health", () => {
  cachedHealth = null;
  return handleHealthGet();
});

// GET /api/frontpage
app.get("/api/frontpage", (c) => {
  try {
    const frontpages = getAllFrontpageInfo();
    return c.json({
      sources: frontpages,
      sourceIds: getFrontpageSourceIds(),
    });
  } catch (error: unknown) {
    console.error("[Frontpage] Error getting frontpage info:", error);
    return c.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to get frontpage info",
      },
      500,
    );
  }
});

// POST /api/frontpage
app.post("/api/frontpage", async (c) => {
  let body: {
    source?: string;
    section?: string;
    page?: number;
    limit?: number;
    days?: number;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON request body" }, 400);
  }

  try {
    const { source, section, page, limit, days } = body;

    if (!source) {
      return c.json({ error: "Source is required" }, 400);
    }

    if (!section) {
      return c.json({ error: "Section is required" }, 400);
    }

    const frontpage = getFrontpage(source);
    if (!frontpage) {
      const availableSources = getFrontpageSourceIds();
      return c.json(
        {
          error: `Source "${source}" does not have frontpage support. Available sources: ${availableSources.join(", ")}`,
        },
        400,
      );
    }

    const availableSections = frontpage.getAvailableSections();
    const sectionConfig = availableSections.find((s) => s.id === section);
    if (!sectionConfig) {
      return c.json(
        {
          error: `Unknown section "${section}". Available sections: ${availableSections.map((s) => s.id).join(", ")}`,
        },
        400,
      );
    }

    const sectionData = await frontpage.fetchSection(section, {
      page: page || 1,
      limit: limit || 30,
      days: days || 7,
    });

    return c.json({
      source: frontpage.getSourceId(),
      sourceName: frontpage.getSourceName(),
      section: sectionData,
      fetchedAt: Date.now(),
    });
  } catch (error: unknown) {
    console.error("[Frontpage] Error fetching section:", error);
    return c.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to fetch frontpage section",
      },
      500,
    );
  }
});

// GET /api/proxy/html
app.get("/api/proxy/html", async (c) => {
  try {
    const targetUrl = c.req.query("url");

    if (!targetUrl) {
      return c.json({ error: "Missing URL parameter" }, 400);
    }

    const decodedUrl = decodeURIComponent(targetUrl);

    const isAsuraScanDomain =
      /https?:\/\/(www\.)?(asuracomic\.net|asurascans\.com)/.test(decodedUrl);
    const isWeebCentralDomain = /https?:\/\/(www\.)?weebcentral\.com/.test(
      decodedUrl,
    );

    if (!isAsuraScanDomain && !isWeebCentralDomain) {
      return c.json(
        {
          error:
            "Invalid URL - only AsuraScans and WeebCentral URLs are allowed",
        },
        400,
      );
    }

    const referer = isWeebCentralDomain
      ? "https://weebcentral.com/"
      : "https://asurascans.com/";

    const response = await fetch(decodedUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": "gzip, deflate, br",
        Referer: referer,
        DNT: "1",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "same-origin",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });

    if (!response.ok) {
      return c.json(
        {
          error: `Failed to fetch HTML: ${response.status}`,
          details: response.statusText,
        },
        response.status as 400 | 403 | 404 | 500 | 502 | 503,
      );
    }

    const html = await response.text();
    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (error) {
    console.error("HTML proxy error:", error);
    return c.json(
      {
        error: "Failed to proxy HTML",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      500,
    );
  }
});

app.notFound((c) => c.json({ error: "Not Found" }, 404));

app.onError((err, c) => {
  console.error("Unhandled API error:", err);
  return c.json(
    { error: err instanceof Error ? err.message : "Internal Server Error" },
    500,
  );
});

export default app;
