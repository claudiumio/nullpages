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

export interface HfRepo {
  repo: string;
  url: string;
  downloads: number;
  likes: number;
  note?: string;
}

export interface ModelRecord {
  baseModel: string;
  /** `null` when no primary source confirms the value; renders "metadata not published". */
  size: string | null;
  context: string | null;
  license: string | null;
  hfRepos: HfRepo[];
  sources: SourceLink[];
  readDate: string;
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
  deprecated?: boolean;
  replacement?: string;
  sources: SourceLink[];
  readDate: string;
}

export interface ReleasedInfo {
  date: string;
  source: SourceLink;
  readDate: string;
}

export interface Release {
  slug: string;
  baseModel: string;
  summary: string;
  tagline: string;
  released?: ReleasedInfo;
  model?: ModelRecord;
  listings: Listing[];
}

export interface Host {
  id: string;
  name: string;
  operator?: string;
  country?: string;
  website?: string;
  pricingUrl: string;
  termsUrl?: string;
  modelsUrl?: string;
  modelsPageUrl?: string;
  modelsEndpoint?: string;
  br?: BrInfo;
}

export interface Catalog {
  readDate: string;
  hosts: Host[];
  directorySources: SourceLink[];
  legacySlugs: Record<string, string>;
  releases: Release[];
}
