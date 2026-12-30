import reactRenderer from "@astrojs/react/server.js";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activeListings,
  directoryNote,
  filterDirectory,
  getRelease,
  legacySlugs,
  listingsBrazilianFirst,
  releases,
  releaseTitle,
} from "../src/data/catalog";
import { DISPLAY_LABEL, DISPLAY_SHORT } from "../src/display";
import IndexPage from "../src/pages/index.astro";
import ModelPage from "../src/pages/models/[slug].astro";

async function renderIndex(path = "/") {
  const container = await AstroContainer.create();
  container.addServerRenderer({ renderer: reactRenderer });
  const response = await container.renderToResponse(IndexPage, {
    request: new Request(`http://localhost${path}`),
  });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

async function renderModel(slug: string, path = `/models/${slug}`) {
  const container = await AstroContainer.create();
  container.addServerRenderer({ renderer: reactRenderer });
  const response = await container.renderToResponse(ModelPage, {
    request: new Request(`http://localhost${path}`),
    params: { slug },
  });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

function directorySlugs(html: string): string[] {
  return [...html.matchAll(/class="model-card [^>]*href="\/models\/([^"?]+)/g)].map((match) => match[1]);
}

describe("Pedaco C — catalog truth and concise layout", () => {
  it("keeps promos and provider offers on the model page, with a how-to-read note on home", async () => {
    const { html } = await renderIndex();
    expect(html).toContain('class="how-to-read"');
    expect(html).not.toContain('class="bottom-note"');
    const modelHtmls = await Promise.all(releases.map((release) => renderModel(release.slug)));
    const allModelsHtml = modelHtmls.map((r) => r.html).join("\n");
    expect(allModelsHtml).toContain("3% off");
    expect(allModelsHtml).toContain("10% off");
  });

  it("lists alias and API ids under Also known as and derives metric unit from the listing", async () => {
    const { html } = await renderModel("deepseek-v4-1-flash-1214-abliterated");
    expect(html).toContain("notholy-vector");
    expect(html).toContain("NotHoly Vector Flash 1214");
    const spec = html.split("Also known as")[1]?.split("</div>")[0] ?? "";
    expect(spec).toContain("notholy-vector");
    expect(html).not.toContain("Prices are USD per 1M tokens, literal");
    expect(html).toContain('class="how-to-read"');
  });

  it("inlines icons on the server and hides them from screen readers", async () => {
    const pages = [await renderIndex("/?q=kimi"), await renderModel("glm-5-3-abliterated")];
    for (const { html } of pages) {
      const icons = html.match(/<svg[^>]*class="icon"[^>]*>/g) ?? [];
      expect(icons.length).toBeGreaterThan(0);
      for (const icon of icons) expect(icon).toContain('aria-hidden="true"');
    }
  });

  it("keeps one h1 and one main landmark", async () => {
    const { html } = await renderIndex();
    expect((html.match(/<h1[\s>]/g) ?? []).length).toBe(1);
    expect((html.match(/<main[\s>]/g) ?? []).length).toBe(1);
    expect((await renderModel("qwen4-35b-abliterated")).html.match(/<h1[\s>]/g)?.length).toBe(1);
  });
});

describe("directory route", () => {
  it("renders ModelPages layout with models-only rows and links each row to its model page", async () => {
    const { status, html } = await renderIndex();
    expect(status).toBe(200);
    expect(html).toContain('class="workspace"');
    expect(html).toContain('class="rail"');
    expect(html).toContain('class="thumb"');
    const listHtml = html.split('class="dir-list"')[1]?.split("</ul>")[0] ?? "";
    for (const release of releases) {
      expect(listHtml).toContain(release.baseModel);
      expect(listHtml).toContain(`href="/models/${release.slug}"`);
    }
    const hosts = new Set(
      releases.flatMap((release) => activeListings(release).map((listing) => listing.host)),
    );
    for (const host of hosts) {
      expect(listHtml).not.toContain(host);
    }
    expect(listHtml).not.toContain("offer-tag");
    expect(listHtml).not.toContain("price-promo");
    const kimiRow =
      listHtml
        .split('<a class="model-card release-link-wrap" href="/models/kimi-k3-1-pro-abliterated">')[1]
        ?.split("</li>")[0] ?? "";
    expect(kimiRow).toMatch(/from\s*<b>\$1<\/b>\s*per 1M tokens/);
    expect(html).not.toContain("undefined");
  });

  it("keeps price units on model pages without leaking undefined", async () => {
    const { html: indexHtml } = await renderIndex();
    expect(indexHtml).not.toContain("undefined");
    for (const release of releases) {
      const { html } = await renderModel(release.slug);
      expect(html).not.toContain("undefined");
      for (const listing of activeListings(release)) {
        expect(html).toContain(listing.price.unit);
      }
    }
  });

  it("filters by quick-view tab and initial letter without JavaScript", async () => {
    const ctx = await renderIndex("/?tab=ctx1m");
    expect(ctx.html).toContain('href="/models/deepseek-v4-pro-abliterated"');
    const letter = await renderIndex("/?letter=G");
    const listHtml = letter.html.split('class="dir-list"')[1]?.split("</ul>")[0] ?? "";
    expect(listHtml).toContain("GLM-5.3");
    expect(listHtml).not.toContain("Kimi K3.1 Pro");
  });

  it("links only the filters that lead to results", async () => {
    const { html } = await renderIndex("/?host=Logits");
    const letters = html.split('class="thumb"')[1]?.split("</nav>")[0] ?? "";
    expect(letters).toMatch(/<a[^>]*>D<\/a>/);
    expect(letters).toMatch(/<a[^>]*>K<\/a>/);
    expect(letters).toMatch(/<span[^>]*>G<\/span>/);
    expect(html).toContain('href="/?host=Logits&amp;offer=pay-as-you-go#browse"');
    expect(html).toContain('id="browse"');
  });

  it("shows row host counts and offer types from the filtered listings only", async () => {
    const { html } = await renderIndex("/?host=NotHoly");
    const listHtml = html.split('class="dir-list"')[1]?.split("</ul>")[0] ?? "";
    const hostRows = listHtml.split('<li class="model-row">').slice(1);
    expect(hostRows.length).toBeGreaterThan(0);
    for (const row of hostRows) expect(row).toContain('<span class="subs"><b>1</b> host</span>');

    const free = await renderIndex("/?offer=free+tier&sort=providers");
    const freeList = free.html.split('class="dir-list"')[1]?.split("</ul>")[0] ?? "";
    const freeRows = freeList.split('<li class="model-row">').slice(1);
    expect(freeRows.length).toBeGreaterThan(0);
    for (const row of freeRows) {
      expect(row).toContain("<span>free tier</span>");
      expect(row).not.toContain("pay-as-you-go");
      expect(row).not.toContain("subscription");
    }
    expect(directorySlugs(free.html)).toEqual(
      filterDirectory(releases, { offer: "free tier", sort: "providers" }).map((release) => release.slug),
    );
  });

  it("renders the Amber theme from the query without JavaScript", async () => {
    const { html } = await renderIndex("/?d=d2");
    expect(html).toContain('data-dir="d2"');
    expect(html).toContain('name="d" value="d2"');
    expect(html).toContain(`title="${DISPLAY_LABEL.d2}"`);
  });

  it("filters by host, alias and base through the GET form", async () => {
    const wraith = await renderIndex("/?q=Wraith");
    expect(wraith.html).toContain("Kimi K3.1 Pro");
    expect(wraith.html).not.toContain("Qwen4 35B");
    expect(wraith.html).toContain('value="Wraith"');

    const logits = await renderIndex("/?q=Logits");
    const logitsExpected = releases
      .filter((release) => activeListings(release).some((listing) => listing.host === "Logits"))
      .map((release) => release.slug)
      .sort();
    expect([...directorySlugs(logits.html)].sort()).toEqual(logitsExpected);
    expect(directorySlugs(logits.html)).toContain("kimi-k3-1-pro-abliterated");
    expect(directorySlugs(logits.html)).not.toContain("qwen4-35b-abliterated");

    const filtered = await renderIndex("/?host=NotHoly&sort=cheapest&q=kimi");
    expect(filtered.html).toMatch(/<b>\$1\.62<\/b>/);

    const typo = await renderIndex("/?q=deepseak");
    expect(typo.html).toContain("Did you mean");
    const suggestion = typo.html.match(/Did you mean[\s\S]*?href="\/models\/([^"?]+)"/)?.[1];
    expect(suggestion).toBeTruthy();
    expect(suggestion && getRelease(suggestion)).toBeDefined();

    const hidden = await renderIndex("/?q=kimi&letter=G");
    expect(hidden.html).toContain('href="/?q=kimi#browse"');

    const empty = await renderIndex("/?q=zzz");
    expect(empty.html).toContain("No models match");
  });

  it("renders sort and filter links preserving q and d without JavaScript", async () => {
    const { html } = await renderIndex("/?q=Kimi&d=d2");
    expect(html).toContain("Cheapest input");
    expect(html).toContain("Most hosts");
    expect(html).toContain('name="sort"');
    expect(html).toContain('name="offer"');
    for (const sort of ["cheapest", "providers", "oldest", "name"]) {
      expect(html).toMatch(new RegExp(`href="/\\?(?=[^"]*q=Kimi)(?=[^"]*d=d2)(?=[^"]*sort=${sort})[^"]*"`));
    }
    const cheapest = await renderIndex("/?sort=cheapest");
    expect(directorySlugs(cheapest.html)).toEqual(
      filterDirectory(releases, { sort: "cheapest" }).map((release) => release.slug),
    );
    const byHost = await renderIndex("/?host=Logits");
    expect(directorySlugs(byHost.html)).toEqual(
      filterDirectory(releases, { host: "Logits", sort: "newest" }).map((release) => release.slug),
    );
    expect(byHost.html).toContain("Kimi K3.1 Pro");
    expect(byHost.html).not.toContain("Qwen4 35B");
  });

  it("preserves theme in the search form and ignores legacy compare=1", async () => {
    const { html } = await renderIndex("/?d=d2&compare=1&q=Kimi");
    expect(html.match(/name="d" value="d2"/g)?.length).toBe(2);
    expect(html).not.toContain('name="compare"');
    expect(html).not.toContain('id="panel-b"');
    expect(html).not.toContain("Split view");
  });
});

describe("release dates on the directory", () => {
  afterEach(() => vi.useRealTimers());

  it("opens newest first, with undated models last, and lets the reader change the order", async () => {
    const newest = directorySlugs((await renderIndex()).html);
    expect(newest[0]).toBe("muse-glimmer-1-5-30b-abliterated");
    expect(newest).toHaveLength(releases.length);
    const dated = releases.filter((release) => release.released).length;
    const undated = new Set(releases.filter((release) => !release.released).map((release) => release.slug));
    expect(newest.slice(dated).every((slug) => undated.has(slug))).toBe(true);
    const oldest = directorySlugs((await renderIndex("/?sort=oldest")).html);
    expect(oldest[0]).toBe("llama-3-70b-abliterated");
    const byName = releases
      .map((release) => ({ slug: release.slug, baseModel: release.baseModel }))
      .sort((a, b) => a.baseModel.localeCompare(b.baseModel, "en"))[0].slug;
    expect(directorySlugs((await renderIndex("/?sort=name")).html)[0]).toBe(byName);
  });

  it("filters by release window without JavaScript and keeps it in the other links", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00Z"), toFake: ["Date"] });
    const { html } = await renderIndex("/?released=30");
    expect(directorySlugs(html)).toEqual([
      "muse-glimmer-1-5-30b-abliterated",
      "mistral-5-nano-preview-abliterated",
      "deepseek-v4-1-flash-1214-abliterated",
      "qwen4-35b-abliterated",
      "amazon-ergo-abliterated",
    ]);
    expect(html).toContain('href="/?released=30&amp;sort=oldest#browse"');
    expect(html).toContain('name="released" value="30"');
    expect(directorySlugs((await renderIndex("/?released=junk")).html)).toHaveLength(releases.length);
  });
});

describe("model route", () => {
  it("renders every release with its title, offer types and dated sources", async () => {
    for (const release of releases) {
      const { status, html } = await renderModel(release.slug);
      expect(status).toBe(200);
      expect(html).toContain(releaseTitle(release));
      expect(html).toContain("Each host may serve its own abliteration");
      expect(html).toContain("abliterated");
      for (const listing of activeListings(release)) {
        expect(html).toContain(listing.host);
        expect(html).toContain(listing.type);
        expect(html).toContain(listing.price.unit);
        expect(html).toContain(`read ${listing.readDate}`);
      }
      expect(html).toContain("context");
      expect(html).toContain("max output");
    }
  });

  it("renders listed-as and API id only when they differ from the title", async () => {
    const { html } = await renderModel("kimi-k3-1-pro-abliterated");
    expect(html).toContain("listed as NotHoly Wraith");
    expect(html).toContain("notholy-wraith");
    expect(html).toContain("logits/kimi-k3.1-pro-abliterated");
    expect(html).toContain("CNPJ 59.611.478/0001-09");
    expect(html).toContain('class="flag-seal"');
    expect(html).toContain('aria-label="Brazilian company"');
    expect(html).not.toContain("⟨BR⟩");
    const flagIds = [...html.matchAll(/<svg[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(flagIds).toEqual([]);
  });

  it("renders D2 from the query and ignores compare=1", async () => {
    const d2 = await renderModel("qwen4-35b-abliterated", "/models/qwen4-35b-abliterated?d=d2");
    expect(d2.html).toContain('data-dir="d2"');
    const legacy = await renderModel("qwen4-35b-abliterated", "/models/qwen4-35b-abliterated?compare=1");
    expect(legacy.html).not.toContain('id="panel-b"');
    expect(legacy.html).not.toContain("compare=1");
    expect((legacy.html.match(/<h1[\s>]/g) ?? []).length).toBe(1);
    const ids = [...legacy.html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("hides deprecated listings by default and shows them with their replacement note", async () => {
    const defaults = await renderModel("deepseek-v4-1-flash-1214-abliterated");
    expect(defaults.status).toBe(200);
    expect(defaults.html).not.toContain("notholy-vector-1214");
    expect(defaults.html).toContain("1 deprecated listing hidden");
    expect(defaults.html).toContain('href="/models/deepseek-v4-1-flash-1214-abliterated?deprecated=1"');
    expect(defaults.html).toContain('data-deprecated-toggle="true"');
    expect(defaults.html).toContain(">show deprecated</a>");

    const shown = await renderModel(
      "deepseek-v4-1-flash-1214-abliterated",
      "/models/deepseek-v4-1-flash-1214-abliterated?deprecated=1",
    );
    expect(shown.status).toBe(200);
    expect(shown.html).toContain("notholy-vector-1214");
    expect(shown.html).toContain("1 deprecated listing shown");
    expect(shown.html).toContain("replacement <code>notholy-vector</code>");
    expect(shown.html).toContain('data-deprecated="true"');
    expect(shown.html).toContain('href="/models/deepseek-v4-1-flash-1214-abliterated"');
    expect(shown.html).toContain(">hide deprecated</a>");

    const wisp = await renderModel("deepseek-v4-1-flash-abliterated");
    expect(wisp.html).not.toContain("notholy-wisp");
    expect(wisp.html).toContain("1 deprecated listing hidden");
    const wispShown = await renderModel(
      "deepseek-v4-1-flash-abliterated",
      "/models/deepseek-v4-1-flash-abliterated?deprecated=1",
    );
    expect(wispShown.html).toContain("notholy-wisp");
    expect(wispShown.html).toContain("replacement <code>notholy-vector-1214</code>");
    const wispRelease = getRelease("deepseek-v4-1-flash-abliterated");
    const activeHostCount = new Set(
      (wispRelease ? activeListings(wispRelease) : []).map((listing) => listing.host),
    ).size;
    expect(wispShown.html).toContain(`id="hosts-title">${activeHostCount} hosts</h2>`);

    const abliteration = await renderModel("glm-5-3-abliterated");
    expect(abliteration.html).not.toContain('data-deprecated="true"');
    expect(abliteration.html).toContain("1 deprecated listing hidden");
    const abliterationShown = await renderModel(
      "glm-5-3-abliterated",
      "/models/glm-5-3-abliterated?deprecated=1",
    );
    expect(abliterationShown.html).toContain('data-deprecated="true"');
    expect(abliterationShown.html).toContain("<code>abliterated-model-large</code>");
  });

  it("folds host tiles behind summaries and labels the method note", async () => {
    const { html } = await renderModel("deepseek-v4-1-flash-1214-abliterated");
    const folds = html.match(/<details class="tile-fold"[^>]*>/g) ?? [];
    expect(folds.length).toBeGreaterThan(1);
    expect(folds[0]).toContain(" open");
    expect(folds.slice(1).some((tag) => !tag.includes(" open"))).toBe(true);
    expect(html).toContain('<details class="fineprint">');
    expect(html).toContain("<summary>How to read these specs</summary>");
    expect(html).toContain("<dt>Literal prices</dt>");
    expect(html).toContain("<dt>Brazilian flag</dt>");
  });

  it("keeps direction alongside the deprecated toggle and strips retired compare", async () => {
    const defaults = await renderModel("glm-5-3-abliterated", "/models/glm-5-3-abliterated?d=d2");
    expect(defaults.html).toContain('data-dir="d2"');
    expect(defaults.html).toContain('href="/models/glm-5-3-abliterated?d=d2&amp;deprecated=1"');

    const shown = await renderModel("glm-5-3-abliterated", "/models/glm-5-3-abliterated?d=d2&deprecated=1");
    expect(shown.html).toContain('data-dir="d2"');
    expect(shown.html).toContain("hide deprecated");
    expect(shown.html).toContain('href="/models/glm-5-3-abliterated?d=d2"');

    const legacy = await renderModel(
      "glm-5-3-abliterated",
      "/models/glm-5-3-abliterated?compare=1&deprecated=1",
    );
    expect(legacy.html).toContain('data-deprecated="true"');
    expect(legacy.html).toContain("hide deprecated");
    expect(legacy.html).not.toContain("compare=1");
    expect(legacy.html).not.toContain('id="panel-b"');
  });

  it("renders Arli AI Core plan context with the model maximum in the note", async () => {
    const glm = await renderModel("glm-4-6-abliterated");
    expect(glm.html).toContain("Arli AI");
    expect(glm.html).toContain("Core");
    expect(glm.html).toContain("32,768");
    expect(glm.html).toContain("Model maximum context 202,752 tokens; plan context caps model context.");
    const deepseek = await renderModel("deepseek-v4-1-flash-1214-abliterated");
    expect(deepseek.html).toContain("32,768");
    expect(deepseek.html).toContain("Model maximum context 524,288 tokens; plan context caps model context.");
  });

  it("renders base registry metadata and Hugging Face weight repositories", async () => {
    const glm = await renderModel("glm-5-3-abliterated");
    expect(glm.html).toContain("Size · base");
    expect(glm.html).toContain("753B total");
    expect(glm.html).toContain("Native context · base");
    expect(glm.html).toContain("1,048,576 tokens");
    expect(glm.html).toContain("License · base");
    expect(glm.html).toContain("GLM-5.3 License");
    expect(glm.html).toContain("Abliterated weights · Hugging Face · read 2026-12-22");
    expect(glm.html).toContain("https://huggingface.co/");
    expect(glm.html).toContain("downloads ");
    expect(glm.html).toContain("likes ");
    expect(glm.html).toContain("Base model sources · read 2026-12-22");
    expect(glm.html).not.toContain('<span class="np">metadata not published</span>');

    const qwen4 = await renderModel("qwen4-35b-abliterated");
    expect(qwen4.html).toContain("35B total, 3B active (+20B n-gram embedding, 2B MTP)");
    expect(qwen4.html).toContain("Apache-2.0");
    expect(qwen4.html).not.toContain('<span class="np">metadata not published</span>');

    const deepseekPro = await renderModel("deepseek-v4-pro-abliterated");
    expect(deepseekPro.html).toContain("1.6T total, 49B active");
    expect(deepseekPro.html).toContain("MIT");
    expect(deepseekPro.html).toContain("Abliterated weights · Hugging Face · read 2026-12-22");
    expect(deepseekPro.html).toContain('<span class="np">metadata not published</span>');
  });

  it("renders literal metadata not published for unconfirmed registry fields", async () => {
    const qwen4 = await renderModel("qwen4-abliterated");
    expect(qwen4.status).toBe(200);
    expect(qwen4.html).toContain("1,000,000 tokens");
    expect(qwen4.html).toContain("Base model sources · read 2026-12-24");
    // Size, license and weight repositories.
    expect(qwen4.html.match(/<span class="np">metadata not published<\/span>/g)).toHaveLength(3);

    const daredevil = await renderModel("neuraldaredevil-8b-abliterated");
    expect(daredevil.status).toBe(200);
    expect(daredevil.html).toContain("8.03B total");
    expect(daredevil.html).toContain("8,192 tokens");
    expect(daredevil.html).toContain("Llama 3 Community License");
    expect(daredevil.html).toContain("https://huggingface.co/mlabonne/NeuralDaredevil-8B-abliterated");
    expect(daredevil.html).not.toContain('<span class="np">metadata not published</span>');
  });

  it("links every host on the page and the neighbouring models", async () => {
    const { html } = await renderModel("glm-5-3-abliterated", "/models/glm-5-3-abliterated?d=d2");
    const targets = [...html.matchAll(/href="#(listing-\d+|names)"/g)].map((match) => match[1]);
    const release = getRelease("glm-5-3-abliterated");
    expect(release).toBeDefined();
    const active = release ? activeListings(release) : [];
    const hosts = active.map((_, index) => `listing-${index + 1}`);
    expect(targets).toEqual([...hosts, "names"]);
    for (const id of targets) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('href="/models/ornith-1-5-9b-abliterated?d=d2" rel="prev"');
    expect(html).toContain('href="/models/qwen3-8-27b-abliterated?d=d2" rel="next"');
    const first = await renderModel("muse-glimmer-1-5-30b-abliterated");
    expect(first.html).not.toContain('rel="prev"');
  });

  it("gives the largest tile to the Brazilian company, or to the cheapest host without one", async () => {
    for (const release of releases) {
      const active = activeListings(release);
      const { html } = await renderModel(release.slug);
      const lead = html.split('id="listing-1"')[1].split("</li>")[0];
      const expectedHost = listingsBrazilianFirst({ ...release, listings: active })[0].host;
      expect(lead, release.slug).toContain(`class="host-name">${expectedHost}<`);
      const hostCount = new Set(active.map((listing) => listing.host)).size;
      expect(html.split('class="tile-cheapest"').length - 1, release.slug).toBe(hostCount > 1 ? 1 : 0);
    }
  });

  it("answers 404 for an unknown slug", async () => {
    const { status, html } = await renderModel("does-not-exist");
    expect(status).toBe(404);
    expect(html).toContain("Not found");
  });

  it("renders the 404 page route with status 404 and home link", async () => {
    const container = await AstroContainer.create();
    container.addServerRenderer({ renderer: reactRenderer });
    const NotFour = (await import("../src/pages/404.astro")).default;
    const response = await container.renderToResponse(NotFour, {
      request: new Request("http://localhost/does-not-exist?d=d2"),
    });
    expect(response.status).toBe(404);
    const html = await response.text();
    expect(html).toContain("Not found");
    expect(html).toContain('href="/?d=d2"');
    expect(html).toContain("← all releases");
  });

  it("does not redirect Object.prototype keys as legacy slugs", async () => {
    for (const slug of ["__proto__", "constructor", "toString"]) {
      const { status, headers } = await renderModel(slug);
      expect(status).toBe(404);
      expect(headers.get("location")).toBeNull();
    }
  });

  it("answers 301 for every legacy slug and keeps the query", async () => {
    for (const [legacy, target] of Object.entries(legacySlugs)) {
      const { status, headers } = await renderModel(legacy, `/models/${legacy}?d=d2`);
      expect(status).toBe(301);
      expect(headers.get("location")).toBe(`/models/${target}?d=d2`);
    }
  });
});

describe("directory sources", () => {
  it("keeps the source list collapsed behind a summary with every source link", async () => {
    const { html } = await renderIndex();
    const guide = html.split('class="guide-sources"')[1]?.split("</section>")[0] ?? "";
    expect(guide).toContain("<details>");
    expect(guide).toContain(
      `<span class="guide-sources-count">${directoryNote.sources.length}</span> pages read`,
    );
    const links =
      guide.match(/<li><a href="https:\/\/[^"]+" target="_blank" rel="noopener noreferrer">/g) ?? [];
    expect(links).toHaveLength(directoryNote.sources.length);
  });
});

describe("query preservation, labels and document metadata", () => {
  it("keeps q and d in display links without JavaScript and drops split view", async () => {
    const { html } = await renderIndex("/?q=Kimi&d=d1");
    expect(html).toContain('href="/?q=Kimi"');
    expect(html).toContain('href="/?q=Kimi&amp;d=d2"');
    expect(html).toContain('aria-label="Appearance"');
    expect(html).toContain(">Appearance</span>");
    expect(html).toContain(`title="${DISPLAY_LABEL.d1}"`);
    expect(html).toContain(`title="${DISPLAY_LABEL.d2}"`);
    expect(html).toContain(`>${DISPLAY_SHORT.d1}</a>`);
    expect(html).toContain(`>${DISPLAY_SHORT.d2}</a>`);
    expect(html).not.toContain("Phosphor Ledger");
    expect(html).not.toContain("Amber Mainframe");
    expect(html).not.toContain("Split view");
  });

  it("preserves d on brand, release and breadcrumb links", async () => {
    const index = await renderIndex("/?d=d2");
    expect(index.html).toContain('href="/?d=d2"');
    expect(index.html).toContain('href="/models/kimi-k3-1-pro-abliterated?d=d2"');

    const model = await renderModel("qwen4-35b-abliterated", "/models/qwen4-35b-abliterated?d=d2");
    expect(model.html).toContain('href="/?d=d2"');
    expect(model.html).toContain(`title="${DISPLAY_LABEL.d1}"`);
    expect(model.html).toContain(`title="${DISPLAY_LABEL.d2}"`);
    expect(model.html).toContain(`>${DISPLAY_SHORT.d1}</a>`);
    expect(model.html).toContain(`>${DISPLAY_SHORT.d2}</a>`);
    expect(model.html).not.toContain("Phosphor Ledger");
    expect(model.html).not.toContain("Amber Mainframe");
  });

  it("ignores filter values that are not real hosts or initials", async () => {
    const { html } = await renderIndex("/?host=zzz&letter=ZZ");
    expect(html).toContain("models in the directory");
    expect(html).not.toContain("Remove filter");
    expect(html).not.toContain("Clear all");
  });

  it("does not treat sorting as an active filter", async () => {
    const { html } = await renderIndex("/?sort=name");
    expect(html).toContain("in the directory");
    expect(html).not.toContain("matching these filters");
  });

  it("omits canonical and og:url on the 404 while keeping noindex", async () => {
    const { status, html } = await renderModel("does-not-exist");
    expect(status).toBe(404);
    expect(html).toContain('name="robots" content="noindex"');
    expect(html).not.toContain('rel="canonical"');
    expect(html).not.toContain('property="og:url"');
  });

  it("makes each skip target focusable", async () => {
    expect((await renderIndex()).html).toContain('id="main-content" tabindex="-1"');
    expect((await renderModel("qwen4-35b-abliterated")).html).toContain('id="main-content" tabindex="-1"');
  });

  it("renders a styled HTML 404 with home link and proper color-scheme and canonical", async () => {
    const missing = await renderModel("does-not-exist", "/models/does-not-exist?d=d2");
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-type")).toContain("text/html");
    expect(missing.html).toContain("<main");
    expect(missing.html).toContain('href="/?d=d2"');
    expect(missing.html).toContain('name="color-scheme" content="dark"');

    const d1 = await renderIndex("/?d=d1");
    expect(d1.html).toContain('name="color-scheme" content="dark"');
    expect(d1.html).toContain('rel="canonical"');
    expect(d1.html).toContain("Skip to content");

    const model = await renderModel("qwen4-35b-abliterated");
    expect(model.html).toContain(
      'rel="canonical" href="https://nullpages.aeglelabs.dev/models/qwen4-35b-abliterated"',
    );
    expect(model.html).toContain("Qwen4 35B");
  });
});
