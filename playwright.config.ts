import { defineConfig, devices } from "@playwright/test";

const port = 4399;

// Runs against the built Worker (`bun run build` first), not the dev server.
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "*.spec.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // --ignore-lock keeps Astro in the foreground, so Playwright can stop the server it started.
    command: `bun run preview --port ${port} --ignore-lock`,
    port,
    // A server left over from an older build would serve stale pages and assets.
    reuseExistingServer: false,
  },
});
