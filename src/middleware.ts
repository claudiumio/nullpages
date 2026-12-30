import { defineMiddleware } from "astro:middleware";

const SECURITY_HEADERS: Record<string, string> = {
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

// HTML depends on the full URL, query string included (theme, filters, deprecated toggle),
// so shared caches must key on it rather than strip it. Browsers always revalidate.
const HTML_CACHE_CONTROL = "public, max-age=0, s-maxage=300";

// Astro emits the hash-based Content-Security-Policy header itself (security.csp in astro.config.mjs).
// This middleware sets headers Astro does not own and adds a per-response CSP nonce so Cloudflare can
// nonce the challenge script it injects at the edge (Bot Fight Mode JavaScript Detections).
function makeNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}

function secure(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  const isHtml = response.headers.get("content-type")?.includes("text/html") ?? false;
  if (response.status === 200 && isHtml) headers.set("cache-control", HTML_CACHE_CONTROL);
  const csp = headers.get("content-security-policy");
  if (csp) {
    const nonce = makeNonce();
    const patched = csp.replace(/(^|;\s*)(script-src)\s+/, `$1$2 'nonce-${nonce}' `);
    if (patched !== csp) headers.set("content-security-policy", patched);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { request } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return secure(new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } }));
  }
  const url = new URL(request.url);
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    const location = url.pathname.replace(/\/+$/, "") + url.search;
    return secure(new Response(null, { status: 301, headers: { Location: location } }));
  }
  return secure(await next());
});
