import raw from "./catalog.json";

export const READ_DATE: string = raw.readDate;

export type OfferType = "subscription" | "pay-as-you-go" | "free tier" | "chat only";
export type Direction = "d1" | "d2";

export const OFFER_TYPES: OfferType[] = ["subscription", "pay-as-you-go", "free tier", "chat only"];

export interface SourceLink {
  label: string;
  url: string;
}

export interface BrInfo {
  entity: string;
  cnpj: string;
  place: string;
  termsUrl: string;
}

export interface Evidence {
  text: string;
  attribution: string;
  source: SourceLink;
}

export interface Price {
  input?: string;
  cachedInput?: string;
  output?: string;
  headline?: string;
  unit: string;
  note?: string;
  promo?: string;
  promoDetail?: string;
}

export interface Listing {
  id: string;
  host: string;
  alias?: string;
  apiId?: string;
  type: OfferType;
  plan?: string;
  br?: BrInfo;
  price: Price;
  context: string;
  maxOutput: string;
  contextExact?: number;
  maxOutputExact?: number;
  capabilities: string[];
  modalities?: string[];
  billing?: string;
  abliteration?: Evidence;
  quote?: Evidence;
  caveat?: string;
  sources: SourceLink[];
  readDate: string;
}

export interface Release {
  slug: string;
  baseModel: string;
  tagline: string;
  listings: Listing[];
}

export interface Host {
  name: string;
  operator?: string;
  country?: string;
  pricingUrl: string;
  termsUrl: string;
  modelsUrl?: string;
  modelsPageUrl?: string;
}

export interface Catalog {
  readDate: string;
  hosts: Host[];
  directorySources: SourceLink[];
  legacySlugs: Record<string, string>;
  releases: Release[];
}

export const catalog: Catalog = raw as Catalog;

export const releases: Release[] = [...catalog.releases].sort((a, b) =>
  a.baseModel.localeCompare(b.baseModel, "en"),
);

export const legacySlugs: Record<string, string> = catalog.legacySlugs;

export const directoryNote = {
  readDate: catalog.readDate,
  sources: catalog.directorySources,
};

export function getHost(name: string): Host | undefined {
  return catalog.hosts.find((host) => host.name === name);
}

export function getRelease(slug: string): Release | undefined {
  return releases.find((release) => release.slug === slug);
}

export interface TitleParts {
  base: string;
  tokens: string[];
}

export function releaseTitleParts(release: Release): TitleParts {
  return { base: release.baseModel, tokens: ["· abliterated"] };
}

export function releaseTitle(release: Release): string {
  const parts = releaseTitleParts(release);
  return `${parts.base} ${parts.tokens.join(" ")}`;
}

export function releaseAliasEntries(release: Release): { alias: string; hosts: string[] }[] {
  const aliases = new Map<string, string[]>();
  for (const listing of release.listings) {
    if (!listing.alias) continue;
    const hosts = aliases.get(listing.alias) ?? [];
    if (!hosts.includes(listing.host)) hosts.push(listing.host);
    aliases.set(listing.alias, hosts);
  }
  return [...aliases].map(([alias, hosts]) => ({ alias, hosts }));
}

export function releaseAliases(release: Release): string[] {
  return releaseAliasEntries(release).map((entry) => entry.alias);
}

function priceNumber(value: string | undefined): number {
  if (!value) return Number.POSITIVE_INFINITY;
  const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

export function listingsCheapestFirst(release: Release): Listing[] {
  return [...release.listings].sort((a, b) => {
    const aToken = Boolean(a.price.input);
    const bToken = Boolean(b.price.input);
    if (aToken !== bToken) return aToken ? -1 : 1;
    if (!aToken) return 0;
    const byInput = priceNumber(a.price.input) - priceNumber(b.price.input);
    if (byInput !== 0) return byInput;
    return priceNumber(a.price.output) - priceNumber(b.price.output);
  });
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function releaseMatchesQuery(release: Release, query: string): boolean {
  const tokens = normalizeSearch(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearch(
    [
      release.baseModel,
      releaseTitle(release),
      ...release.listings.flatMap((listing) => [
        listing.alias ?? "",
        listing.host,
        listing.plan ?? "",
        listing.apiId ?? "",
      ]),
    ].join(" "),
  );
  return tokens.every((token) => haystack.includes(token));
}

export function cheapestInput(listing: Listing): string | undefined {
  return listing.price.input;
}
