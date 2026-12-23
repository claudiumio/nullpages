import { describe, expect, it } from "vitest";
import catalog from "../src/data/catalog.json";
import { validateCatalog } from "../src/data/catalog-schema";

function cloneCatalog() {
  return structuredClone(catalog) as typeof catalog;
}

describe("catalog validation", () => {
  it("accepts the committed catalog", () => {
    expect(validateCatalog(catalog)).toEqual([]);
  });

  it("rejects a listing without an offer type", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[0].type = "";
    expect(validateCatalog(broken).join("\n")).toContain("offer type");
  });

  it("rejects a listing without a source", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[0].sources = [];
    expect(validateCatalog(broken).join("\n")).toContain("without a source");
  });

  it("rejects a BR seal without a CNPJ", () => {
    const broken = cloneCatalog() as any;
    delete broken.releases[0].listings[0].br.cnpj;
    expect(validateCatalog(broken).join("\n")).toContain("CNPJ");
  });

  it("rejects a release date that is invalid, unsourced or after its read date", () => {
    for (const change of [{ date: "2026-02-30" }, { source: undefined }, { date: "2026-12-24" }]) {
      const broken = cloneCatalog() as any;
      Object.assign(broken.releases[0].released, change);
      expect(validateCatalog(broken)).not.toEqual([]);
    }
  });

  it("rejects an invalid catalog read date", () => {
    const broken = cloneCatalog() as any;
    broken.readDate = "22/12/2026";
    const errors = validateCatalog(broken).join("\n");
    expect(errors).toContain("catalog: invalid read date");
  });

  it("rejects an invalid listing read date without relying on the catalog date", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[0].readDate = "2026-13-40";
    const errors = validateCatalog(broken).join("\n");
    expect(errors).toContain("invalid read date");
  });

  it("rejects a catalog read date in the future", () => {
    const broken = cloneCatalog() as any;
    broken.readDate = "2099-01-01";
    expect(validateCatalog(broken).join("\n")).toContain("in the future");
  });

  it("rejects a listing read date after the catalog read date", () => {
    const broken = cloneCatalog() as any;
    broken.readDate = "2026-12-01";
    for (const release of broken.releases) {
      for (const listing of release.listings) listing.readDate = "2026-12-01";
    }
    broken.releases[0].listings[0].readDate = "2026-12-02";
    expect(validateCatalog(broken).join("\n")).toContain("after catalog read date");
  });

  it("rejects a malformed https URL that passes the prefix regex", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[0].sources[0].url = "https://[";
    expect(validateCatalog(broken).join("\n")).toContain("URL must be https");
  });

  it("rejects duplicate listing ids", () => {
    const broken = cloneCatalog() as any;
    broken.releases[1].listings[1].id = broken.releases[1].listings[0].id;
    expect(validateCatalog(broken).join("\n")).toContain("duplicate listing id");
  });

  it("rejects an unknown host", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[0].host = "NoSuchHost";
    expect(validateCatalog(broken).join("\n")).toContain("unknown host");
  });

  it("rejects a non-https source URL", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[0].sources[0].url = "http://notholy.com/en/models";
    expect(validateCatalog(broken).join("\n")).toContain("must be https");
  });

  it("rejects absent price with a unit", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[0].price = { unit: "USD per 1M tokens" };
    expect(validateCatalog(broken).join("\n")).toContain("absent price");
  });

  it("rejects visible text outside English", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].tagline = "模型 sem censura";
    expect(validateCatalog(broken).join("\n")).toContain("not in English");
  });

  it("rejects a chat only listing without the host quote", () => {
    const broken = cloneCatalog() as any;
    const listing = broken.releases[0].listings[0];
    listing.type = "chat only";
    listing.caveat = "Plan terms apply.";
    expect(validateCatalog(broken).join("\n")).toContain("chat only listing must quote");
  });

  it("rejects a release with no abliteration claim", () => {
    const broken = cloneCatalog() as any;
    for (const listing of broken.releases[0].listings) delete listing.abliteration;
    expect(validateCatalog(broken).join("\n")).toContain("abliteration claim");
  });

  it("rejects a chat only listing without a caveat", () => {
    const broken = cloneCatalog() as any;
    const listing = broken.releases[0].listings[0];
    listing.type = "chat only";
    listing.quote = {
      text: "Chat plan is for interactive, human-driven use only. Not for API traffic.",
      attribution: "Terms (read 2026-12-22)",
      source: { label: "example.com/terms", url: "https://example.com/terms" },
    };
    delete listing.caveat;
    expect(validateCatalog(broken).join("\n")).toContain("chat only listing must carry the caveat");
  });

  it("rejects a slug that does not match its base model", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].slug = "unrelated-name-abliterated";
    expect(validateCatalog(broken).join("\n")).toContain("slug must match base model");
  });

  it("rejects a legacy slug that collides with a live release slug", () => {
    const broken = cloneCatalog() as any;
    broken.legacySlugs[broken.releases[0].slug] = broken.releases[1].slug;
    expect(validateCatalog(broken).join("\n")).toContain("collides with release slug");
  });

  it("ships no catalog copy written in Portuguese", () => {
    expect(validateCatalog(catalog).join("\n")).not.toContain("English");
    expect(JSON.stringify(catalog)).not.toContain("Brasil");
  });
});
