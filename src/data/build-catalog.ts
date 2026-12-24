import { listingsCheapestFirst } from "./order";
import type {
  BrInfo,
  Catalog,
  Evidence,
  Host,
  Listing,
  ModelRecord,
  OfferType,
  Price,
  Release,
  ReleasedInfo,
  SourceLink,
} from "./types";

export interface ReleaseDetail {
  tagline?: string;
  released?: ReleasedInfo;
}

export type ReleaseDetails = Record<string, ReleaseDetail>;

export interface HostFileQuote {
  text: string;
  attribution: string;
  source: string | SourceLink;
}

export interface HostFilePrice {
  input?: string | null;
  cachedInput?: string | null;
  output?: string | null;
  headline?: string | null;
  unit?: string;
  note?: string | null;
  promo?: string | null;
  promoDetail?: string | null;
}

export interface HostFileListing {
  host?: string | null;
  alias?: string | null;
  apiId?: string | null;
  baseModel: string;
  type: OfferType | string;
  plan?: string | null;
  price: HostFilePrice;
  context: string;
  maxOutput: string;
  capabilities: string[];
  modalities?: string[] | null;
  billing?: string | null;
  caveat?: string | null;
  deprecated?: boolean | null;
  replacement?: string | null;
  declaredAbliterated?: boolean | null;
  quote?: HostFileQuote | null;
  sources: SourceLink[];
  readDate: string;
}

export interface HostFileHost {
  id: string;
  name: string;
  operator?: string | null;
  country?: string | null;
  website?: string | null;
  pricingUrl: string;
  termsUrl?: string | null;
  modelsUrl?: string | null;
  modelsPageUrl?: string | null;
  modelsEndpoint?: string | null;
  br?: BrInfo | null;
}

export interface CandidateNotIncluded {
  name: string;
  url: string;
  reason: string;
}

export interface HostFile {
  host: HostFileHost;
  listings: HostFileListing[];
  candidatesNotIncluded?: CandidateNotIncluded[];
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function releaseSlugFor(baseModel: string): string {
  const base = slugify(baseModel).replace(/-abliterated$/, "");
  return `${base}-abliterated`;
}

function labelForUrl(url: string, sources: SourceLink[]): string {
  const match = sources.find((source) => source.url === url);
  if (match) return match.label;
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function normalizeEvidence(quote: HostFileQuote, sources: SourceLink[]): Evidence {
  const source =
    typeof quote.source === "string"
      ? { label: labelForUrl(quote.source, sources), url: quote.source }
      : quote.source;
  return { text: quote.text, attribution: quote.attribution, source };
}

function cleanPrice(price: HostFilePrice): Price {
  const clean: Price = { unit: price.unit ?? "" };
  const keys = ["input", "cachedInput", "output", "headline", "note", "promo", "promoDetail"] as const;
  for (const key of keys) {
    const value = price[key];
    if (typeof value === "string" && value.length > 0) clean[key] = value;
  }
  return clean;
}

function listingId(hostId: string, input: HostFileListing): string {
  const source = input.apiId ?? input.alias ?? input.baseModel;
  const prefixed = source.toLowerCase().startsWith(hostId.toLowerCase()) ? source : `${hostId}-${source}`;
  const suffix = [input.plan ?? "", input.type === "pay-as-you-go" ? "" : input.type]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("-");
  return slugify(suffix ? `${prefixed}-${suffix}` : prefixed);
}

function buildListing(host: Host, input: HostFileListing): Listing {
  const title = `${input.baseModel} · abliterated`;
  const alias =
    input.alias && input.alias !== input.baseModel && input.alias !== title ? input.alias : undefined;
  const listing: Listing = {
    id: listingId(host.id, input),
    host: host.name,
    type: input.type as OfferType,
    price: cleanPrice(input.price),
    context: input.context,
    maxOutput: input.maxOutput,
    capabilities: [...input.capabilities],
    sources: input.sources.map((source) => ({ label: source.label, url: source.url })),
    readDate: input.readDate,
  };
  if (alias) listing.alias = alias;
  if (input.apiId) listing.apiId = input.apiId;
  if (input.plan) listing.plan = input.plan;
  if (host.br) listing.br = host.br;
  if (input.modalities && input.modalities.length > 0) listing.modalities = [...input.modalities];
  if (input.billing) listing.billing = input.billing;
  if (input.caveat) listing.caveat = input.caveat;
  if (input.deprecated) listing.deprecated = true;
  if (input.replacement) listing.replacement = input.replacement;
  if (input.quote) {
    if (input.type === "chat only") listing.quote = normalizeEvidence(input.quote, listing.sources);
    else listing.abliteration = normalizeEvidence(input.quote, listing.sources);
  }
  return listing;
}

function buildHost(input: HostFileHost): Host {
  const host: Host = {
    id: input.id,
    name: input.name,
    pricingUrl: input.pricingUrl,
  };
  if (input.termsUrl) host.termsUrl = input.termsUrl;
  if (input.operator) host.operator = input.operator;
  if (input.country) host.country = input.country;
  if (input.website) host.website = input.website;
  if (input.modelsUrl) host.modelsUrl = input.modelsUrl;
  if (input.modelsPageUrl) host.modelsPageUrl = input.modelsPageUrl;
  if (input.modelsEndpoint) host.modelsEndpoint = input.modelsEndpoint;
  if (input.br) host.br = input.br;
  return host;
}

export function summarizeRelease(listings: Listing[]): string {
  const active = listings.filter((listing) => !listing.deprecated);
  const hostCount = new Set(active.map((listing) => listing.host)).size;
  const hosts = `${hostCount} ${hostCount === 1 ? "host" : "hosts"}`;
  const offers = `${active.length} ${active.length === 1 ? "listing" : "listings"}`;
  return `${hosts} · ${offers}`;
}

export function buildCatalog(
  hostFiles: HostFile[],
  legacySlugs: Record<string, string> = {},
  models: ModelRecord[] = [],
  aliases: Record<string, string> = {},
  releaseDetails: ReleaseDetails = {},
): Catalog {
  const hosts: Host[] = [];
  const grouped = new Map<string, Listing[]>();
  const sourceSeen = new Set<string>();
  const directorySources: SourceLink[] = [];
  const modelByBase = new Map(models.map((model) => [model.baseModel, model]));
  let readDate = "";

  for (const model of models) {
    if (model.readDate > readDate) readDate = model.readDate;
  }
  for (const detail of Object.values(releaseDetails)) {
    if (detail.released && detail.released.readDate > readDate) readDate = detail.released.readDate;
  }

  for (const file of hostFiles) {
    const host = buildHost(file.host);
    hosts.push(host);
    for (const input of file.listings) {
      const listing = buildListing(host, input);
      const rawBase = input.baseModel.trim();
      const baseModel = aliases[rawBase] ?? rawBase;
      const bucket = grouped.get(baseModel) ?? [];
      bucket.push(listing);
      grouped.set(baseModel, bucket);
      for (const source of listing.sources) {
        if (sourceSeen.has(source.url)) continue;
        sourceSeen.add(source.url);
        directorySources.push({ label: source.label, url: source.url });
      }
      if (listing.readDate > readDate) readDate = listing.readDate;
    }
  }

  const releases: Release[] = [...grouped]
    .map(([baseModel, listings]) => {
      const ordered = listingsCheapestFirst(listings);
      const slug = releaseSlugFor(baseModel);
      const summary = summarizeRelease(ordered);
      const detail = releaseDetails[slug];
      const release: Release = {
        slug,
        baseModel,
        summary,
        tagline: detail?.tagline?.trim() || summary,
        listings: ordered,
      };
      if (detail?.released) release.released = detail.released;
      const model = modelByBase.get(baseModel);
      if (model) release.model = model;
      return release;
    })
    .sort((a, b) => a.baseModel.localeCompare(b.baseModel, "en"));

  return {
    readDate,
    hosts,
    directorySources,
    legacySlugs: { ...legacySlugs },
    releases,
  };
}
