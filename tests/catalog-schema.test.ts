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

  it("rejects an invalid read date", () => {
    const broken = cloneCatalog() as any;
    broken.readDate = "22/12/2026";
    broken.releases[0].listings[0].readDate = "2026-13-40";
    const errors = validateCatalog(broken).join("\n");
    expect(errors).toContain("invalid read date");
  });

  it("rejects duplicate listing ids", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[1].id = broken.releases[0].listings[0].id;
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
    delete broken.releases[0].listings[1].quote;
    expect(validateCatalog(broken).join("\n")).toContain("chat only listing must quote");
  });

  it("rejects a release with no abliteration claim", () => {
    const broken = cloneCatalog() as any;
    for (const listing of broken.releases[0].listings) delete listing.abliteration;
    expect(validateCatalog(broken).join("\n")).toContain("abliteration claim");
  });
});
