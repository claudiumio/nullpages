import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";

// Vitest loads this config through getViteConfig; the Cloudflare plugin cannot run
// inside the test runner, so the adapter stays out of unit tests.
const adapter = process.env.VITEST ? {} : { adapter: cloudflare({ imageService: "passthrough" }) };

export default defineConfig({
  site: "https://nullpages.aeglelabs.dev",
  integrations: [react()],
  ...adapter,
  output: "server",
  session: false,
  devToolbar: { enabled: false },
  security: {
    csp: {
      algorithm: "SHA-256",
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ],
      scriptDirective: {
        // Cloudflare Web Analytics injects its beacon at the edge (zone RUM setting).
        resources: ["'self'", "https://static.cloudflareinsights.com/beacon.min.js"],
      },
      styleDirective: {
        resources: [
          { resource: "'self'", kind: "element" },
          { resource: "'unsafe-inline'", kind: "attribute" },
        ],
      },
    },
  },
  server: { host: "0.0.0.0", port: 4321 },
});
