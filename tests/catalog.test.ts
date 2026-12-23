import { describe, expect, it } from "vitest";
import {
  bentoSpans,
  getRelease,
  hostPage,
  legacySlugs,
  listingsCheapestFirst,
  releaseMatchesQuery,
  releases,
  releaseTitle,
  sourceLabel,
  tokenPriceSegments,
} from "../src/data/catalog";

describe("catalog helpers", () => {
  it("titles every release as <base> · abliterated", () => {
    for (const release of releases) {
      expect(releaseTitle(release)).toBe(`${release.baseModel} · abliterated`);
    }
  });

  it("sends the price link to the host's own model or pricing page", () => {
    const pageOf = (slug: string, host: string) => {
      const release = getRelease(slug);
      const listing = release?.listings.find((item) => item.host === host);
      return release && listing && hostPage(listing, release.baseModel);
    };
    expect(pageOf("glm-5-3-abliterated", "NotHoly")).toBe("https://notholy.com/en/pricing");
    expect(pageOf("glm-5-3-abliterated", "UncensoredLLM")).toBe(
      "https://uncensoredllm.ai/models/glm-5.3-abliterated",
    );
    for (const release of releases) {
      for (const listing of release.listings) {
        expect(hostPage(listing, release.baseModel)).not.toMatch(/huggingface|\/terms$|^https:\/\/api\./);
      }
    }
  });

  it("lists releases ordered by base model", () => {
    const names = releases.map((release) => release.baseModel);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
  });

  it("puts the cheapest token listing first", () => {
    const kimi = getRelease("kimi-k3-1-pro-abliterated");
    expect(kimi).toBeDefined();
    if (!kimi) return;
    const ordered = listingsCheapestFirst(kimi);
    const inputs = ordered.map((listing) => Number.parseFloat(listing.price.input ?? ""));
    expect(ordered[0].host).toBe("AbliteratedLLM");
    expect(inputs).toEqual([...inputs].sort((a, b) => a - b));
    expect(ordered.some((listing) => listing.host === "Logits")).toBe(true);
  });

  it("finds a release by base model, host, alias and API id", () => {
    const kimi = getRelease("kimi-k3-1-pro-abliterated");
    const deepseek = getRelease("deepseek-v4-1-flash-1214-abliterated");
    expect(kimi && releaseMatchesQuery(kimi, "Kimi K3.1 Pro")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "Logits")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "Wraith")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "notholy-wraith")).toBe(true);
    expect(deepseek && releaseMatchesQuery(deepseek, "Vector Flash")).toBe(true); // alias NotHoly Vector Flash 1214
    expect(kimi && releaseMatchesQuery(kimi, "Vector Flash")).toBe(false);
    expect(kimi && releaseMatchesQuery(kimi, "vision 1m reasoning")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "structured output streaming")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "zzz")).toBe(false);
  });

  it("normalizes case, accents and punctuation in search", () => {
    const qwen = getRelease("qwen4-35b-abliterated");
    expect(qwen && releaseMatchesQuery(qwen, "Qwen4 35B")).toBe(true);
    expect(qwen && releaseMatchesQuery(qwen, "  qwen4-35b  ")).toBe(true);
  });

  it("lists only the token price segments the host prints", () => {
    expect(
      tokenPriceSegments({
        input: "$1.62",
        cachedInput: "$0.162",
        output: "$3.24",
        unit: "USD per 1M tokens",
      }),
    ).toEqual([
      { label: "input", value: "$1.62" },
      { label: "cache", value: "$0.162" },
      { label: "output", value: "$3.24" },
    ]);
    expect(tokenPriceSegments({ input: "$0.14", output: "$0.52", unit: "USD per 1M tokens" })).toEqual([
      { label: "input", value: "$0.14" },
      { label: "output", value: "$0.52" },
    ]);
    expect(tokenPriceSegments({ headline: "$25", unit: "/ month" })).toEqual([]);
  });

  it("derives source labels from their own URL", () => {
    expect(sourceLabel("https://notholy.com/en/terms")).toBe("notholy.com/en/terms");
    expect(sourceLabel("https://abliterator.ai/terms")).toBe("abliterator.ai/terms");
    expect(sourceLabel("https://example.com/")).toBe("example.com");
  });

  it("filters by offer type and host and sorts by cheapest input or provider count", async () => {
    const { filterDirectory } = await import("../src/data/catalog");
    const onlyCheap = filterDirectory(releases, { offer: "pay-as-you-go", sort: "cheapest" });
    expect(onlyCheap[0].baseModel).toBe("Qwen4 35B");
    expect(onlyCheap.length).toBe(releases.length);
    expect(onlyCheap).not.toEqual(releases);
    const byHost = filterDirectory(releases, { host: "Logits", sort: "providers" });
    expect(byHost.map((r) => r.baseModel)).toEqual(["Kimi K3.1 Pro"]);
    expect(filterDirectory(releases, { offer: "chat only" })).toEqual([]);
  });

  it("filters by quick-view tab and initial letter and formats context labels", async () => {
    const { filterDirectory, releaseContextLabel } = await import("../src/data/catalog");
    const ctx = filterDirectory(releases, { tab: "ctx1m" });
    expect(ctx.length).toBeGreaterThan(0);
    expect(ctx.every((r) => releaseContextLabel(r) === "1M context")).toBe(true);
    const byLetter = filterDirectory(releases, { letter: "q" });
    expect(byLetter.length).toBeGreaterThan(0);
    expect(byLetter.every((r) => r.baseModel.startsWith("Q"))).toBe(true);
    expect(
      releaseContextLabel({
        ...releases[0],
        listings: [{ ...releases[0].listings[0], context: "1M", contextExact: undefined }],
      }),
    ).toBe("1M context");
    expect(
      releaseContextLabel({
        ...releases[0],
        listings: [{ ...releases[0].listings[0], context: "262K", contextExact: undefined }],
      }),
    ).toBe("262K context");
    expect(
      releaseContextLabel({
        ...releases[0],
        listings: [{ ...releases[0].listings[0], context: "not published", contextExact: undefined }],
      }),
    ).toBe("context not published");
  });

  it("keeps models without a release date last in both date orders and out of release windows", async () => {
    const { filterDirectory } = await import("../src/data/catalog");
    const undated = { ...releases[0], slug: "undated", released: undefined };
    const items = [undated, ...releases];
    expect(filterDirectory(items, { sort: "newest" }).at(-1)).toBe(undated);
    expect(filterDirectory(items, { sort: "oldest" }).at(-1)).toBe(undated);
    expect(filterDirectory(items, { releasedSince: "2000-01-01" })).not.toContain(undated);
  });

  it("fills every row of the host bento", () => {
    expect(bentoSpans(1)).toEqual([6]);
    expect(bentoSpans(2)).toEqual([4, 2]);
    for (let count = 3; count <= 14; count++) {
      const spans = bentoSpans(count);
      expect(spans).toHaveLength(count);
      let row = 0;
      for (const span of spans.slice(3)) {
        row += span;
        expect(row).toBeLessThanOrEqual(6);
        if (row === 6) row = 0;
      }
      expect(row, `${count} hosts`).toBe(0);
    }
  });

  it("points every legacy slug at an existing release", () => {
    for (const [legacy, target] of Object.entries(legacySlugs)) {
      expect(legacy).not.toBe(target);
      expect(getRelease(target), `target of ${legacy}`).toBeDefined();
    }
  });
});
