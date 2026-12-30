import { describe, expect, it } from "vitest";
import {
  activeListings,
  bentoSpans,
  filterDirectory,
  getRelease,
  hostPage,
  lowestInputPrice,
  matchingListings,
  releaseContextLabel,
  releases,
  sourceLabel,
  tokenPriceSegments,
} from "../src/data/catalog";

describe("merged directory helpers", () => {
  it("sends the price link to the host's own model or pricing page", () => {
    const pageOf = (slug: string, host: string) => {
      const release = getRelease(slug);
      const listing = release?.listings.find((item) => item.host === host);
      return release && listing && hostPage(listing, release.baseModel);
    };
    expect(pageOf("glm-5-3-abliterated", "NotHoly")).toBe("https://notholy.com/en/pricing");
    expect(pageOf("glm-5-3-abliterated", "unbottled.ai")).toBe(
      "https://unbottled.ai/en-GLOBAL/models/glm-5-3-abliterated",
    );
    for (const release of releases) {
      for (const listing of release.listings) {
        expect(hostPage(listing, release.baseModel)).not.toMatch(/huggingface|\/terms$|^https:\/\/api\./);
      }
    }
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

  it("filters by offer type and host and sorts by cheapest input or provider count", () => {
    const onlyCheap = filterDirectory(releases, { offer: "pay-as-you-go", sort: "cheapest" });
    const expectedCheap = releases.filter((release) =>
      activeListings(release).some((listing) => listing.type === "pay-as-you-go"),
    );
    expect(onlyCheap.map((release) => release.slug).sort()).toEqual(
      expectedCheap.map((release) => release.slug).sort(),
    );
    expect(onlyCheap.length).toBeLessThan(releases.length);
    expect(onlyCheap).not.toEqual(releases);
    const prices = onlyCheap.map((release) =>
      lowestInputPrice({
        ...release,
        listings: matchingListings(release, { offer: "pay-as-you-go" }),
      }),
    );
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(prices[0]).toBe(Math.min(...prices));
    const freeListing = getRelease("deepseek-v4-1-flash-1214-abliterated");
    expect(freeListing && lowestInputPrice(freeListing)).toBe(0);
    const byHost = filterDirectory(releases, { host: "Logits", sort: "providers" });
    expect(byHost.map((release) => release.baseModel)).toEqual(["DeepSeek V4.1 Flash 1214", "Kimi K3.1 Pro"]);
    const chat = filterDirectory(releases, { offer: "chat only" });
    const expectedChat = releases.filter((release) =>
      activeListings(release).some((listing) => listing.type === "chat only"),
    );
    expect(chat.map((release) => release.slug)).toEqual(expectedChat.map((release) => release.slug));
    expect(chat.length).toBeGreaterThan(0);
    for (const release of chat)
      expect(matchingListings(release, { offer: "chat only" }).length).toBeGreaterThan(0);
  });

  it("orders most hosts by the listings left after the offer filter", () => {
    for (const offer of ["free tier", "pay-as-you-go", "subscription"]) {
      const sorted = filterDirectory(releases, { offer, sort: "providers" });
      const counts = sorted.map(
        (release) => new Set(matchingListings(release, { offer }).map((listing) => listing.host)).size,
      );
      expect(counts, offer).toEqual([...counts].sort((a, b) => b - a));
    }
  });

  it("filters by quick-view tab and initial letter and formats context labels", () => {
    const ctx = filterDirectory(releases, { tab: "ctx1m" });
    expect(ctx.length).toBeGreaterThan(0);
    expect(ctx.every((release) => releaseContextLabel(release) === "1M context")).toBe(true);
    const image = filterDirectory(releases, { tab: "image" });
    expect(image.map((release) => release.slug)).toEqual(
      expect.arrayContaining(["gemma-4-e2b-abliterated", "gemma-4-e4b-abliterated"]),
    );
    expect(image.every((release) => release.listings.length > 0)).toBe(true);
    const byLetter = filterDirectory(releases, { letter: "q" });
    expect(byLetter.length).toBeGreaterThan(0);
    expect(byLetter.every((release) => release.baseModel.startsWith("Q"))).toBe(true);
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

  it("keeps models without a release date last in both date orders and out of release windows", () => {
    const undated = {
      ...releases[0],
      slug: "undated",
      baseModel: "Zzz Undated",
      released: undefined,
    };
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
});
