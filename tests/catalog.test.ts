import { describe, expect, it } from "vitest";
import {
  getRelease,
  legacySlugs,
  listingsCheapestFirst,
  releaseMatchesQuery,
  releases,
  releaseTitle,
} from "../src/data/catalog";

describe("catalog helpers", () => {
  it("titles every release as <base> · abliterated", () => {
    for (const release of releases) {
      expect(releaseTitle(release)).toBe(`${release.baseModel} · abliterated`);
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
    const ordered = listingsCheapestFirst(kimi).map((listing) => listing.host);
    expect(ordered).toEqual(["NotHoly", "Abliterator", "Logits"]);
  });

  it("finds a release by base model, host, alias and API id", () => {
    const kimi = getRelease("kimi-k3-1-pro-abliterated");
    const deepseek = getRelease("deepseek-v4-1-flash-1214-abliterated");
    expect(kimi && releaseMatchesQuery(kimi, "Kimi K3.1 Pro")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "Logits")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "Wraith")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "notholy-wraith")).toBe(true);
    expect(deepseek && releaseMatchesQuery(deepseek, "Vector Flash")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "Vector Flash")).toBe(false);
    expect(kimi && releaseMatchesQuery(kimi, "zzz")).toBe(false);
  });

  it("normalizes case, accents and punctuation in search", () => {
    const qwen = getRelease("qwen4-35b-abliterated");
    expect(qwen && releaseMatchesQuery(qwen, "Qwen4 35B")).toBe(true);
    expect(qwen && releaseMatchesQuery(qwen, "  qwen4-35b  ")).toBe(true);
  });

  it("points every legacy slug at an existing release", () => {
    for (const [legacy, target] of Object.entries(legacySlugs)) {
      expect(legacy).not.toBe(target);
      expect(getRelease(target), `target of ${legacy}`).toBeDefined();
    }
  });
});
