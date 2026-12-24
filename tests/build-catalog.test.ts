import { describe, expect, it } from "vitest";
import {
  buildCatalog,
  type HostFile,
  type HostFileListing,
  releaseSlugFor,
  slugify,
  summarizeRelease,
} from "../src/data/build-catalog";
import { activeListings } from "../src/data/catalog";

function listing(overrides: Partial<HostFileListing> = {}): HostFileListing {
  return {
    baseModel: "Kimi K3.1 Pro",
    type: "pay-as-you-go",
    price: { input: "$1.00", cachedInput: "$0.10", output: "$2.00", unit: "USD per 1M tokens" },
    context: "1,048,576 tokens",
    maxOutput: "262,144 tokens",
    capabilities: ["128K context window"],
    quote: {
      text: "We removed the refusal direction from the weights.",
      attribution: "Model card",
      source: "https://host.example/models",
    },
    sources: [{ label: "host.example/models", url: "https://host.example/models" }],
    readDate: "2026-12-22",
    ...overrides,
  };
}

function hostFile(
  id: string,
  listings: HostFileListing[],
  overrides: Partial<HostFile["host"]> = {},
): HostFile {
  return {
    host: {
      id,
      name: id.charAt(0).toUpperCase() + id.slice(1),
      pricingUrl: `https://${id}.example/pricing`,
      termsUrl: `https://${id}.example/terms`,
      ...overrides,
    },
    listings,
  };
}

describe("slug and summary helpers", () => {
  it("slugifies punctuation and accents", () => {
    expect(slugify("DeepSeek V4.1 Flash 1214")).toBe("deepseek-v4-1-flash-1214");
    expect(slugify("Qwen4 35B")).toBe("qwen4-35b");
    expect(slugify("  Foo__Bar!! ")).toBe("foo-bar");
  });

  it("derives the release slug as <base>-abliterated without doubling the suffix", () => {
    expect(releaseSlugFor("Kimi K3.1 Pro")).toBe("kimi-k3-1-pro-abliterated");
    expect(releaseSlugFor("Kimi K3.1 Pro Abliterated")).toBe("kimi-k3-1-pro-abliterated");
  });

  it("summarizes host and listing counts", () => {
    const built = buildCatalog([hostFile("alpha", [listing()])]);
    expect(summarizeRelease(built.releases[0].listings)).toBe("1 host · 1 listing");
    expect(built.releases[0].summary).toBe("1 host · 1 listing");
  });

  it("summarizes active listings without counting deprecated rows", () => {
    const built = buildCatalog([
      hostFile("alpha", [listing(), listing({ deprecated: true, replacement: "alpha-new", plan: "old" })]),
    ]);
    expect(built.releases[0].listings).toHaveLength(2);
    expect(activeListings(built.releases[0])).toHaveLength(1);
    expect(built.releases[0].summary).toBe("1 host · 1 listing");
  });
});

describe("buildCatalog", () => {
  it("groups listings by base model into one release and picks the max read date", () => {
    const built = buildCatalog([
      hostFile("alpha", [listing({ readDate: "2026-12-20" })]),
      hostFile(
        "beta",
        [
          listing({
            readDate: "2026-12-22",
            sources: [{ label: "beta.example/models", url: "https://beta.example/models" }],
          }),
        ],
        {
          pricingUrl: "https://beta.example/pricing",
          termsUrl: "https://beta.example/terms",
        },
      ),
    ]);
    expect(built.releases).toHaveLength(1);
    expect(built.releases[0].slug).toBe("kimi-k3-1-pro-abliterated");
    expect(built.releases[0].listings.map((item) => item.host)).toEqual(["Alpha", "Beta"]);
    expect(built.readDate).toBe("2026-12-22");
    expect(built.hosts.map((host) => host.id)).toEqual(["alpha", "beta"]);
  });

  it("orders token listings by input then output, ahead of non-token listings", () => {
    const built = buildCatalog([
      hostFile("chatty", [
        listing({
          type: "chat only",
          price: { headline: "$5", unit: "/ month" },
          quote: {
            text: "Chat plan is for interactive use, not for reselling.",
            attribution: "Terms",
            source: "https://chatty.example/terms",
          } as any,
        }),
      ]),
      hostFile("pricey", [
        listing({ price: { input: "$4.00", output: "$20.00", unit: "USD per 1M tokens" } }),
      ]),
      hostFile("tie", [listing({ price: { input: "$4.00", output: "$15.00", unit: "USD per 1M tokens" } })]),
      hostFile("cheap", [listing({ price: { input: "$1.60", output: "$3.20", unit: "USD per 1M tokens" } })]),
    ]);
    expect(built.releases[0].listings.map((item) => item.host)).toEqual(["Cheap", "Tie", "Pricey", "Chatty"]);
  });

  it("keeps the host alias and API id, and omits aliases that equal the title or base", () => {
    const built = buildCatalog([
      hostFile("alpha", [
        listing({ alias: "Alpha Ghost", apiId: "alpha-ghost" }),
        listing({
          alias: "Kimi K3.1 Pro",
          plan: "Pro",
          price: { input: "$2.00", output: "$4.00", unit: "USD per 1M tokens" },
        }),
      ]),
    ]);
    const [first, second] = built.releases[0].listings;
    expect(first.alias).toBe("Alpha Ghost");
    expect(first.apiId).toBe("alpha-ghost");
    expect(first.id).toBe("alpha-ghost");
    expect(second.alias).toBeUndefined();
    expect(second.plan).toBe("Pro");
    expect(second.id).toBe("alpha-kimi-k3-1-pro-pro");
  });

  it("turns a quote into an abliteration claim for token offers and into the terms quote for chat only", () => {
    const built = buildCatalog([
      hostFile("alpha", [
        listing(),
        listing({
          type: "chat only",
          plan: "Chat plan",
          price: { headline: "$25", unit: "/ month", note: "Billed monthly." },
          declaredAbliterated: false,
          quote: {
            text: "Not for reselling, app traffic or automation.",
            attribution: "Host terms",
            source: "https://alpha.example/terms",
          },
        }),
      ]),
    ]);
    const token = built.releases[0].listings.find((item) => item.type === "pay-as-you-go");
    const chat = built.releases[0].listings.find((item) => item.type === "chat only");
    expect(token?.abliteration?.text).toContain("refusal direction");
    expect(token?.abliteration?.source.label).toBe("host.example/models");
    expect(token?.quote).toBeUndefined();
    expect(chat?.quote?.text).toContain("Not for reselling");
    expect(chat?.quote?.source.label).toBe("alpha.example/terms");
    expect(chat?.abliteration).toBeUndefined();
    expect(chat?.price).toEqual({ headline: "$25", unit: "/ month", note: "Billed monthly." });
  });

  it("attaches host BR details to each listing and dedupes directory sources", () => {
    const br = {
      entity: "Mcad Digital Solucoes Ltda",
      cnpj: "59.611.478/0001-09",
      place: "Palhoça/SC",
      termsUrl: "https://alpha.example/terms",
    };
    const built = buildCatalog([
      hostFile(
        "alpha",
        [
          listing(),
          listing({ plan: "2", price: { input: "$3.00", output: "$5.00", unit: "USD per 1M tokens" } }),
        ],
        { br },
      ),
      hostFile(
        "beta",
        [
          listing({
            sources: [
              { label: "host.example/models", url: "https://host.example/models" },
              { label: "beta.example/models", url: "https://beta.example/models" },
            ],
          }),
        ],
        {
          pricingUrl: "https://beta.example/pricing",
          termsUrl: "https://beta.example/terms",
        },
      ),
    ]);
    expect(
      built.releases[0].listings
        .filter((item) => item.host === "Alpha")
        .every((item) => item.br?.cnpj === br.cnpj),
    ).toBe(true);
    expect(built.directorySources.map((source) => source.url)).toEqual([
      "https://host.example/models",
      "https://beta.example/models",
    ]);
  });

  it("applies curated release details and falls back to the summary when absent", () => {
    const released = {
      date: "2026-10-23",
      source: { label: "host.example/release", url: "https://host.example/release" },
      readDate: "2026-12-23",
    };
    const built = buildCatalog(
      [
        hostFile("alpha", [listing({ readDate: "2026-12-22" })]),
        hostFile("beta", [listing({ baseModel: "Other Base" })], {
          pricingUrl: "https://beta.example/pricing",
          termsUrl: "https://beta.example/terms",
        }),
      ],
      {},
      [],
      {},
      {
        "kimi-k3-1-pro-abliterated": { tagline: "Curated release line.", released },
      },
    );
    const kimi = built.releases.find((release) => release.slug === "kimi-k3-1-pro-abliterated");
    const other = built.releases.find((release) => release.slug === "other-base-abliterated");
    expect(kimi?.tagline).toBe("Curated release line.");
    expect(kimi?.released).toEqual(released);
    expect(other?.tagline).toBe("1 host · 1 listing");
    expect(other?.released).toBeUndefined();
    expect(built.readDate).toBe("2026-12-23");
  });

  it("normalizes aliased base names before grouping and attaches registry metadata", () => {
    const model = {
      baseModel: "Canonical Base",
      size: "8B",
      context: "32,768",
      license: "Apache-2.0",
      readDate: "2026-12-22",
      hfRepos: [],
      sources: [{ label: "Model card", url: "https://example.com/base" }],
    };
    const built = buildCatalog(
      [
        hostFile("alpha", [listing({ baseModel: "Alias Base" })]),
        hostFile("beta", [listing({ baseModel: "Canonical Base" })], {
          pricingUrl: "https://beta.example/pricing",
          termsUrl: "https://beta.example/terms",
        }),
        hostFile("gamma", [listing({ baseModel: "Unknown Base" })], {
          pricingUrl: "https://gamma.example/pricing",
          termsUrl: "https://gamma.example/terms",
        }),
      ],
      {},
      [model],
      { "Alias Base": "Canonical Base" },
    );
    const canonical = built.releases.find((release) => release.baseModel === "Canonical Base");
    expect(canonical?.slug).toBe("canonical-base-abliterated");
    expect(canonical?.listings.map((item) => item.host)).toEqual(["Alpha", "Beta"]);
    expect(canonical?.summary).toBe("2 hosts · 2 listings");
    expect(canonical?.model?.baseModel).toBe("Canonical Base");
    const unknown = built.releases.find((release) => release.baseModel === "Unknown Base");
    expect(unknown).toBeDefined();
    expect(unknown?.model).toBeUndefined();
  });

  it("keeps deprecated rows with their replacement note", () => {
    const built = buildCatalog([
      hostFile("alpha", [listing({ deprecated: true, replacement: "notholy-vector", alias: "Old Name" })]),
    ]);
    const [entry] = built.releases[0].listings;
    expect(entry.deprecated).toBe(true);
    expect(entry.replacement).toBe("notholy-vector");
    expect(entry.alias).toBe("Old Name");
    expect(built.releases[0].summary).toBe("0 hosts · 0 listings");
  });

  it("copies the legacy slug map and strips empty price fields", () => {
    const built = buildCatalog(
      [
        hostFile("alpha", [
          listing({ price: { input: "$1.00", cachedInput: "", output: null, unit: "USD per 1M tokens" } }),
        ]),
      ],
      { "old-kimi": "kimi-k3-1-pro-abliterated" },
    );
    expect(built.legacySlugs).toEqual({ "old-kimi": "kimi-k3-1-pro-abliterated" });
    expect(built.releases[0].listings[0].price).toEqual({ input: "$1.00", unit: "USD per 1M tokens" });
  });
});
