import { describe, expect, it } from "vitest";
import catalog from "../src/data/catalog.json";
import { validateCatalog } from "../src/data/catalog-schema";

function cloneCatalog() {
  return structuredClone(catalog) as any;
}

describe("merged catalog validation invariants", () => {
  it("accepts the committed catalog and ships no Portuguese catalog copy", () => {
    expect(validateCatalog(catalog)).toEqual([]);
    expect(validateCatalog(catalog).join("\n")).not.toContain("English");
    expect(JSON.stringify(catalog)).not.toContain("Brasil");
  });

  it("rejects a release date that is invalid, unsourced or after its read date", () => {
    for (const change of [{ date: "2026-02-30" }, { source: undefined }, { date: "2099-01-01" }]) {
      const broken = cloneCatalog();
      const release = broken.releases.find((item: any) => item.released);
      expect(release, "catalog has a dated release").toBeDefined();
      Object.assign(release.released, change);
      expect(validateCatalog(broken)).not.toEqual([]);
    }
  });

  it("rejects invalid catalog and listing dates, including future ones", () => {
    const invalidCatalog = cloneCatalog();
    invalidCatalog.readDate = "22/12/2026";
    expect(validateCatalog(invalidCatalog).join("\n")).toContain("catalog: invalid read date");

    const futureCatalog = cloneCatalog();
    futureCatalog.readDate = "2099-01-01";
    expect(validateCatalog(futureCatalog).join("\n")).toContain("in the future");

    const listingFuture = cloneCatalog();
    listingFuture.releases[0].listings[0].readDate = "2099-01-01";
    expect(validateCatalog(listingFuture).join("\n")).toContain("in the future");

    const afterCatalog = cloneCatalog();
    afterCatalog.readDate = "2026-12-01";
    for (const release of afterCatalog.releases) {
      for (const listing of release.listings) listing.readDate = "2026-12-01";
    }
    afterCatalog.releases[0].listings[0].readDate = "2026-12-02";
    expect(validateCatalog(afterCatalog).join("\n")).toContain("after catalog read date");
  });

  it("rejects malformed and non-https source URLs", () => {
    const malformed = cloneCatalog();
    malformed.releases[0].listings[0].sources[0].url = "https://[";
    expect(validateCatalog(malformed).join("\n")).toContain("URL must be https");

    const plain = cloneCatalog();
    plain.releases[0].listings[0].sources[0].url = "http://notholy.com/en/models";
    expect(validateCatalog(plain).join("\n")).toContain("must be https");
  });

  it("rejects absent prices with a unit", () => {
    const broken = cloneCatalog();
    broken.releases[0].listings[0].price = { unit: "USD per 1M tokens" };
    expect(validateCatalog(broken).join("\n")).toContain("absent price");
  });

  it("rejects a BR seal without a CNPJ or with a Portuguese registered seat", () => {
    const broken = cloneCatalog();
    const listing = broken.releases.flatMap((release: any) => release.listings).find((item: any) => item.br);
    expect(listing, "catalog has a Brazilian listing").toBeDefined();
    delete listing.br.cnpj;
    expect(validateCatalog(broken).join("\n")).toContain("CNPJ");

    const seat = cloneCatalog();
    const seatListing = seat.releases
      .flatMap((release: any) => release.listings)
      .find((item: any) => item.br);
    seatListing.br.place = "Palhoça, Santa Catarina, Brasil";
    expect(validateCatalog(seat).join("\n")).toContain("written in English (Brazil)");
  });

  it("rejects a chat only listing without its quote or caveat", () => {
    const withoutQuote = cloneCatalog();
    const chat = withoutQuote.releases
      .flatMap((release: any) => release.listings)
      .find((listing: any) => listing.type === "chat only");
    expect(chat, "catalog has a chat only listing").toBeDefined();
    delete chat.quote;
    expect(validateCatalog(withoutQuote).join("\n")).toContain("must quote the host terms");

    const withoutCaveat = cloneCatalog();
    const chatCaveat = withoutCaveat.releases
      .flatMap((release: any) => release.listings)
      .find((listing: any) => listing.type === "chat only");
    delete chatCaveat.caveat;
    expect(validateCatalog(withoutCaveat).join("\n")).toContain("must carry the caveat");
  });

  it("rejects a slug that does not match its base model", () => {
    const broken = cloneCatalog();
    broken.releases[0].slug = "unrelated-name-abliterated";
    expect(validateCatalog(broken).join("\n")).toContain("slug must match base model");
  });

  it("rejects a legacy slug that collides with a live release slug", () => {
    const broken = cloneCatalog();
    broken.legacySlugs[broken.releases[0].slug] = broken.releases[1].slug;
    expect(validateCatalog(broken).join("\n")).toContain("collides with release slug");
  });
});
