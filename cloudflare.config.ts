import { defineConfig } from "cf/config";

// One Worker renders every page from the bundled catalog in src/data/catalog.json.
// No bindings, no database: the catalog ships with the build.
export default defineConfig({
  worker: {
    name: "nullpages",
    compatibilityDate: "2026-12-08",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true },
    previewUrls: false,
  },
});
