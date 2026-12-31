import { describe, expect, it } from "vitest";
import {
  activeListings,
  filterDirectory,
  getRelease,
  legacySlugs,
  listingMatchesQuery,
  listingsCheapestFirst,
  priceNumber,
  releaseAliasEntries,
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

  it("orders token listings cheapest first, breaking input ties by output, then plans", () => {
    const kimi = getRelease("kimi-k3-1-pro-abliterated");
    expect(kimi).toBeDefined();
    if (!kimi) return;
    const ordered = listingsCheapestFirst(kimi);
    const tokens = ordered.filter((listing) => listing.price.input);
    const plans = ordered.filter((listing) => !listing.price.input);
    expect(tokens.length).toBeGreaterThan(0);
    expect(plans.length).toBeGreaterThan(0);
    expect(ordered.slice(0, tokens.length)).toEqual(tokens);
    expect(ordered.slice(tokens.length)).toEqual(plans);
    const keys = tokens.map((listing) => [
      priceNumber(listing.price.input),
      priceNumber(listing.price.output),
    ]);
    expect(keys).toEqual([...keys].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
    expect(tokens.map((listing) => listing.host)).toContain("NotHoly");
    expect(tokens.map((listing) => listing.host)).toContain("Abliterator");
    expect(tokens.map((listing) => listing.host)).toContain("Logits");
  });

  it("sorts literal Free input listings ahead of paid ones and keeps the display text", () => {
    const deepseek = getRelease("deepseek-v4-1-flash-1214-abliterated");
    expect(deepseek).toBeDefined();
    if (!deepseek) return;
    const free = deepseek.listings.find((listing) => listing.price.input === "Free");
    expect(free).toMatchObject({ host: "Unlid", price: { input: "Free", output: "Free" } });
    expect(priceNumber("Free")).toBe(0);
    expect(priceNumber("Free 1M tokens/day")).toBe(0);
    expect(listingsCheapestFirst(deepseek)[0].price.input).toBe("Free");
  });

  it("groups hosts that serve the same base under one release and keeps chat-only rows last", () => {
    const deepseek = getRelease("deepseek-v4-1-flash-1214-abliterated");
    expect(deepseek).toBeDefined();
    if (!deepseek) return;
    expect(new Set(deepseek.listings.map((listing) => listing.host)).size).toBeGreaterThanOrEqual(10);
    const firstPlan = deepseek.listings.findIndex((listing) => !listing.price.input);
    expect(firstPlan).toBeGreaterThan(0);
    expect(deepseek.listings.slice(firstPlan).every((listing) => listing.type !== "pay-as-you-go")).toBe(
      true,
    );

    const gemma = getRelease("gemma-4-31b-abliterated");
    expect(gemma?.listings.at(-1)?.type).toBe("chat only");
    const chatOnly = releases
      .flatMap((release) => release.listings)
      .filter((listing) => listing.type === "chat only");
    expect(chatOnly.length).toBeGreaterThan(0);
    expect(chatOnly.every((listing) => listing.host === "Featherless" && listing.quote)).toBe(true);

    expect(releases.map((release) => release.baseModel)).toEqual(
      expect.arrayContaining([
        "Gemma 4 31B",
        "Gemma 4 26B A4B",
        "Qwen3.8 27B",
        "DeepSeek V4 Pro",
        "DeepSeek R1 Distill Llama 70B",
        "GLM-4.6",
        "Muse Glimmer 1.5 30B",
        "Qwen4 35B",
        "G4 MeroMero 26B A4B",
      ]),
    );
  });

  it("normalizes aliased base names, merges the Qwen4 35B variants and keeps separate bases apart", () => {
    const names = releases.map((release) => release.baseModel);
    for (const alias of [
      "GLM 5.3",
      "GLM 5.3 Flash",
      "GLM 4.6",
      "GLM 4.7 Flash",
      "GLM 5.2",
      "Qwen4 35B A3B",
      "Qwen4 35B-A3B",
      "Ergo",
      "Amazon Ergo 1.0",
      "Gemma 4 26B A4B Chimera X",
      "Qwen 1.5B",
      "Qwen2.5 32B",
      "Qwen3.6 35B A3B",
      "Llama 3 70B Instruct",
      "Llama 3.1 8B Instruct",
      "Llama 3.3 70B",
    ]) {
      expect(names, alias).not.toContain(alias);
    }
    for (const canonical of [
      "GLM-5.3",
      "GLM-5.3 Flash",
      "GLM-4.6",
      "GLM-4.7 Flash",
      "GLM-5.2",
      "Qwen4 35B",
      "Amazon Ergo",
      "Gemma 4 26B A4B",
      "Qwen2.5 1.5B Instruct",
      "Qwen2.5 32B Instruct",
      "Qwen3.6 35B",
      "Llama 3 70B",
      "Llama 3.1 8B",
      "Llama 3.3 70B Instruct",
      "G4 MeroMero 26B A4B",
    ]) {
      expect(names, canonical).toContain(canonical);
    }
    const qwen4 = getRelease("qwen4-35b-abliterated");
    expect(qwen4?.baseModel).toBe("Qwen4 35B");
    expect(qwen4?.listings.some((listing) => listing.alias?.startsWith("Qwen4 35B A3B"))).toBe(true);
    expect(qwen4?.listings.some((listing) => listing.alias?.startsWith("Qwen4 35B-A3B"))).toBe(true);
    expect(new Set(qwen4?.listings.map((listing) => listing.host)).size).toBeGreaterThan(15);
    const mero = getRelease("g4-meromero-26b-a4b-abliterated");
    const gemma = getRelease("gemma-4-26b-a4b-abliterated");
    expect(mero?.listings.some((listing) => listing.host === "AI Horde")).toBe(true);
    expect(mero?.listings.filter((listing) => listing.host === "Featherless")).toHaveLength(2);
    expect(
      mero?.listings
        .filter((listing) => listing.host === "Featherless")
        .map((listing) => listing.type)
        .sort(),
    ).toEqual(["chat only", "pay-as-you-go"]);
    expect(mero?.summary).toBe("2 hosts · 3 listings");
    expect(mero?.model?.baseModel).toBe("G4 MeroMero 26B A4B");
    expect(gemma?.listings.some((listing) => listing.host === "Featherless")).toBe(false);
    expect(gemma?.listings.some((listing) => listing.quote?.text.includes("MeroMero"))).toBe(false);
  });

  it("keeps deprecated listings in data but hides them from active counts and search", () => {
    const all = releases.flatMap((release) => release.listings);
    const deprecated = all.filter((listing) => listing.deprecated);
    expect(all).toHaveLength(384);
    expect(activeListings(all)).toHaveLength(364);
    expect(deprecated.map((listing) => listing.id).sort()).toEqual([
      "abliteration-abliterated-model-large",
      "magmarouter-inkling-2-mini-xploded",
      "magmarouter-ling-3-2-flash-xploded",
      "nanogpt-dealignai-qwen4-35b-a3b-abliterated",
      "nanogpt-deepseek-deepseek-v4-1-flash-abliterated",
      "nanogpt-deepseek-deepseek-v4-1-flash-abliterated-pro-subscription",
      "notholy-vector-1214",
      "notholy-wisp",
      "openuncensored-ergo-uncensored",
      "openuncensored-kimi-k3-1-pro-uncensored",
      "outrun-glm-5-3-flash-apex-abliterated",
      "outrun-ling-3-1-flash-abliterated",
      "uncensoredllm-deepseek-r1-distill-llama-70b-abliterated",
      "uncensoredllm-deepseek-r1-distill-llama-70b-abliterated-plus-subscription",
      "uncensoredllm-llama-3-3-70b-abliterated",
      "uncensoredllm-llama-3-3-70b-abliterated-plus-subscription",
      "uncensoredllm-qwen2-5-32b-abliterated",
      "uncensoredllm-qwen2-5-32b-abliterated-plus-subscription",
      "wildwest-inkling-2-mini-outlaw",
      "wildwest-ling-3-2-flash-outlaw",
    ]);
    for (const release of releases) {
      const active = activeListings(release);
      expect(active.every((listing) => !listing.deprecated)).toBe(true);
      const hostCount = new Set(active.map((listing) => listing.host)).size;
      expect(release.summary).toBe(
        `${hostCount} ${hostCount === 1 ? "host" : "hosts"} · ${active.length} ${active.length === 1 ? "listing" : "listings"}`,
      );
    }
    const deepseek1214 = getRelease("deepseek-v4-1-flash-1214-abliterated");
    const notholyAlias = deepseek1214
      ? releaseAliasEntries(deepseek1214).filter((entry) => entry.label === "NotHoly Vector Flash 1214")
      : [];
    expect(notholyAlias).toHaveLength(1);
    expect(notholyAlias[0]?.hosts).toEqual(["NotHoly"]);
    const deepseek = getRelease("deepseek-v4-1-flash-abliterated");
    expect(deepseek && releaseMatchesQuery(deepseek, "notholy-wisp")).toBe(false);
    expect(deepseek && releaseMatchesQuery(deepseek, "NotHoly Wisp Flash")).toBe(false);
    const kimi = getRelease("kimi-k3-1-pro-abliterated");
    expect(kimi && releaseMatchesQuery(kimi, "notholy-wraith")).toBe(true);
  });

  it("keeps the host API ids exactly as printed, including colon and unprefixed variants", () => {
    const all = releases.flatMap((release) => release.listings);
    const obscurify = all.filter((listing) => listing.host === "Obscurify.ai");
    expect(obscurify.map((listing) => listing.apiId)).toContain(
      "lyber/deepseek-v4.1-flash-1214-abliterated:thinking",
    );
    expect(obscurify.map((listing) => listing.apiId)).toContain(
      "deepseek/deepseek-v4.1-flash-1017-abliterated:thinking",
    );
    expect(obscurify.some((listing) => listing.apiId?.endsWith("-thinking"))).toBe(false);

    const abliteration = all.filter(
      (listing) => listing.host === "Abliteration" && listing.type === "subscription",
    );
    expect(abliteration.map((listing) => listing.apiId).sort()).toEqual([
      "abliterated-model-large-flash",
      "abliterated-model-large-flash-v2",
      "abliterated-model-large-v2",
    ]);
    expect(abliteration.some((listing) => listing.apiId?.startsWith("abliteration-"))).toBe(false);

    const venice = all.filter((listing) => listing.host === "Venice");
    expect(venice.map((listing) => listing.apiId)).toEqual(
      expect.arrayContaining([
        "abliteration-abliterated-model-large-flash",
        "abliteration-abliterated-model-large-flash-v2",
        "abliteration-abliterated-model-large-v2",
      ]),
    );
  });

  it("keeps the NanoGPT uncensored-fast listing at the published 1M-token context", () => {
    const fast = releases
      .flatMap((release) => release.listings)
      .find((listing) => listing.apiId === "heabsy/qwen3.8-27b-uncensored-fast");
    expect(fast?.host).toBe("NanoGPT");
    expect(fast?.context).toBe("1,048,576");
    expect(fast?.maxOutput).toBe("235,929");
  });

  it("keeps quotes as literal excerpts, with ellipsis only as a trailing truncation", () => {
    const all = releases.flatMap((release) => release.listings);
    const quotes = all.flatMap((listing) =>
      [listing.abliteration, listing.quote].filter((quote): quote is NonNullable<typeof quote> =>
        Boolean(quote),
      ),
    );
    expect(quotes).toHaveLength(384);
    for (const quote of quotes) {
      expect(quote.text, quote.source.url).not.toContain("...");
      expect(quote.text.replace(/…$/, ""), quote.source.url).not.toContain("…");
      if (quote.text.endsWith("…")) {
        const prefix = quote.text.slice(0, -1).trimEnd();
        expect(prefix, quote.source.url).toBeTruthy();
        expect(prefix.at(-1), quote.source.url).toMatch(/[\p{L}\p{N}.,;:'"?)]/u);
      }
    }

    for (const host of ["MagmaRouter", "Wild West"]) {
      const fields = all.filter(
        (listing) => listing.host === host && listing.abliteration?.text === '"abliterated":true',
      );
      expect(fields).toHaveLength(6);
      expect(
        all.some((listing) => listing.host === host && listing.abliteration?.text === '"abliterated": true'),
      ).toBe(false);
    }

    const unbottled = all.filter((listing) => listing.host === "unbottled.ai" && listing.abliteration);
    expect(unbottled).toHaveLength(14);
    for (const listing of unbottled) {
      expect(listing.abliteration?.text).toBe("The base model’s weights were modified to reduce refusals.");
    }

    const abliteration = all.filter((listing) => listing.host === "Abliteration" && listing.abliteration);
    expect(
      abliteration.find((listing) => listing.apiId === "abliterated-model-large")?.abliteration?.text,
    ).toBe("Abliterated Large");
    expect(abliteration.some((listing) => listing.abliteration?.text.includes(" ... "))).toBe(false);
  });

  it("uses canonical Unbottled page URLs while preserving dotted API ids", () => {
    const unbottled = releases
      .flatMap((release) => release.listings)
      .filter((listing) => listing.host === "unbottled.ai");
    for (const { apiId, slug } of [
      { apiId: "qwen3.8-27b-abliterated-heabsy", slug: "qwen3-8-27b-abliterated-heabsy" },
      {
        apiId: "deepseek-v4.1-flash-1017-abliterated-csf",
        slug: "deepseek-v4-1-flash-1017-abliterated-csf",
      },
      { apiId: "mimo-v2.6-flash-abliterated", slug: "mimo-v2-6-flash-abliterated" },
      { apiId: "glm-5.3-abliterated", slug: "glm-5-3-abliterated" },
    ]) {
      const rows = unbottled.filter((listing) => listing.apiId === apiId);
      expect(rows, apiId).toHaveLength(2);
      for (const listing of rows) {
        const expectedUrl = `https://unbottled.ai/en-GLOBAL/models/${slug}`;
        expect(
          listing.sources.some((source) => source.url === expectedUrl),
          apiId,
        ).toBe(true);
        expect(
          listing.sources.some((source) => source.url.includes(`/models/${apiId}`)),
          apiId,
        ).toBe(false);
        expect(listing.abliteration?.source.url).toBe(expectedUrl);
        expect(listing.abliteration?.source.label).toBe(`unbottled.ai/en-GLOBAL/models/${slug}`);
      }
    }
  });

  it("records the Chutes API JSON versus page price divergence in the note", () => {
    const listing = releases
      .flatMap((release) => release.listings)
      .find(
        (item) =>
          item.host === "Chutes" && item.apiId === "dealignai/DeepSeek-V4.1-Flash-1214-UNCENSORED-TEE",
      );
    expect(listing?.price.input).toBe("$0.55");
    expect(listing?.price.cachedInput).toBe("$0.077");
    expect(listing?.price.output).toBe("$1.40");
    expect(listing?.price.note).toContain("Price conflict (read 2026-12-22)");
    expect(listing?.price.note).toContain("https://chutes.ai/models/21bde615-9ded-5c1b-8252-1c5eb5bb270a/");
    expect(listing?.price.note).toContain("https://chutes.ai/api/models");
    expect(listing?.price.note).toContain("prints input $0.32 / output $1.28");
    expect(listing?.price.note).toContain("input $0.55 / cache read $0.077 / output $1.40");
    expect(listing?.price.note).toContain("This listing follows the API JSON");
  });

  it("records the Venice page versus API price divergences in the notes", () => {
    const all = releases.flatMap((release) => release.listings);
    const cases = [
      {
        apiId: "abliteration-abliterated-model-large-flash",
        page: "https://venice.ai/models/abliteration-abliterated-model-large-flash",
        pagePrices: "input $1.25 / cached input $0.13 / output $2.50",
        apiPrices: "input $0.625 / cached input $0.0625 / output $1.25",
      },
      {
        apiId: "abliteration-abliterated-model-large-v2",
        page: "https://venice.ai/models/abliteration-abliterated-model-large-v2",
        pagePrices: "input $3 / cached input $0.30 / output $5",
        apiPrices: "input $1.5 / cached input $0.15 / output $2.5",
      },
      {
        apiId: "e2ee-deepseek-v4-1-flash-1017-abliterated",
        page: "https://venice.ai/models/e2ee-deepseek-v4-1-flash-1017-abliterated",
        pagePrices: "input $0.38 / cached input $0.01 / output $1.50",
        apiPrices: "input $0.1875 / cached input $0.00375 / output $0.75",
      },
    ];
    for (const { apiId, page, pagePrices, apiPrices } of cases) {
      const listing = all.find(
        (item) => item.host === "Venice" && item.type === "pay-as-you-go" && item.apiId === apiId,
      );
      expect(listing, apiId).toBeDefined();
      expect(listing?.price.note, apiId).toContain("Price conflict (read 2026-12-22)");
      expect(listing?.price.note, apiId).toContain(page);
      expect(listing?.price.note, apiId).toContain("https://api.venice.ai/api/v1/models");
      expect(listing?.price.note, apiId).toContain(pagePrices);
      expect(listing?.price.note, apiId).toContain(apiPrices);
      expect(listing?.price.note, apiId).toContain("This listing follows the model page");
    }
  });

  it("attaches registry metadata to matching bases and keeps unconfirmed fields null", () => {
    const glm = getRelease("glm-5-3-abliterated");
    expect(glm?.model?.baseModel).toBe("GLM-5.3");
    expect(glm?.model?.size).toBe("753B total");
    expect(glm?.model?.context).toBe("1,048,576");
    expect(glm?.model?.license).toBe("GLM-5.3 License");
    expect(glm?.model?.readDate).toBe("2026-12-22");
    expect(glm?.model?.hfRepos.length).toBe(5);
    expect(getRelease("qwen4-35b-abliterated")?.model?.baseModel).toBe("Qwen4 35B");
    expect(getRelease("amazon-ergo-abliterated")?.model?.baseModel).toBe("Amazon Ergo");
    // Hosts name only the Qwen4 family, so the variant's size and license stay unconfirmed.
    expect(getRelease("qwen4-abliterated")?.model).toMatchObject({
      size: null,
      context: "1,000,000",
      license: null,
      hfRepos: [],
    });
    expect(getRelease("neuraldaredevil-8b-abliterated")?.model).toMatchObject({
      size: "8.03B total",
      context: "8,192",
      license: "Llama 3 Community License",
    });
    expect(getRelease("deepseek-v4-pro-abliterated")?.model?.hfRepos).toEqual([]);
  });

  it("pairs Arli AI Core rows with the Core plan context and keeps the model maximum in the note", () => {
    const arli = releases
      .flatMap((release) => release.listings)
      .filter((listing) => listing.host === "Arli AI");
    expect(arli).toHaveLength(11);
    for (const listing of arli) {
      expect(listing.plan).toBe("Core");
      expect(listing.type).toBe("subscription");
      expect(listing.context).toBe("32,768");
      expect(listing.price.headline).toBe("$15");
      expect(listing.price.unit).toBe("/ month");
      expect(listing.price.note).toContain("Core $15/month (32K max context");
      expect(listing.price.note).toMatch(/Model maximum context [0-9,]+ tokens/);
    }
    const deepseek = getRelease("deepseek-v4-1-flash-1214-abliterated");
    expect(deepseek?.listings.find((listing) => listing.host === "Arli AI")?.price.note).toContain(
      "Model maximum context 524,288 tokens",
    );
    const glm = getRelease("glm-4-6-abliterated");
    expect(glm?.listings.find((listing) => listing.host === "Arli AI")?.price.note).toContain(
      "Model maximum context 202,752 tokens",
    );
  });

  it("prices plan-only listings by the month and metered plans per token", () => {
    const all = releases.flatMap((release) => release.listings);
    const planOnly = all.filter(
      (listing) => (listing.type === "subscription" || listing.type === "chat only") && !listing.price.input,
    );
    expect(planOnly.length).toBeGreaterThan(0);
    for (const listing of planOnly) {
      expect(listing.price.headline).toMatch(/^\$/);
      expect(listing.price.unit).toBe("/ month");
      expect(listing.price.input).toBeUndefined();
    }
    const meteredPlans = all.filter((listing) => listing.type === "subscription" && listing.price.input);
    expect(meteredPlans.length).toBeGreaterThan(0);
    for (const listing of meteredPlans) {
      expect(listing.price.unit).toBe("per 1M tokens");
    }
    const glm46 = getRelease("glm-4-6-abliterated");
    expect(glm46?.listings.some((listing) => listing.host === "Arli AI" && listing.plan === "Core")).toBe(
      true,
    );
  });

  it("prices free tiers at zero per token", () => {
    const free = releases
      .flatMap((release) => release.listings)
      .filter((listing) => listing.type === "free tier");
    expect(free.length).toBeGreaterThan(0);
    for (const listing of free) {
      expect(listing.price.input).toMatch(/^(free|\$0(\.0+)?)$/i);
      expect(listing.price.output).toMatch(/^(free|\$0(\.0+)?)$/i);
    }
  });

  it("searches by host scoped names, uncensored aliases and offer type", () => {
    const deepseek1017 = getRelease("deepseek-v4-1-flash-1017-abliterated");
    const gemma = getRelease("gemma-4-31b-abliterated");
    const qwen38 = getRelease("qwen3-8-27b-abliterated");
    const kimi = getRelease("kimi-k3-1-pro-abliterated");
    expect(deepseek1017 && releaseMatchesQuery(deepseek1017, "Abliteration")).toBe(true);
    expect(gemma && releaseMatchesQuery(gemma, "Chutes")).toBe(true);
    expect(qwen38 && releaseMatchesQuery(qwen38, "orcarouter")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "CyberHarvey")).toBe(true);
    expect(kimi && releaseMatchesQuery(kimi, "UnlockedCORE")).toBe(true);
  });

  it("matches individual listings by host, alias, plan, API id and offer type", () => {
    const kimi = getRelease("kimi-k3-1-pro-abliterated");
    const logits = kimi?.listings.filter((listing) => listing.host === "Logits");
    const venice = kimi?.listings.find((listing) => listing.host === "Venice");
    expect(logits?.length).toBe(1);
    expect(logits && listingMatchesQuery(logits[0], "Logits")).toBe(true);
    expect(logits && listingMatchesQuery(logits[0], "logits/kimi-k3.1-pro-abliterated")).toBe(true);
    expect(venice && listingMatchesQuery(venice, "Logits")).toBe(false);
    expect(venice && listingMatchesQuery(venice, "pay-as-you-go")).toBe(true);
    const arli = releases
      .flatMap((release) => release.listings)
      .find((listing) => listing.host === "Arli AI");
    expect(arli && listingMatchesQuery(arli, "Arli Core")).toBe(true);
    expect(arli && listingMatchesQuery(arli, "Logits")).toBe(false);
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

  it("matches a dotted version as one number, not as loose digits", () => {
    const names = (query: string) => filterDirectory(releases, { query }).map((r) => r.baseModel);
    expect(names("4.1")).toEqual([
      "DeepSeek V4.1 Flash",
      "DeepSeek V4.1 Flash 1017",
      "DeepSeek V4.1 Flash 1214",
    ]);
    expect(names("llama 3.3")).toEqual(["Llama 3.3 70B Instruct"]);
    expect(names("qwen 3.5")).toEqual(["Qwen3.5 27B", "Qwen3.5 4B", "Qwen3.5 9B"]);
    expect(names("qwen 1.5")).toEqual(["Qwen2.5 1.5B Instruct", "Qwen2.5 1.5B VibeThinker"]);
    expect(names("deepseek-v4.1-flash-1017")).toContain("DeepSeek V4.1 Flash 1017");
  });

  it("points every legacy slug at an existing release", () => {
    for (const [legacy, target] of Object.entries(legacySlugs)) {
      expect(legacy).not.toBe(target);
      expect(getRelease(target), `target of ${legacy}`).toBeDefined();
    }
  });

  it("keeps the main NotHoly and GLM redirects in the legacy map", () => {
    expect(legacySlugs).toMatchObject({
      "notholy-specter": "glm-5-3-abliterated",
      "notholy-pulse": "glm-5-3-flash-abliterated",
      "glm-5-3-abliterated-notholy": "glm-5-3-abliterated",
      "glm-5-3-flash-abliterated-notholy": "glm-5-3-flash-abliterated",
    });
  });
});
