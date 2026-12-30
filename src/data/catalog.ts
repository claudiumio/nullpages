import raw from "./catalog.json";
import { priceNumber, listingsCheapestFirst as sortCheapestFirst } from "./order";
import { type Catalog, type Host, type Listing, OFFER_TYPES, type Price, type Release } from "./types";

export type {
  BrInfo,
  Catalog,
  Direction,
  Evidence,
  HfRepo,
  Host,
  Listing,
  ModelRecord,
  OfferType,
  Price,
  Release,
  ReleasedInfo,
  SourceLink,
} from "./types";
export { OFFER_TYPES };

export const catalog: Catalog = raw as Catalog;

export const READ_DATE: string = catalog.readDate;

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

export function activeListings(releaseOrListings: Release | Listing[]): Listing[] {
  const listings = Array.isArray(releaseOrListings) ? releaseOrListings : releaseOrListings.listings;
  return listings.filter((listing) => !listing.deprecated);
}

export function directoryHosts(): Host[] {
  const listed = new Set(
    releases.flatMap((release) => activeListings(release).map((listing) => listing.host)),
  );
  return catalog.hosts
    .filter((host) => listed.has(host.name))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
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

export interface AliasEntry {
  label: string;
  hosts: string[];
  apiIds: string[];
}

export function releaseAliasEntries(release: Release): AliasEntry[] {
  const entries = new Map<string, AliasEntry>();
  for (const listing of activeListings(release)) {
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
  return releaseAliasEntries(release).map((entry) => entry.label);
}

export function listingsCheapestFirst(releaseOrListings: Release | Listing[]): Listing[] {
  const listings = Array.isArray(releaseOrListings) ? releaseOrListings : releaseOrListings.listings;
  return sortCheapestFirst(listings);
}

export function hostPage(listing: Listing, baseModel: string): string {
  const slug = baseModel
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const urls = listing.sources.map((source) => source.url);
  const ownPages = urls.filter((url) => !/huggingface|\/terms$|^https?:\/\/api\./i.test(url));
  const modelPage =
    ownPages.find((url) => url.includes(`${slug}-abliterated`)) ?? ownPages.find((url) => url.includes(slug));
  if (modelPage) return modelPage;
  const host = getHost(listing.host);
  if (host) return host.pricingUrl;
  return ownPages.find((url) => url.endsWith("/pricing")) ?? ownPages[0] ?? urls[0];
}

export function listingsBrazilianFirst(release: Release): Listing[] {
  return listingsCheapestFirst(release).sort((a, b) => Number(!a.br) - Number(!b.br));
}

// Shortest label that tells each listing apart: host, then offer type, plan and the host's model id.
export function jumpLabels(listings: Listing[]): string[] {
  const levels = listings.map((listing) => {
    const parts = [listing.host, listing.type, listing.plan, listing.apiId ?? listing.alias];
    return parts.map((_, end) =>
      parts
        .slice(0, end + 1)
        .filter(Boolean)
        .join(" · "),
    );
  });
  return levels.map(
    (own) =>
      own.find((label, level) => levels.filter((other) => other[level] === label).length === 1) ??
      own[own.length - 1],
  );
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

// A dotted version stays one phrase ("4.1" → "4 1"); everything else splits into loose words.
function queryTokens(query: string): string[] {
  return query
    .split(/[^\p{L}\p{M}\p{N}.]+/u)
    .flatMap((term) => (/\d\.\d/.test(term) ? [normalizeSearch(term)] : normalizeSearch(term).split(" ")))
    .filter(Boolean);
}

function matchesTokens(haystack: string, query: string): boolean {
  const tokens = queryTokens(query);
  // A query with no Latin letter or digit ("模型", "???") finds nothing; only a blank one is no filter.
  if (tokens.length === 0) return query.trim() === "";
  // A size suffix may follow the number ("1.5" finds 1.5B), but not "V4 1M" for "4.1".
  return tokens.every((token) =>
    token.includes(" ")
      ? new RegExp(`(?<!\\d)${token}(?![ac-z0-9])`).test(haystack)
      : haystack.includes(token),
  );
}

function listingHaystack(listing: Listing): string {
  return normalizeSearch(
    [listing.alias ?? "", listing.host, listing.plan ?? "", listing.apiId ?? "", listing.type].join(" "),
  );
}

export function listingMatchesQuery(listing: Listing, query: string): boolean {
  return matchesTokens(listingHaystack(listing), query);
}

export function releaseMatchesQuery(release: Release, query: string): boolean {
  const listings = activeListings(release);
  const haystack = normalizeSearch(
    [
      release.baseModel,
      releaseTitle(release),
      release.summary,
      release.tagline,
      releaseContextLabel(release),
      ...releaseCapabilities(release),
      releaseMatchesTab(release, "tools") ? "tool calling tools" : "",
      releaseMatchesTab(release, "image") ? "image input images vision" : "",
      ...listings.map(listingHaystack),
    ].join(" "),
  );
  return matchesTokens(haystack, query);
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
  const priced = activeListings(release)
    .map((listing) => priceNumber(listing.price.input))
    .filter((value) => Number.isFinite(value));
  return priced.length > 0 ? Math.min(...priced) : Number.POSITIVE_INFINITY;
}

export type DirectoryTab = "all" | "ctx1m" | "image" | "reasoning" | "tools";

export const DIRECTORY_TABS: DirectoryTab[] = ["all", "ctx1m", "image", "reasoning", "tools"];

export function releaseHostCount(release: Release): number {
  return new Set(activeListings(release).map((listing) => listing.host)).size;
}

export function releaseContextExact(release: Release): number {
  const values = activeListings(release)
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
  if (exact >= 1_000_000) return `${Math.floor(exact / 100_000) / 10}M context`;
  return `${Math.round(exact / 1000)}K context`;
}

function capabilityKey(value: string): string {
  const key = value.toLowerCase();
  if (key === "tools" || key === "tool calls") return "tool calling";
  if (["image", "images", "image input", "vision"].includes(key)) return "image input";
  return key;
}

export function releaseCapabilities(release: Release): Set<string> {
  const caps = new Set<string>();
  for (const listing of activeListings(release)) {
    for (const cap of listing.capabilities) caps.add(capabilityKey(cap));
    for (const mod of listing.modalities ?? []) caps.add(capabilityKey(mod));
  }
  return caps;
}

export function releaseMatchesTab(release: Release, tab: DirectoryTab): boolean {
  if (tab === "ctx1m") return releaseContextExact(release) >= 1_000_000;
  const caps = releaseCapabilities(release);
  if (tab === "image") return caps.has("image input");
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
  return activeListings(release).filter(
    (listing) => (!offer || listing.type === offer) && (!host || listing.host === host),
  );
}

export function filterDirectory(items: Release[], options: DirectoryFilters): Release[] {
  const offer =
    options.offer && OFFER_TYPES.includes(options.offer as (typeof OFFER_TYPES)[number])
      ? options.offer
      : undefined;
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
    const hosts = (release: Release) =>
      new Set(matchingListings(release, { offer, host }).map((listing) => listing.host)).size;
    return [...filtered].sort((a, b) => hosts(b) - hosts(a) || a.baseModel.localeCompare(b.baseModel, "en"));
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

export function tokenPriceSegments(price: Partial<Price>): PriceSegment[] {
  const segments: PriceSegment[] = [];
  if (price.input) segments.push({ label: "input", value: price.input });
  if (price.cachedInput) segments.push({ label: "cache", value: price.cachedInput });
  if (price.output) segments.push({ label: "output", value: price.output });
  return segments;
}

export { priceNumber };
