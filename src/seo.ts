import {
  activeListings,
  catalog,
  listingsCheapestFirst,
  type Release,
  releases,
  releaseTitle,
} from "./data/catalog";

export const SITE = "https://nullpages.aeglelabs.dev";

export const SITE_DESCRIPTION =
  "Compare the API hosts that serve abliterated models: input and output prices, context limits and a dated source for each listing.";

const modelUrl = (release: Release) => `${SITE}/models/${release.slug}`;

const hostsOf = (release: Release) => [...new Set(activeListings(release).map((listing) => listing.host))];

const lastRead = (release: Release) =>
  release.listings
    .map((listing) => listing.readDate)
    .sort()
    .at(-1) as string;

export const TITLE_MAX = 70;
export const DESCRIPTION_MAX = 160;

export function releasePageTitle(release: Release): string {
  const title = releaseTitle(release);
  const full = `${title}: API hosts and prices — NullPages`;
  return full.length <= TITLE_MAX ? full : `${title} — NullPages`;
}

export function releaseDescription(release: Release): string {
  const title = releaseTitle(release);
  const hosts = hostsOf(release);
  const tail = ": prices, context limits and a dated source for each listing.";
  const full = `${title} by API${hosts.length > 0 ? ` from ${hosts.join(", ")}` : ""}${tail}`;
  if (full.length <= DESCRIPTION_MAX) return full;
  for (let shown = hosts.length - 1; shown >= 1; shown--) {
    const clipped = `${title} by API from ${hosts.slice(0, shown).join(", ")} and ${hosts.length - shown} more${tail}`;
    if (clipped.length <= DESCRIPTION_MAX) return clipped;
  }
  return `${title} by API${tail}`;
}

export function homeSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "NullPages",
    url: `${SITE}/`,
    description: SITE_DESCRIPTION,
    inLanguage: "en",
  };
}

export function releaseSchema(release: Release) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: releaseTitle(release),
        url: modelUrl(release),
        description: releaseDescription(release),
        dateModified: lastRead(release),
        inLanguage: "en",
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "NullPages", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: releaseTitle(release), item: modelUrl(release) },
        ],
      },
    ],
  };
}

export function sitemapXml(): string {
  const entry = (loc: string, lastmod: string) => `<url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entry(`${SITE}/`, catalog.readDate),
    ...releases.map((release) => entry(modelUrl(release), lastRead(release))),
    "</urlset>",
    "",
  ].join("\n");
}

export function llmsTxt(): string {
  const models = releases.map((release) => {
    const listings = listingsCheapestFirst(release).map((listing) => {
      const { price } = listing;
      const cost = price.input
        ? `input ${price.input}, cached input ${price.cachedInput ?? "not published"}, output ${price.output ?? "not published"} (${price.unit})`
        : [price.headline ?? "not published", price.unit].join(", ");
      return [
        `- ${listing.host} (${listing.type})`,
        listing.deprecated && "deprecated",
        listing.deprecated && listing.replacement && `replacement ${listing.replacement}`,
        listing.apiId && `API id \`${listing.apiId}\``,
        cost,
        price.note,
        price.promo && [`promo: ${price.promo}`, price.promoDetail].filter(Boolean).join(" "),
        `context ${listing.context}`,
        `max output ${listing.maxOutput}`,
        `read ${listing.readDate}`,
        listing.caveat && `caveat: ${listing.caveat}`,
        `source: ${listing.sources.map((source) => source.url).join(" ")}`,
      ]
        .filter(Boolean)
        .join("; ");
    });
    return [`## ${releaseTitle(release)}`, "", release.tagline, modelUrl(release), "", ...listings].join(
      "\n",
    );
  });

  return [
    "# NullPages",
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "Abliterated models had their refusal behavior removed from the weights. NullPages lists who serves them by API; it does not host models.",
    `Prices are as printed by each host, without conversion, and may have changed since the read date. Catalog last read ${catalog.readDate}.`,
    "",
    ...models.flatMap((block) => [block, ""]),
  ].join("\n");
}
