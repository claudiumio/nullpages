import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import type { Catalog } from "../../src/data/types";

const { legacySlugs, releases }: Catalog = JSON.parse(readFileSync("src/data/catalog.json", "utf8"));
const activeReleases = releases.filter((release) => release.listings.some((listing) => !listing.deprecated));

const rows = (page: Page) => page.locator(".model-card");
const count = (page: Page) => page.locator(".lhead-count b");
const theme = (page: Page) => page.locator("html");

async function open(page: Page, path: string) {
  await page.goto(path);
  // The theme links only stop being plain links once the island hydrates.
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
}

test.describe("HTTP", () => {
  test("serves every sitemap URL, legacy redirect and discovery file", async ({ request, baseURL }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const paths = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
    expect(paths).toHaveLength(releases.length + 1);
    for (const path of [...paths, "/llms.txt", "/robots.txt", "/og.png", "/favicon.svg"]) {
      expect((await request.get(path)).status(), path).toBe(200);
    }
    for (const [legacy, target] of Object.entries(legacySlugs)) {
      const response = await request.get(`/models/${legacy}?d=d2`, { maxRedirects: 0 });
      expect(response.status(), legacy).toBe(301);
      const location = new URL(response.headers().location, baseURL);
      expect(location.pathname + location.search).toBe(`/models/${target}?d=d2`);
    }
  });

  test("redirects a trailing-slash URL to the canonical path", async ({ request, baseURL }) => {
    const response = await request.get("/models/kimi-k3-1-pro-abliterated/?d=d2", { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    const location = new URL(response.headers().location, baseURL);
    expect(location.pathname + location.search).toBe("/models/kimi-k3-1-pro-abliterated?d=d2");
  });

  test("caches HTML on the shared cache and keeps each query state separate", async ({ request }) => {
    const green = await request.get("/");
    const amber = await request.get("/?d=d2");
    for (const response of [green, amber, await request.get("/?compare=1"), await request.get("/?q=kimi")]) {
      expect(response.headers()["cache-control"]).toBe("public, max-age=0, s-maxage=300");
    }
    expect(await green.text()).toContain('data-dir="d1"');
    expect(await amber.text()).toContain('data-dir="d2"');
    const deprecated = await request.get("/models/glm-5-3-abliterated?deprecated=1");
    expect(deprecated.headers()["cache-control"]).toBe("public, max-age=0, s-maxage=300");
  });

  test("answers 404 and 405 with the security headers", async ({ request }) => {
    const missing = await request.get("/models/nope");
    expect(missing.status()).toBe(404);
    const post = await request.post("/");
    expect(post.status()).toBe(405);
    for (const response of [missing, post]) {
      expect(response.headers()["x-content-type-options"]).toBe("nosniff");
      expect(response.headers()["x-frame-options"]).toBe("DENY");
    }
  });
});

test("every page loads without errors, dead anchors, duplicate ids or sideways scroll", async ({ page }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) problems.push(`${page.url()}: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });
  const models = releases.map((release) => `/models/${release.slug}?deprecated=1`);
  for (const path of ["/", "/?d=d2", "/?q=zzz", ...models]) {
    await open(page, path);
    const found = await page.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
      const root = document.documentElement;
      return {
        duplicateIds: ids.filter((id, index) => ids.indexOf(id) !== index),
        deadAnchors: [...document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
          .map((link) => link.hash.slice(1))
          .filter((id) => !document.getElementById(id)),
        overflow: root.scrollWidth - root.clientWidth,
      };
    });
    expect(found, path).toEqual({ duplicateIds: [], deadAnchors: [], overflow: 0 });
  }
  expect(problems).toEqual([]);
});

test("the skip link moves keyboard focus to the main heading", async ({ page }) => {
  await open(page, "/");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
});

test("lands the skip link on the heading of a 404 and names the active filters", async ({ page }) => {
  await page.goto("/models/nope");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("h1#main-content")).toBeFocused();
  await open(page, "/?q=kimi");
  await expect(page.getByRole("group", { name: "Active filters" })).toBeVisible();
});

test("exposes every host tile as a heading beside its disclosure", async ({ page }) => {
  await open(page, "/models/kimi-k3-1-pro-abliterated");
  const headings = page.locator(".bento > .tile > h3");
  await expect(headings.first()).toHaveText("NotHoly");
  await expect(headings.nth(1)).toHaveText("Venice");
  await expect(headings).toHaveCount(await page.locator(".bento > .tile").count());
});

test("names each host disclosure with just the host name", async ({ page }) => {
  await open(page, "/models/kimi-k3-1-pro-abliterated");
  await expect(page.locator("#listing-1 .tile-head")).toHaveAccessibleName("NotHoly");
});

test("keeps the jump nav collapsed behind one control", async ({ page }) => {
  await open(page, "/models/kimi-k3-1-pro-abliterated");
  const jump = page.locator("details.jump");
  await expect(jump).not.toHaveAttribute("open", "");
  await expect(jump.locator("nav")).toBeHidden();
  await jump.locator("summary").click();
  await expect(jump.locator("nav")).toBeVisible();
  const links = jump.locator("nav a");
  expect(await links.count()).toBeGreaterThan(10);
  await links.first().click();
  await expect(page).toHaveURL(/#listing-1$/);
});

test("says external links open in a new tab", async ({ page }) => {
  await open(page, "/models/kimi-k3-1-pro-abliterated");
  const external = page.locator('a[target="_blank"]');
  expect(await external.count()).toBeGreaterThan(0);
  expect(
    await external.evaluateAll((links) =>
      links.every((link) => link.textContent?.includes("opens in a new tab")),
    ),
  ).toBe(true);
  for (const link of await page.locator('a[target="_blank"]:visible').all())
    await expect(link).toHaveAccessibleName(/opens in a new tab/);
});

test("gives inline source links a 44px tap target on mobile", async ({ page, isMobile }) => {
  test.skip(!isMobile, "tap targets apply to touch layouts");
  await open(page, "/models/kimi-k3-1-pro-abliterated");
  const box = await page.locator(".weights-source-list a").first().boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test.describe("directory", () => {
  test("searches from the keyboard, opens a model and returns to the same results", async ({ page }) => {
    await open(page, "/");
    await page.keyboard.press("/");
    await expect(page.locator("#directory-q")).toBeFocused();
    await page.keyboard.type("kimi");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/[?&]q=kimi/);
    await expect(rows(page)).toHaveCount(1);
    await rows(page).first().click();
    await expect(page.locator("h1")).toContainText("Kimi K3.1 Pro");
    const crumb = page.locator(".crumb");
    await expect(crumb).toContainText("back to results");
    await crumb.click();
    await expect(page).toHaveURL(/[?&]q=kimi/);
    await expect(rows(page)).toHaveCount(1);
  });

  test("applies and clears a filter on each layout", async ({ page, isMobile }) => {
    await open(page, "/");
    if (isMobile) {
      await page.locator(".rail-fold summary").click();
      await page.selectOption("#filter-offer", "free tier");
      await page.locator(".rail-form button").click();
    } else {
      await page.locator(".facet__row", { hasText: "free tier" }).click();
    }
    await expect(page).toHaveURL(/offer=free\+tier/);
    const filtered = Number(await count(page).innerText());
    expect(filtered).toBeGreaterThan(0);
    expect(filtered).toBeLessThan(releases.length);
    await expect(rows(page)).toHaveCount(filtered);
    await page.locator(".chip-clear").click();
    await expect(rows(page)).toHaveCount(activeReleases.length);
  });

  test("says so when a search made only of symbols matches nothing", async ({ page }) => {
    await open(page, `/?q=${encodeURIComponent("模型")}`);
    await expect(count(page)).toHaveText("0");
    await expect(page.locator(".dir-empty")).toContainText("No models match “模型”");
  });

  test("finds only that version when the search is a version number", async ({ page }) => {
    await open(page, "/?q=4.1");
    const names = await page.locator(".model-name .title-base").allInnerTexts();
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).toContain("4.1");
  });
});

test.describe("model page", () => {
  test("reveals and hides deprecated listings", async ({ page }) => {
    await open(page, "/models/glm-5-3-abliterated");
    await expect(page.locator('[data-deprecated="true"]')).toHaveCount(0);
    await page.locator("[data-deprecated-toggle]").click();
    await expect(page.locator('[data-deprecated="true"]')).toHaveCount(1);
    await page.locator("[data-deprecated-toggle]").click();
    await expect(page.locator('[data-deprecated="true"]')).toHaveCount(0);
  });

  test("folds the host list into an index and opens the method note on demand", async ({ page }) => {
    await open(page, "/models/deepseek-v4-1-flash-1214-abliterated");
    const fold = page.locator("#listing-2 .tile-fold");
    await expect(page.locator("#listing-1 .tile-fold")).toHaveAttribute("open", "");
    await expect(fold).not.toHaveAttribute("open", "");
    await page.locator("#listing-2 > details > summary").click();
    await expect(fold).toHaveAttribute("open", "");
    const note = page.locator("details.fineprint");
    await expect(note).not.toHaveAttribute("open", "");
    await note.locator("summary").click();
    await expect(note).toHaveAttribute("open", "");
    await expect(note).toContainText("Literal prices");
  });
});

test.describe("theme", () => {
  test("switches without a reload, carries into links and follows Back", async ({ page }) => {
    await open(page, "/?q=qwen");
    await page.getByRole("link", { name: "Amber" }).click();
    await expect(page).toHaveURL(/d=d2/);
    await expect(theme(page)).toHaveAttribute("data-dir", "d2");
    await expect(rows(page).first()).toHaveAttribute("href", /d=d2/);
    await page.goBack();
    await expect(theme(page)).toHaveAttribute("data-dir", "d1");
    await expect(rows(page).first()).not.toHaveAttribute("href", /d=d2/);
  });

  test("opens a new tab on Ctrl or Cmd click and leaves this one alone", async ({ page, context }) => {
    await open(page, "/");
    const opened = context.waitForEvent("page", { timeout: 3000 });
    await page.getByRole("link", { name: "Amber" }).click({ modifiers: ["ControlOrMeta"] });
    await expect(theme(page)).toHaveAttribute("data-dir", "d1");
    await expect(await opened).toHaveURL(/d=d2/);
  });

  test("adds no history entry when the theme is already active", async ({ page }) => {
    await open(page, "/");
    const before = await page.evaluate(() => history.length);
    await page.getByRole("link", { name: "Green" }).click();
    expect(await page.evaluate(() => history.length)).toBe(before);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("search, theme and model pages still work", async ({ page }) => {
    await page.goto("/");
    await page.locator("#directory-q").fill("kimi");
    await page.locator(".dir-search-btn").click();
    await expect(rows(page)).toHaveCount(1);
    await page.getByRole("link", { name: "Amber" }).click();
    await expect(theme(page)).toHaveAttribute("data-dir", "d2");
    await rows(page).first().click();
    await expect(page.locator("h1")).toContainText("Kimi K3.1 Pro");
    await expect(theme(page)).toHaveAttribute("data-dir", "d2");
  });
});
