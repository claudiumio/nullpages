import { describe, expect, it, vi } from "vitest";

vi.mock("astro:middleware", () => ({ defineMiddleware: (fn: unknown) => fn }));

import { onRequest } from "../src/middleware";

type Handler = (context: { request: Request }, next: () => Promise<Response>) => Promise<Response>;
const handler = onRequest as unknown as Handler;

function call(method: string, nextResponse?: () => Promise<Response>) {
  const next = nextResponse ?? (async () => new Response("ok", { status: 200 }));
  return handler({ request: new Request("https://nullpages.aeglelabs.dev/", { method }) }, next);
}

describe("security middleware", () => {
  it("passes GET and HEAD through with security headers", async () => {
    for (const method of ["GET", "HEAD"]) {
      const response = await call(method);
      expect(response.status).toBe(200);
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("x-frame-options")).toBe("DENY");
      expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(response.headers.get("permissions-policy")).toBe("camera=(), microphone=(), geolocation=()");
      expect(response.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
    }
  });

  it("rejects methods other than GET and HEAD with 405", async () => {
    let reached = false;
    const response = await call("POST", async () => {
      reached = true;
      return new Response("body");
    });
    expect(reached).toBe(false);
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, HEAD");
    expect(await response.text()).toBe("Method Not Allowed");
    expect(response.headers.get("content-security-policy")).toBeNull();
  });

  it("adds a per-response nonce to script-src and preserves existing directives and hashes", async () => {
    const csp =
      "default-src 'self'; script-src 'self' 'sha256-abc' https://static.cloudflareinsights.com/beacon.min.js; object-src 'none'";
    const make = async () =>
      call("GET", async () => new Response("ok", { headers: { "content-security-policy": csp } }));
    const first = await make();
    const second = await make();
    const patched = first.headers.get("content-security-policy") ?? "";
    const nonces = [first, second].map(
      (response) => response.headers.get("content-security-policy")?.match(/'nonce-([^']+)'/)?.[1],
    );
    expect(nonces[0]).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(nonces[1]).toBeTruthy();
    expect(nonces[1]).not.toBe(nonces[0]);
    expect(patched).toMatch(
      /script-src 'nonce-[^']+' 'self' 'sha256-abc' https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js/,
    );
    expect(patched).toContain("default-src 'self'");
    expect(patched).toContain("object-src 'none'");
  });

  it("redirects trailing-slash URLs to the canonical path and keeps the query", async () => {
    const response = await handler(
      {
        request: new Request("https://nullpages.aeglelabs.dev/models/kimi-k3-1-pro-abliterated/?d=d2", {
          method: "GET",
        }),
      },
      async () => new Response("ok"),
    );
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("/models/kimi-k3-1-pro-abliterated?d=d2");
    expect(response.headers.get("strict-transport-security")).toContain("max-age=31536000");
  });

  it("caches HTML per full URL so query state stays separate", async () => {
    const html = () =>
      new Response("<!doctype html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    const paths = [
      "/",
      "/?d=d2",
      "/?compare=1",
      "/?d=d2&q=Kimi",
      "/models/kimi-k3-1-pro-abliterated?deprecated=1",
    ];
    for (const path of paths) {
      const response = await handler(
        { request: new Request(`https://nullpages.aeglelabs.dev${path}`, { method: "GET" }) },
        async () => html(),
      );
      expect(response.headers.get("cache-control"), path).toBe("public, max-age=0, s-maxage=300");
    }
  });

  it("does not cache non-HTML, error or redirect responses", async () => {
    const cases = [
      new Response("ok", { status: 200, headers: { "content-type": "text/plain" } }),
      new Response("<!doctype html>", { status: 404, headers: { "content-type": "text/html" } }),
      new Response(null, { status: 301, headers: { location: "/" } }),
    ];
    for (const response of cases) {
      const result = await call("GET", async () => response);
      expect(
        result.headers.get("cache-control"),
        `${response.status} ${response.headers.get("content-type")}`,
      ).toBeNull();
    }
  });

  it("keeps status, redirect location and headers on redirect responses", async () => {
    const response = await call(
      "GET",
      async () =>
        new Response(null, {
          status: 301,
          headers: {
            location: "/models/x?d=d2",
            "content-security-policy": "default-src 'self'; script-src 'self'",
          },
        }),
    );
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("/models/x?d=d2");
    expect(response.headers.get("content-security-policy")).toContain("'nonce-");
    expect(response.headers.get("strict-transport-security")).toContain("max-age=31536000");
  });
});
