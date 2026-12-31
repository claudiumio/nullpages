import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import ReleaseBody from "../src/components/ReleaseBody.astro";
import {
  activeListings,
  filterDirectory,
  getRelease,
  jumpLabels,
  type Listing,
  listingMatchesQuery,
  type Release,
  releaseContextLabel,
  releases,
} from "../src/data/catalog";
import { validateReleaseDetails } from "../src/data/catalog-schema";
import { llmsTxt, releaseDescription } from "../src/seo";

function release(slug: string): Release {
  const found = getRelease(slug);
  if (!found) throw new Error(`missing release ${slug}`);
  return found;
}

async function renderBody(item: Release, includeDeprecated = false): Promise<string> {
  const container = await AstroContainer.create();
  return container.renderToString(ReleaseBody, {
    props: { release: item, includeDeprecated },
    request: new Request(`http://localhost/models/${item.slug}`),
  });
}

function withListings(slug: string, patches: Partial<Listing>[]): Release {
  const base = release(slug);
  const template = activeListings(base)[0];
  return {
    ...base,
    listings: patches.map((patch, index) => ({
      ...template,
      br: undefined,
      id: `fixture-${index}`,
      ...patch,
    })),
  };
}

describe("deprecated listings outside the model page", () => {
  it("names only hosts with an active listing in the meta description", () => {
    expect(releaseDescription(release("deepseek-v4-1-flash-abliterated"))).not.toContain("NotHoly");
    const retired = withListings("glm-5-3-abliterated", [{ host: "Gone", deprecated: true }]);
    for (const item of [...releases, retired]) {
      const description = releaseDescription(item);
      expect(description.length, item.slug).toBeLessThanOrEqual(160);
      const named = description.match(/ by API(?: from (.+?))?: prices/);
      expect(named, item.slug).not.toBeNull();
      const names = (named?.[1] ?? "")
        .replace(/ and \d+ more$/, "")
        .split(", ")
        .filter(Boolean);
      const active = new Set(activeListings(item).map((listing) => listing.host));
      for (const name of names) expect(active.has(name), item.slug).toBe(true);
      if (active.size === 0) expect(names).toEqual([]);
    }
  });

  it("clips long host lists in the meta description and counts the rest", () => {
    const description = releaseDescription(release("deepseek-v4-1-flash-1214-abliterated"));
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toMatch(/ and \d+ more: prices/);
  });

  it("describes a model whose listings are all deprecated without naming a host", () => {
    const item = withListings("glm-5-3-abliterated", [{ host: "Gone", deprecated: true }]);
    expect(releaseDescription(item)).toContain("by API: prices");
  });

  it("marks deprecated listings and their replacement in llms.txt", () => {
    const lines = llmsTxt().split("\n");
    const deprecated = releases.flatMap((item) => item.listings.filter((listing) => listing.deprecated));
    expect(deprecated.length).toBeGreaterThan(0);
    for (const listing of deprecated) {
      const line = lines.find(
        (text) => text.startsWith(`- ${listing.host} `) && text.includes(`API id \`${listing.apiId}\``),
      );
      expect(line, listing.id).toContain("; deprecated");
      if (listing.replacement) expect(line).toContain(`replacement ${listing.replacement}`);
    }
    expect(lines.filter((text) => text.startsWith("- ") && text.includes("; deprecated"))).toHaveLength(
      deprecated.length,
    );
  });

  it("gives the cheapest badge to an active listing even when deprecated ones are shown", async () => {
    const item = withListings("glm-5-3-abliterated", [
      { host: "Retired Host", deprecated: true, price: { unit: "per 1M tokens", input: "$0.01" } },
      { host: "Live A", price: { unit: "per 1M tokens", input: "$1" } },
      { host: "Live B", price: { unit: "per 1M tokens", input: "$2" } },
    ]);
    const tiles = (await renderBody(item, true)).split('<li class="tile"').slice(1);
    const badged = tiles.filter((tile) => tile.includes('class="tile-cheapest"'));
    expect(badged).toHaveLength(1);
    expect(badged[0]).toMatch(/class="host-name"[^>]*>Live A</);
  });
});

describe("search input the normalizer cannot read", () => {
  it.each(["模型", "модель", "???"])("matches nothing for %s instead of the whole directory", (query) => {
    expect(filterDirectory(releases, { query })).toEqual([]);
    expect(listingMatchesQuery(releases[0].listings[0], query)).toBe(false);
  });

  it("still treats a blank query as no filter", () => {
    expect(filterDirectory(releases, { query: "  " })).toHaveLength(
      releases.filter((item) => activeListings(item).length > 0).length,
    );
  });
});

describe("model page provenance and navigation", () => {
  it("prints the span of read dates when hosts were read on different days", async () => {
    const item = withListings("glm-5-3-abliterated", [
      { host: "Later", readDate: "2026-12-24", price: { unit: "per 1M tokens", input: "$1" } },
      { host: "Earlier", readDate: "2026-12-22", price: { unit: "per 1M tokens", input: "$2" } },
    ]);
    const html = await renderBody(item);
    expect(html).toContain("Sources · read 2026-12-22 to 2026-12-24</h3>");
    expect(html).toMatch(/as its API serves them, read 2026-12-22 to 2026-12-24\./);
  });

  it("prints one date when every host was read the same day", async () => {
    const item = withListings("glm-5-3-abliterated", [{ readDate: "2026-12-22" }]);
    expect(await renderBody(item)).toContain("Sources · read 2026-12-22</h3>");
  });

  it("gives every listing a distinct jump label", () => {
    for (const item of releases) {
      const labels = jumpLabels(item.listings);
      expect(labels).toHaveLength(item.listings.length);
      expect(new Set(labels).size, `${item.slug}: ${labels.join(" | ")}`).toBe(labels.length);
    }
  });

  it("keeps jump labels as short as uniqueness allows", () => {
    const item = withListings("glm-5-3-abliterated", [
      { host: "Solo" },
      { host: "Duo", type: "pay-as-you-go" },
      { host: "Duo", type: "subscription" },
      { host: "Trio", type: "pay-as-you-go", plan: undefined, apiId: "m-fast" },
      { host: "Trio", type: "pay-as-you-go", plan: undefined, apiId: "m-slow" },
    ]);
    expect(jumpLabels(item.listings)).toEqual([
      "Solo",
      "Duo · pay-as-you-go",
      "Duo · subscription",
      "Trio · pay-as-you-go · m-fast",
      "Trio · pay-as-you-go · m-slow",
    ]);
  });

  it("does not shrink contexts above 1M to 1M", () => {
    const label = (context: string) =>
      releaseContextLabel(withListings("glm-5-3-abliterated", [{ context, contextExact: undefined }]));
    expect(label("2,097,152")).toBe("2M context");
    expect(label("10M")).toBe("10M context");
    expect(label("1.5M")).toBe("1.5M context");
    expect(label("1,048,576")).toBe("1M context");
    expect(label("1.05M")).toBe("1M context");
  });
});

describe("release details that match no release", () => {
  it("rejects a detail whose slug is not in the catalog", () => {
    const slugs = new Set(["glm-5-3-abliterated"]);
    const detail = { tagline: "A tagline." };
    expect(validateReleaseDetails({ "glm-5-3-abliterated": detail }, slugs)).toEqual([]);
    expect(validateReleaseDetails({ "glm-5-3-ablitered": detail }, slugs).join("\n")).toContain(
      "no release uses this slug",
    );
  });
});
