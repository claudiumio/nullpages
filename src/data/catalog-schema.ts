import type { Catalog, Listing, Release } from "./catalog";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CNPJ = /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NON_LATIN_SCRIPT =
  /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff\u0590-\u05ff\u0600-\u06ff]/;

const OFFER_TYPES = new Set(["subscription", "pay-as-you-go", "free tier", "chat only"]);

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function slugifyBase(baseModel: string): string {
  return baseModel
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith("https://") || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function walkStrings(value: unknown, visit: (text: string, path: string) => void, path = "catalog"): void {
  if (typeof value === "string") {
    visit(value, path);
    return;
  }
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) walkStrings(item, visit, `${path}[${index}]`);
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      walkStrings(item, visit, `${path}.${key}`);
    }
  }
}

function checkSources(errors: string[], sources: unknown, where: string): void {
  if (!Array.isArray(sources) || sources.length === 0) {
    errors.push(`${where}: listing without a source`);
    return;
  }
  sources.forEach((source, index) => {
    if (!source || typeof source !== "object") {
      errors.push(`${where}: source[${index}] is not an object`);
      return;
    }
    const entry = source as { label?: unknown; url?: unknown };
    if (!isNonEmptyString(entry.label)) errors.push(`${where}: source[${index}] without label`);
    if (!isHttpsUrl(entry.url)) errors.push(`${where}: source[${index}] URL must be https`);
  });
}

function checkEvidence(errors: string[], evidence: unknown, where: string): void {
  if (!evidence || typeof evidence !== "object") {
    errors.push(`${where}: evidence must be an object`);
    return;
  }
  const entry = evidence as {
    text?: unknown;
    attribution?: unknown;
    source?: { label?: unknown; url?: unknown };
  };
  if (!isNonEmptyString(entry.text)) errors.push(`${where}: evidence without literal text`);
  if (!isNonEmptyString(entry.attribution)) errors.push(`${where}: evidence without attribution`);
  if (!isHttpsUrl(entry.source?.url)) errors.push(`${where}: evidence source URL must be https`);
  if (!isNonEmptyString(entry.source?.label)) errors.push(`${where}: evidence source without label`);
}

function checkPrice(errors: string[], listing: Listing, where: string): void {
  const price = listing.price;
  if (!price || typeof price !== "object") {
    errors.push(`${where}: price absent`);
    return;
  }
  if (!isNonEmptyString(price.unit)) {
    errors.push(`${where}: price without unit`);
  } else if (listing.type === "pay-as-you-go" && !price.input && price.headline !== "not published") {
    errors.push(`${where}: pay-as-you-go listing must print an input price or "not published"`);
  } else if (listing.type !== "pay-as-you-go" && !price.headline && !price.input) {
    errors.push(`${where}: listing price must have a headline or input price`);
  }
  const fields = [price.input, price.cachedInput, price.output, price.headline];
  if (fields.every((field) => field === undefined) && price.unit !== "not published") {
    errors.push(`${where}: absent price with a unit is not allowed`);
  }
}

function checkListing(
  errors: string[],
  listing: Listing,
  release: Release,
  catalogReadDate: string,
  knownHosts: Set<string>,
  seenIds: Set<string>,
): void {
  const where = `${release.slug}/${listing.id ?? "?"}`;
  if (!isNonEmptyString(listing.id)) errors.push(`${where}: listing without id`);
  else if (seenIds.has(listing.id)) errors.push(`${where}: duplicate listing id`);
  else seenIds.add(listing.id);

  if (!isNonEmptyString(listing.host)) errors.push(`${where}: listing without host`);
  else if (!knownHosts.has(listing.host)) errors.push(`${where}: unknown host "${listing.host}"`);

  if (!OFFER_TYPES.has(listing.type)) errors.push(`${where}: invalid or missing offer type`);
  if (!isNonEmptyString(listing.context)) errors.push(`${where}: missing context`);
  if (!isNonEmptyString(listing.maxOutput)) errors.push(`${where}: missing max output`);
  if (!Array.isArray(listing.capabilities) || listing.capabilities.length === 0) {
    errors.push(`${where}: missing capabilities`);
  }
  checkPrice(errors, listing, where);
  checkSources(errors, listing.sources, where);

  if (!isValidIsoDate(listing.readDate)) {
    errors.push(`${where}: invalid read date "${listing.readDate}"`);
  } else {
    if (listing.readDate > todayIso()) {
      errors.push(`${where}: read date "${listing.readDate}" is in the future`);
    }
    if (isValidIsoDate(catalogReadDate) && listing.readDate > catalogReadDate) {
      errors.push(
        `${where}: read date "${listing.readDate}" is after catalog read date "${catalogReadDate}"`,
      );
    }
  }

  if (listing.br) {
    if (!isNonEmptyString(listing.br.entity)) errors.push(`${where}: BR seal without legal entity`);
    if (!isNonEmptyString(listing.br.cnpj) || !CNPJ.test(listing.br.cnpj)) {
      errors.push(`${where}: BR seal without a CNPJ in 00.000.000/0000-00 form`);
    }
    if (!isNonEmptyString(listing.br.place)) errors.push(`${where}: BR seal without registered seat`);
    else if (/\bBrasil\b/i.test(listing.br.place)) {
      errors.push(`${where}: BR registered seat must be written in English (Brazil)`);
    }
    if (!isHttpsUrl(listing.br.termsUrl)) errors.push(`${where}: BR seal terms URL must be https`);
  }

  if (listing.abliteration) checkEvidence(errors, listing.abliteration, `${where}.abliteration`);
  if (listing.quote) checkEvidence(errors, listing.quote, `${where}.quote`);
  if (listing.type === "chat only") {
    if (!listing.quote) {
      errors.push(`${where}: chat only listing must quote the host terms`);
    } else if (!/not for|prohibit|chat plan is for/i.test(listing.quote.text)) {
      errors.push(`${where}: chat only quote does not state the chat-only restriction`);
    }
    if (!isNonEmptyString(listing.caveat)) {
      errors.push(`${where}: chat only listing must carry the caveat`);
    }
  }
}

export function validateCatalog(input: unknown): string[] {
  const errors: string[] = [];
  if (!input || typeof input !== "object") return ["catalog: not an object"];
  const catalog = input as Catalog;

  if (!isValidIsoDate(catalog.readDate)) {
    errors.push(`catalog: invalid read date "${catalog.readDate}"`);
  } else if (catalog.readDate > todayIso()) {
    errors.push(`catalog: read date "${catalog.readDate}" is in the future`);
  }

  walkStrings(catalog, (text, path) => {
    if (NON_LATIN_SCRIPT.test(text)) errors.push(`${path}: visible text is not in English`);
  });

  const knownHosts = new Set<string>();
  if (!Array.isArray(catalog.hosts) || catalog.hosts.length === 0) {
    errors.push("catalog: hosts registry is missing");
  } else {
    for (const host of catalog.hosts) {
      const where = `hosts/${host.name ?? "?"}`;
      if (!isNonEmptyString(host.name)) {
        errors.push(`${where}: host without name`);
        continue;
      }
      if (knownHosts.has(host.name)) errors.push(`${where}: duplicate host`);
      knownHosts.add(host.name);
      if (!isHttpsUrl(host.pricingUrl)) errors.push(`${where}: pricing URL must be https`);
      if (!isHttpsUrl(host.termsUrl)) errors.push(`${where}: terms URL must be https`);
      if (host.modelsUrl !== undefined && !isHttpsUrl(host.modelsUrl)) {
        errors.push(`${where}: models URL must be https`);
      }
      if (host.modelsPageUrl !== undefined && !isHttpsUrl(host.modelsPageUrl)) {
        errors.push(`${where}: models page URL must be https`);
      }
    }
  }

  checkSources(errors, catalog.directorySources, "directorySources");

  const seenSlugs = new Set<string>();
  const seenIds = new Set<string>();
  if (!Array.isArray(catalog.releases) || catalog.releases.length === 0) {
    errors.push("catalog: no releases");
  } else {
    for (const release of catalog.releases) {
      const where = `release/${release.slug ?? "?"}`;
      if (!isNonEmptyString(release.slug) || !SLUG.test(release.slug)) {
        errors.push(`${where}: slug must be kebab-case`);
      } else {
        if (seenSlugs.has(release.slug)) errors.push(`${where}: duplicate release slug`);
        seenSlugs.add(release.slug);
        if (!release.slug.endsWith("-abliterated")) {
          errors.push(`${where}: slug must end in -abliterated`);
        }
        if (
          isNonEmptyString(release.baseModel) &&
          release.slug !== `${slugifyBase(release.baseModel)}-abliterated`
        ) {
          errors.push(`${where}: slug must match base model (${slugifyBase(release.baseModel)}-abliterated)`);
        }
      }
      if (!isNonEmptyString(release.baseModel)) errors.push(`${where}: missing base model`);
      if (!isNonEmptyString(release.tagline)) errors.push(`${where}: missing tagline`);
      if (release.released) {
        const { date, source, readDate } = release.released;
        if (!isValidIsoDate(date)) errors.push(`${where}: invalid release date "${date}"`);
        if (!isValidIsoDate(readDate) || readDate > todayIso() || date > readDate) {
          errors.push(`${where}: invalid release read date "${readDate}"`);
        }
        checkSources(errors, [source], `${where}.released`);
      }
      if (!Array.isArray(release.listings) || release.listings.length === 0) {
        errors.push(`${where}: release without listings`);
        continue;
      }
      for (const listing of release.listings) {
        checkListing(errors, listing, release, catalog.readDate, knownHosts, seenIds);
      }
      if (!release.listings.some((listing) => listing.abliteration)) {
        errors.push(`${where}: no listing carries the host's abliteration claim`);
      }
    }
  }

  for (const [legacy, target] of Object.entries(catalog.legacySlugs ?? {})) {
    if (!seenSlugs.has(target)) errors.push(`legacySlugs/${legacy}: target "${target}" does not exist`);
    if (seenSlugs.has(legacy)) errors.push(`legacySlugs/${legacy}: collides with release slug`);
  }

  return errors;
}
