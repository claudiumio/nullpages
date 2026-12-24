import { bindings, defineConfig } from "cf/config";

// One Worker renders every page from the bundled catalog in src/data/catalog.json.
// ASSETS is the only binding; there is no database or secret.
export default defineConfig({
  worker: {
    name: "nullpages",
    compatibilityDate: "2026-12-08",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true },
    previewUrls: false,
    domains: ["nullpages.aeglelabs.dev"],
    env: {
      ASSETS: bindings.assets(),
    },
  },
});
