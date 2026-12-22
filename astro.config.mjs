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
  server: { host: "0.0.0.0", port: 4321 },
});
