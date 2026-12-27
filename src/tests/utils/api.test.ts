import { describe, it, expect } from "vitest";
import app from "@/app";

describe("Hono API Routes", () => {
  it("GET /api/ping returns 200 ok with no-store and CORS", async () => {
    const res = await app.request("/api/ping");
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(typeof body.timestamp).toBe("string");
  });

  it("OPTIONS /api/search handles CORS preflight", async () => {
    const res = await app.request("/api/search", { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("GET /api/sources returns all registered sources", async () => {
    const res = await app.request("/api/sources");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.sources)).toBe(true);
    expect(body.sources.length).toBeGreaterThan(80);
  });

  it("GET /api/frontpage returns frontpage sources", async () => {
    const res = await app.request("/api/frontpage");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.sources)).toBe(true);
    expect(Array.isArray(body.sourceIds)).toBe(true);
    expect(body.sourceIds).toContain("comix");
  });

  it("POST /api/search validates missing query and invalid source", async () => {
    const resEmpty = await app.request("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(resEmpty.status).toBe(400);

    const resBadSource = await app.request("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "one piece", source: "non-existent-source" }),
    });
    expect(resBadSource.status).toBe(400);
  });

  it("POST /api/chapters validates missing URL and unsupported URL", async () => {
    const resEmpty = await app.request("/api/chapters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(resEmpty.status).toBe(400);

    const resUnknown = await app.request("/api/chapters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.invalid/manga/1" }),
    });
    expect(resUnknown.status).toBe(400);
  });

  it("GET /api/proxy/html rejects missing or disallowed URLs", async () => {
    const resMissing = await app.request("/api/proxy/html");
    expect(resMissing.status).toBe(400);

    const resDisallowed = await app.request(
      "/api/proxy/html?url=https%3A%2F%2Fexample.com",
    );
    expect(resDisallowed.status).toBe(400);
  });

  it("serves landing page, Swagger UI, and OpenAPI JSON", async () => {
    const [home, docs, spec] = await Promise.all([
      app.request("/"),
      app.request("/docs"),
      app.request("/openapi.json"),
    ]);
    expect(home.status).toBe(200);
    expect(docs.status).toBe(200);
    expect(spec.status).toBe(200);
    const json = await spec.json();
    expect(json.openapi).toBe("3.1.0");
  });
});
