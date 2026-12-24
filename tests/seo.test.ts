import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { activeListings, getRelease, releases, releaseTitle } from "../src/data/catalog";
import { llmsTxt, releaseDescription, releaseSchema, sitemapXml } from "../src/seo";

const urls = releases.map((release) => `https://nullpages.aeglelabs.dev/models/${release.slug}`);

describe("search and agent discovery", () => {
  it("lists the home page and every model in the sitemap", () => {
    const locs = [...sitemapXml().matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
    expect(locs).toEqual(["https://nullpages.aeglelabs.dev/", ...urls]);
    expect(sitemapXml()).not.toContain("undefined");
  });

  it("gives agents every model, host and source in llms.txt", () => {
    const text = llmsTxt();
    for (const release of releases) {
      expect(text).toContain(`## ${releaseTitle(release)}`);
      for (const listing of activeListings(release)) {
        expect(text).toContain(listing.host);
        expect(text).toContain(listing.sources[0].url);
        if (listing.caveat) expect(text).toContain(listing.caveat);
        const { cachedInput, promoDetail } = listing.price;
        if (cachedInput) expect(text).toContain(`cached input ${cachedInput}`);
        if (promoDetail) expect(text).toContain(promoDetail);
      }
    }
    expect(text).not.toContain("undefined");
  });

  it("leaves deprecated listings out of descriptions and llms.txt", () => {
    // NotHoly's only listing of this release is deprecated, so the page does not show the host.
    const flash = getRelease("deepseek-v4-1-flash-abliterated");
    expect(flash && releaseDescription(flash)).not.toContain("NotHoly");
    const listed = llmsTxt()
      .split("\n")
      .filter((line) => line.startsWith("- "));
    expect(listed).toHaveLength(releases.flatMap((release) => activeListings(release)).length);
  });

  it("points robots.txt at the sitemap and describes a model page", () => {
    expect(readFileSync("public/robots.txt", "utf8")).toContain(
      "Sitemap: https://nullpages.aeglelabs.dev/sitemap.xml",
    );
    expect(releaseSchema(releases[0])["@graph"][1]).toMatchObject({ "@type": "BreadcrumbList" });
  });
});
