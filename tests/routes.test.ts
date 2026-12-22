import reactRenderer from "@astrojs/react/server.js";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import { legacySlugs, releases, releaseTitle } from "../src/data/catalog";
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

describe("directory route", () => {
  it("renders every release title, host and offer tag", async () => {
    const { status, html } = await renderIndex();
    expect(status).toBe(200);
    for (const release of releases) {
      expect(html).toContain(release.baseModel);
    }
    expect(html).toContain("NotHoly");
    expect(html).toContain("pay-as-you-go");
    expect(html).toContain("chat only");
  });

  it("renders the D2 direction from the query without JavaScript", async () => {
    const { html } = await renderIndex("/?d=d2");
    expect(html).toContain('data-dir="d2"');
    expect(html).toContain('name="d" value="d2"');
  });

  it("filters by host, alias and base through the GET form", async () => {
    const wraith = await renderIndex("/?q=Wraith");
    expect(wraith.html).toContain("Kimi K3.1 Pro");
    expect(wraith.html).not.toContain("Qwen4 35B");
    expect(wraith.html).toContain('value="Wraith"');

    const logits = await renderIndex("/?q=Logits");
    expect(logits.html).toContain("Kimi K3.1 Pro");
    expect(logits.html).not.toContain("DeepSeek V4.1 Flash 1214");

    const empty = await renderIndex("/?q=zzz");
    expect(empty.html).toContain("No models match");
  });

  it("preserves direction and compare in the search form", async () => {
    const { html } = await renderIndex("/?d=d2&compare=1&q=Kimi");
    expect(html).toContain('name="d" value="d2"');
    expect(html).toContain('name="compare" value="1"');
  });

  it("renders both panels when compare=1", async () => {
    const { html } = await renderIndex("/?compare=1");
    expect(html).toContain('id="panel-a"');
    expect(html).toContain('id="panel-b"');
    expect(html).toContain("D1 — Phosphor Ledger");
    expect(html).toContain("D2 — Amber Mainframe");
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
      for (const listing of release.listings) {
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
  });

  it("renders D2 and compare from the query", async () => {
    const d2 = await renderModel("qwen4-35b-abliterated", "/models/qwen4-35b-abliterated?d=d2");
    expect(d2.html).toContain('data-dir="d2"');
    const compare = await renderModel("qwen4-35b-abliterated", "/models/qwen4-35b-abliterated?compare=1");
    expect(compare.html).toContain('id="panel-b"');
    expect(compare.html).toContain("D2 — Amber Mainframe");
    const ids = [...compare.html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("answers 404 for an unknown slug", async () => {
    const { status, html } = await renderModel("does-not-exist");
    expect(status).toBe(404);
    expect(html).toContain("Not found");
  });

  it("answers 301 for every legacy slug and keeps the query", async () => {
    for (const [legacy, target] of Object.entries(legacySlugs)) {
      const { status, headers } = await renderModel(legacy, `/models/${legacy}?d=d2`);
      expect(status).toBe(301);
      expect(headers.get("location")).toBe(`/models/${target}?d=d2`);
    }
  });
});
