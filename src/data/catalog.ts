import raw from "./catalog.json";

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
  released?: { date: string; source: SourceLink; readDate: string };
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

export interface AliasEntry {
  label: string;
  hosts: string[];
  apiIds: string[];
}

export function releaseAliasEntries(release: Release): AliasEntry[] {
  const entries = new Map<string, AliasEntry>();
  for (const listing of release.listings) {
    const label = listing.alias ?? listing.apiId;
    if (!label) continue;
    const entry = entries.get(label) ?? { label, hosts: [], apiIds: [] };
    if (!entry.hosts.includes(listing.host)) entry.hosts.push(listing.host);
    if (listing.apiId && listing.apiId !== label && !entry.apiIds.includes(listing.apiId)) {
      entry.apiIds.push(listing.apiId);
    }
    entries.set(label, entry);
  }
  return [...entries.values()];
}

export function releaseAliases(release: Release): string[] {
  return [
    ...new Set(release.listings.map((listing) => listing.alias).filter((v): v is string => Boolean(v))),
  ];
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

export function hostPage(listing: Listing, baseModel: string): string {
  const base = baseModel.toLowerCase().replaceAll(" ", "-");
  const urls = listing.sources.map((source) => source.url);
  return urls.find((url) => url.includes(base)) ?? urls.find((url) => url.endsWith("/pricing")) ?? urls[0];
}

export function listingsBrazilianFirst(release: Release): Listing[] {
  return listingsCheapestFirst(release).sort((a, b) => Number(!a.br) - Number(!b.br));
}

export function commonValue(values: string[]): string | undefined {
  return new Set(values).size === 1 ? values[0] : undefined;
}

export function normalizeSearch(value: string): string {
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
      releaseContextLabel(release),
      ...releaseCapabilities(release),
      releaseMatchesTab(release, "tools") ? "tool calling tools" : "",
      releaseMatchesTab(release, "image") ? "image input images vision" : "",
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

function bigrams(value: string): Set<string> {
  const text = normalizeSearch(value).replaceAll(" ", "");
  return new Set(Array.from({ length: Math.max(text.length - 1, 0) }, (_, i) => text.slice(i, i + 2)));
}

export function suggestReleases(query: string, limit = 3): Release[] {
  const wanted = bigrams(query);
  if (wanted.size === 0) return [];
  return releases
    .map((release) => {
      const name = bigrams(release.baseModel);
      const shared = [...wanted].filter((pair) => name.has(pair)).length;
      return { release, score: shared / wanted.size };
    })
    .filter(({ score }) => score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ release }) => release);
}

export type DirectorySort = "newest" | "oldest" | "name" | "cheapest" | "providers";

export const DIRECTORY_SORTS: DirectorySort[] = ["newest", "oldest", "name", "cheapest", "providers"];

export const RELEASED_WITHIN = ["30", "90", "180"];

export function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

// Columns each host tile takes in the six-column bento, cheapest first; every row ends full.
export function bentoSpans(count: number): number[] {
  if (count <= 1) return [6];
  if (count === 2) return [4, 2];
  const tail = count - 3;
  const wide = tail === 1 ? 1 : tail % 3 === 0 ? 0 : tail % 3 === 1 ? 4 : 2;
  return [4, 2, 2, ...Array.from({ length: tail }, (_, i) => (i < wide ? (tail === 1 ? 6 : 3) : 2))];
}

export function lowestInputPrice(release: Release): number {
  const priced = release.listings
    .map((listing) => priceNumber(listing.price.input))
    .filter((value) => Number.isFinite(value));
  return priced.length > 0 ? Math.min(...priced) : Number.POSITIVE_INFINITY;
}

export type DirectoryTab = "all" | "ctx1m" | "image" | "reasoning" | "tools";

export const DIRECTORY_TABS: DirectoryTab[] = ["all", "ctx1m", "image", "reasoning", "tools"];

export function releaseHostCount(release: Release): number {
  return new Set(release.listings.map((listing) => listing.host)).size;
}

export function releaseContextExact(release: Release): number {
  const values = release.listings
    .map((listing) => {
      if (listing.contextExact) return listing.contextExact;
      const suffixed = listing.context.match(/([\d.,]+)\s*([KM])(?:\b|$)/i);
      if (suffixed) {
        const value = Number(suffixed[1].replace(/,/g, ""));
        return Number.isFinite(value) ? value * (suffixed[2].toUpperCase() === "M" ? 1_000_000 : 1_000) : 0;
      }
      const plain = listing.context.match(/[\d,]+/);
      const parsed = plain ? Number(plain[0].replace(/,/g, "")) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    })
    .filter((value) => value > 0);
  return values.length > 0 ? Math.max(...values) : 0;
}

export function releaseContextLabel(release: Release): string {
  const exact = releaseContextExact(release);
  if (!exact) return "context not published";
  if (exact >= 1_000_000) return "1M context";
  return `${Math.round(exact / 1000)}K context`;
}

export function releaseCapabilities(release: Release): Set<string> {
  const caps = new Set<string>();
  for (const listing of release.listings) {
    for (const cap of listing.capabilities) {
      const key = cap.toLowerCase();
      caps.add(key === "tools" ? "tool calling" : key);
    }
    for (const mod of listing.modalities ?? []) caps.add(mod.toLowerCase());
  }
  return caps;
}

export function releaseMatchesTab(release: Release, tab: DirectoryTab): boolean {
  if (tab === "ctx1m") return releaseContextExact(release) >= 1_000_000;
  const caps = releaseCapabilities(release);
  if (tab === "image") return caps.has("image input") || caps.has("image");
  if (tab === "reasoning") return caps.has("reasoning");
  if (tab === "tools") return caps.has("tool calling");
  return true;
}

export interface DirectoryFilters {
  offer?: string;
  host?: string;
  sort?: DirectorySort;
  tab?: DirectoryTab;
  letter?: string;
  query?: string;
  releasedSince?: string;
}

export function matchingListings(
  release: Release,
  { offer, host }: { offer?: string; host?: string },
): Listing[] {
  return release.listings.filter(
    (listing) => (!offer || listing.type === offer) && (!host || listing.host === host),
  );
}

export function filterDirectory(items: Release[], options: DirectoryFilters): Release[] {
  const offer = options.offer && OFFER_TYPES.includes(options.offer as OfferType) ? options.offer : undefined;
  const host = options.host?.trim() || undefined;
  const tab = options.tab && DIRECTORY_TABS.includes(options.tab) ? options.tab : "all";
  const letter = options.letter?.trim().toUpperCase() || "";
  const query = options.query ?? "";
  const filtered = items.filter((release) => {
    if (options.releasedSince && (release.released?.date ?? "") < options.releasedSince) return false;
    if (letter && !release.baseModel.toUpperCase().startsWith(letter)) return false;
    if (!releaseMatchesTab(release, tab)) return false;
    if (!releaseMatchesQuery(release, query)) return false;
    return matchingListings(release, { offer, host }).length > 0;
  });
  if (options.sort === "newest" || options.sort === "oldest") {
    const direction = options.sort === "newest" ? -1 : 1;
    return [...filtered].sort((a, b) => {
      const byName = a.baseModel.localeCompare(b.baseModel, "en");
      if (!a.released || !b.released) return Number(!a.released) - Number(!b.released) || byName;
      return direction * a.released.date.localeCompare(b.released.date) || byName;
    });
  }
  if (options.sort === "cheapest") {
    const lowest = (release: Release) =>
      lowestInputPrice({ ...release, listings: matchingListings(release, { offer, host }) });
    return [...filtered].sort(
      (a, b) => lowest(a) - lowest(b) || a.baseModel.localeCompare(b.baseModel, "en"),
    );
  }
  if (options.sort === "providers") {
    return [...filtered].sort(
      (a, b) =>
        new Set(b.listings.map((l) => l.host)).size - new Set(a.listings.map((l) => l.host)).size ||
        a.baseModel.localeCompare(b.baseModel, "en"),
    );
  }
  return [...filtered].sort((a, b) => a.baseModel.localeCompare(b.baseModel, "en"));
}

export function sourceLabel(url: string): string {
  const { host, pathname } = new URL(url);
  return pathname === "/" ? host : `${host}${pathname}`;
}

export interface PriceSegment {
  label: "input" | "cache" | "output";
  value: string;
}

export function tokenPriceSegments(price: Price): PriceSegment[] {
  const segments: PriceSegment[] = [];
  if (price.input) segments.push({ label: "input", value: price.input });
  if (price.cachedInput) segments.push({ label: "cache", value: price.cachedInput });
  if (price.output) segments.push({ label: "output", value: price.output });
  return segments;
}
