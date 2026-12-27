export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "Comick Source API",
    version: "1.0.0",
    description:
      "Lightweight, high-performance REST API (Hono) for scraping manga & comic metadata across 61 verified active sources. Runs on both VPS (Node.js/Docker/PM2) and Cloudflare Workers.",
  },
  paths: {
    "/api/ping": {
      get: {
        summary: "Liveness check",
        description: "Fast zero-network healthcheck for Docker, VPS, and uptime monitors.",
        responses: {
          "200": {
            description: "Service is alive",
            content: {
              "application/json": {
                example: { status: "ok", timestamp: "2026-01-01T00:00:00.000Z" },
              },
            },
          },
        },
      },
    },
    "/api/sources": {
      get: {
        summary: "List all supported sources",
        responses: {
          "200": {
            description: "List of supported manga sources",
          },
        },
      },
    },
    "/api/search": {
      post: {
        summary: "Search manga across one or all sources",
        description:
          "Pass a specific source ID for JSON output, or omit / pass 'all' for NDJSON streaming across all sources.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["query"],
                properties: {
                  query: { type: "string", example: "solo leveling" },
                  source: { type: "string", example: "mangadex" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "JSON search results (single source) or NDJSON stream (all sources)",
          },
          "400": { description: "Missing query or unsupported source" },
        },
      },
    },
    "/api/chapters": {
      post: {
        summary: "Get chapter list for a manga URL",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["url"],
                properties: {
                  url: {
                    type: "string",
                    example: "https://mangadex.org/title/...",
                  },
                  source: { type: "string", example: "mangadex" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "List of chapters" },
          "400": { description: "Missing URL or unsupported source" },
        },
      },
    },
    "/api/health": {
      get: {
        summary: "Check health status of all active sources (cached 5 min)",
        responses: {
          "200": { description: "Health status map for all non-shutdown sources" },
        },
      },
      post: {
        summary: "Force refresh source health cache",
        responses: {
          "200": { description: "Fresh health status map" },
        },
      },
    },
    "/api/frontpage": {
      get: {
        summary: "List sources with frontpage support and available sections",
        responses: {
          "200": { description: "Frontpage metadata" },
        },
      },
      post: {
        summary: "Fetch frontpage section data",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["source", "section"],
                properties: {
                  source: { type: "string", example: "comix" },
                  section: { type: "string", example: "trending" },
                  page: { type: "integer", default: 1 },
                  limit: { type: "integer", default: 30 },
                  days: { type: "integer", default: 7 },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Frontpage section items" },
          "400": { description: "Invalid source or section" },
        },
      },
    },
    "/api/proxy/html": {
      get: {
        summary: "Proxy HTML for AsuraScans and WeebCentral",
        parameters: [
          {
            name: "url",
            in: "query",
            required: true,
            schema: { type: "string" },
            example: "https://asurascans.com/",
          },
        ],
        responses: {
          "200": { description: "Raw HTML response" },
          "400": { description: "Missing or disallowed URL" },
        },
      },
    },
  },
};

export const swaggerDocsHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Comick Source API — Interactive Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>body{margin:0;background:#0a0a0c}#swagger-ui{max-width:1200px;margin:0 auto}</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({ url: "/openapi.json", dom_id: "#swagger-ui" });
    };
  </script>
</body>
</html>`;

export function renderHomeHtml(sourceCount: number, frontpageIds: string[]): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Comick Source API</title>
  <style>
    :root { color-scheme: dark light; }
    * { box-sizing: border-box; }
    body {
      margin: 0; font-family: system-ui, -apple-system, sans-serif;
      background: #09090b; color: #f4f4f5; line-height: 1.6;
    }
    .wrap { max-width: 860px; margin: 0 auto; padding: 3rem 1.25rem; }
    h1 { font-size: 2.25rem; margin: 0 0 0.5rem; letter-spacing: -0.02em; }
    p.lead { color: #a1a1aa; margin: 0 0 2rem; font-size: 1.05rem; }
    .meta { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 2rem; }
    .pill {
      background: #18181b; border: 1px solid #27272a; border-radius: 999px;
      padding: 0.3rem 0.85rem; font-size: 0.85rem; color: #d4d4d8;
    }
    a.btn {
      display: inline-block; background: #f4f4f5; color: #09090b; text-decoration: none;
      font-weight: 600; padding: 0.5rem 1rem; border-radius: 0.5rem; font-size: 0.9rem;
    }
    a.btn.sec { background: #18181b; color: #f4f4f5; border: 1px solid #27272a; }
    .card {
      background: #111113; border: 1px solid #27272a; border-radius: 0.75rem;
      padding: 1rem 1.25rem; margin-bottom: 0.85rem;
    }
    .row { display: flex; align-items: center; gap: 0.65rem; flex-wrap: wrap; }
    .method {
      font-size: 0.75rem; font-weight: 700; padding: 0.2rem 0.5rem; border-radius: 0.35rem;
      background: #27272a; color: #fafafa;
    }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.95rem; }
    .desc { color: #a1a1aa; font-size: 0.9rem; margin: 0.4rem 0 0; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Comick Source API</h1>
    <p class="lead">Ultra-fast REST API powered by Hono for manga metadata scraping across multiple sources.</p>
    <div class="meta">
      <span class="pill">${sourceCount} Sources</span>
      <span class="pill">Frontpage: ${frontpageIds.join(", ") || "none"}</span>
      <a class="btn" href="/docs">Interactive Swagger Docs</a>
      <a class="btn sec" href="/openapi.json">OpenAPI JSON</a>
    </div>
    <div class="card"><div class="row"><span class="method">GET</span><code>/api/ping</code></div><p class="desc">Fast liveness probe for VPS/Docker/uptime checks.</p></div>
    <div class="card"><div class="row"><span class="method">GET</span><code>/api/sources</code></div><p class="desc">List all supported manga sources.</p></div>
    <div class="card"><div class="row"><span class="method">POST</span><code>/api/search</code></div><p class="desc">Search manga across a single source (JSON) or all sources (NDJSON stream).</p></div>
    <div class="card"><div class="row"><span class="method">POST</span><code>/api/chapters</code></div><p class="desc">Fetch chapter list for a manga URL.</p></div>
    <div class="card"><div class="row"><span class="method">GET / POST</span><code>/api/health</code></div><p class="desc">Check health status of all active sources (5-minute cache, POST forces refresh).</p></div>
    <div class="card"><div class="row"><span class="method">GET / POST</span><code>/api/frontpage</code></div><p class="desc">List or fetch frontpage sections (trending, latest, etc.).</p></div>
    <div class="card"><div class="row"><span class="method">GET</span><code>/api/proxy/html?url=...</code></div><p class="desc">HTML proxy for AsuraScans and WeebCentral.</p></div>
  </div>
</body>
</html>`;
}
