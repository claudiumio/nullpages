import type { HostFile, HostFileListing, ReleaseDetails } from "./build-catalog";
import type { Catalog, Host, Listing, ModelRecord, Release } from "./types";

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

function checkVisibleEnglish(root: unknown, errors: string[], rootPath: string): void {
  walkStrings(
    root,
    (text, path) => {
      if (NON_LATIN_SCRIPT.test(text)) errors.push(`${rootPath}/${path}: visible text is not in English`);
    },
    "",
  );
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

function checkPrice(
  errors: string[],
  price: Record<string, unknown> | undefined,
  type: unknown,
  where: string,
): void {
  if (!price || typeof price !== "object") {
    errors.push(`${where}: price absent`);
    return;
  }
  if (!isNonEmptyString(price.unit)) {
    errors.push(`${where}: price without unit`);
  } else if (type === "pay-as-you-go" && !price.input && price.headline !== "not published") {
    errors.push(`${where}: pay-as-you-go listing must print an input price or "not published"`);
  } else if (type !== "pay-as-you-go" && !price.headline && !price.input) {
    errors.push(`${where}: listing price must have a headline or input price`);
  }
  const fields = [price.input, price.cachedInput, price.output, price.headline];
  if (fields.every((field) => field === undefined || field === null) && price.unit !== "not published") {
    errors.push(`${where}: absent price with a unit is not allowed`);
  }
  for (const key of ["input", "cachedInput", "output", "headline", "note", "promo", "promoDetail"]) {
    if (price[key] !== undefined && price[key] !== null && typeof price[key] !== "string") {
      errors.push(`${where}: price.${key} must be a string`);
    }
  }
}

function checkChatOnlyQuote(errors: string[], text: unknown, type: unknown, where: string): void {
  if (type !== "chat only") return;
  if (!isNonEmptyString(text)) {
    errors.push(`${where}: chat only listing must quote the host terms`);
    return;
  }
  if (!/not for|prohibit|chat plan is for/i.test(text)) {
    errors.push(`${where}: chat only quote does not state the chat-only restriction`);
  }
}

function checkHostDetails(errors: string[], host: HostFile["host"], where: string): void {
  if (!isNonEmptyString(host.id) || !SLUG.test(host.id)) errors.push(`${where}: host id must be kebab-case`);
  if (!isNonEmptyString(host.name)) errors.push(`${where}: host without name`);
  if (!isHttpsUrl(host.pricingUrl)) errors.push(`${where}: pricing URL must be https`);
  if (host.termsUrl !== undefined && host.termsUrl !== null && !isHttpsUrl(host.termsUrl)) {
    errors.push(`${where}: terms URL must be https`);
  }
  if (host.website && !isHttpsUrl(host.website)) errors.push(`${where}: website URL must be https`);
  if (host.modelsUrl && !isHttpsUrl(host.modelsUrl)) errors.push(`${where}: models URL must be https`);
  if (host.modelsPageUrl && !isHttpsUrl(host.modelsPageUrl)) {
    errors.push(`${where}: models page URL must be https`);
  }
  if (host.modelsEndpoint && !isHttpsUrl(host.modelsEndpoint)) {
    errors.push(`${where}: models endpoint URL must be https`);
  }
  if (host.br) {
    if (!isNonEmptyString(host.br.entity)) errors.push(`${where}: BR seal without legal entity`);
    if (!isNonEmptyString(host.br.cnpj) || !CNPJ.test(host.br.cnpj)) {
      errors.push(`${where}: BR seal without a CNPJ in 00.000.000/0000-00 form`);
    }
    if (!isNonEmptyString(host.br.place)) errors.push(`${where}: BR seal without registered seat`);
    if (!isHttpsUrl(host.br.termsUrl)) errors.push(`${where}: BR seal terms URL must be https`);
  }
}

function checkHostListing(
  errors: string[],
  listing: HostFileListing,
  host: HostFile["host"],
  where: string,
): void {
  if (listing.host && listing.host !== host.name) {
    errors.push(`${where}: listing host "${listing.host}" differs from its host file "${host.name}"`);
  }
  if (!isNonEmptyString(listing.baseModel)) errors.push(`${where}: missing base model`);
  else if (/abliterat|uncensor|heretic/i.test(listing.baseModel)) {
    errors.push(`${where}: baseModel must be the canonical base name, not the host's abliterated name`);
  }
  if (!OFFER_TYPES.has(listing.type)) errors.push(`${where}: invalid or missing offer type`);
  checkPrice(errors, listing.price as unknown as Record<string, unknown>, listing.type, where);
  checkSources(errors, listing.sources, where);
  if (!isNonEmptyString(listing.context)) errors.push(`${where}: missing context`);
  if (!isNonEmptyString(listing.maxOutput)) errors.push(`${where}: missing max output`);
  if (!Array.isArray(listing.capabilities) || listing.capabilities.length === 0) {
    errors.push(`${where}: missing capabilities`);
  }
  if (!isValidIsoDate(listing.readDate)) errors.push(`${where}: invalid read date "${listing.readDate}"`);
  if (
    listing.deprecated !== undefined &&
    listing.deprecated !== null &&
    typeof listing.deprecated !== "boolean"
  ) {
    errors.push(`${where}: deprecated must be a boolean`);
  }
  if (
    listing.replacement !== undefined &&
    listing.replacement !== null &&
    !isNonEmptyString(listing.replacement)
  ) {
    errors.push(`${where}: replacement must be a non-empty string`);
  }
  if (listing.caveat !== undefined && listing.caveat !== null && typeof listing.caveat !== "string") {
    errors.push(`${where}: caveat must be a string`);
  }

  const quoteText = typeof listing.quote?.text === "string" ? listing.quote.text : undefined;
  if (listing.type === "chat only") {
    checkChatOnlyQuote(errors, quoteText, listing.type, where);
    if (!isNonEmptyString(listing.caveat)) {
      errors.push(`${where}: chat only listing must carry the caveat`);
    }
  } else {
    if (listing.declaredAbliterated === false) {
      errors.push(`${where}: listing is not declared abliterated (move it to candidatesNotIncluded)`);
    }
    if (!listing.quote) {
      errors.push(`${where}: non-chat listing needs the host's literal abliteration quote`);
    } else {
      if (!isNonEmptyString(quoteText)) errors.push(`${where}: quote without literal text`);
      if (!isNonEmptyString(listing.quote.attribution)) errors.push(`${where}: quote without attribution`);
      const sourceUrl =
        typeof listing.quote.source === "string" ? listing.quote.source : listing.quote.source?.url;
      if (!isHttpsUrl(sourceUrl)) errors.push(`${where}: quote source URL must be https`);
    }
  }
}

export function validateHostFiles(files: unknown): string[] {
  const errors: string[] = [];
  if (!Array.isArray(files) || files.length === 0) return ["data/hosts: no host files"];

  const seenHostIds = new Set<string>();
  const seenHostNames = new Set<string>();
  for (const [index, rawFile] of files.entries()) {
    const file = rawFile as HostFile;
    const where = `data/hosts[${index}]`;
    if (!file || typeof file !== "object" || !file.host) {
      errors.push(`${where}: missing host object`);
      continue;
    }
    checkHostDetails(errors, file.host, where);
    if (seenHostIds.has(file.host.id)) errors.push(`${where}: duplicate host id "${file.host.id}"`);
    seenHostIds.add(file.host.id);
    if (seenHostNames.has(file.host.name)) errors.push(`${where}: duplicate host name "${file.host.name}"`);
    seenHostNames.add(file.host.name);

    if (!Array.isArray(file.listings)) {
      errors.push(`${where}: listings must be an array`);
      continue;
    }
    for (const [listingIndex, listing] of file.listings.entries()) {
      checkHostListing(errors, listing, file.host, `${where}/${file.host.id}/listings[${listingIndex}]`);
    }
    for (const [candidateIndex, candidate] of (file.candidatesNotIncluded ?? []).entries()) {
      const candidateWhere = `${where}/${file.host.id}/candidatesNotIncluded[${candidateIndex}]`;
      if (!isNonEmptyString(candidate.name)) errors.push(`${candidateWhere}: missing name`);
      if (!isHttpsUrl(candidate.url)) errors.push(`${candidateWhere}: URL must be https`);
      if (!isNonEmptyString(candidate.reason)) errors.push(`${candidateWhere}: missing reason`);
    }
  }
  checkVisibleEnglish(files, errors, "data/hosts");
  return errors;
}

export interface ModelRegistryFile {
  models: ModelRecord[];
}

export function validateModelRegistry(input: unknown, aliases: unknown): string[] {
  const errors: string[] = [];
  if (!input || typeof input !== "object" || !Array.isArray((input as ModelRegistryFile).models)) {
    return ["data/models.json: expected { models: [...] }"];
  }
  const seen = new Set<string>();
  for (const [index, rawModel] of (input as ModelRegistryFile).models.entries()) {
    const where = `data/models.json/models[${index}]`;
    if (!rawModel || typeof rawModel !== "object") {
      errors.push(`${where}: not an object`);
      continue;
    }
    if (!isNonEmptyString(rawModel.baseModel)) errors.push(`${where}: missing baseModel`);
    else if (seen.has(rawModel.baseModel))
      errors.push(`${where}: duplicate baseModel "${rawModel.baseModel}"`);
    else seen.add(rawModel.baseModel);
    if (rawModel.size !== null && !isNonEmptyString(rawModel.size)) errors.push(`${where}: missing size`);
    if (rawModel.context !== null && !isNonEmptyString(rawModel.context))
      errors.push(`${where}: missing context`);
    if (rawModel.license !== null && !isNonEmptyString(rawModel.license))
      errors.push(`${where}: missing license`);
    if (!isValidIsoDate(rawModel.readDate)) errors.push(`${where}: invalid read date "${rawModel.readDate}"`);
    if (!Array.isArray(rawModel.hfRepos)) {
      errors.push(`${where}: hfRepos must be an array`);
    } else {
      for (const [repoIndex, repo] of rawModel.hfRepos.entries()) {
        const repoWhere = `${where}/hfRepos[${repoIndex}]`;
        if (!isNonEmptyString(repo.repo)) errors.push(`${repoWhere}: missing repo`);
        if (!isHttpsUrl(repo.url)) errors.push(`${repoWhere}: URL must be https`);
        if (typeof repo.downloads !== "number" || !Number.isFinite(repo.downloads) || repo.downloads < 0) {
          errors.push(`${repoWhere}: downloads must be a non-negative number`);
        }
        if (typeof repo.likes !== "number" || !Number.isFinite(repo.likes) || repo.likes < 0) {
          errors.push(`${repoWhere}: likes must be a non-negative number`);
        }
        if (repo.note !== undefined && !isNonEmptyString(repo.note)) {
          errors.push(`${repoWhere}: note must be a non-empty string`);
        }
      }
    }
    checkSources(errors, rawModel.sources, where);
  }
  if (!aliases || typeof aliases !== "object" || Array.isArray(aliases)) {
    errors.push("data/model-aliases.json: expected an object");
  } else {
    for (const [alias, target] of Object.entries(aliases as Record<string, unknown>)) {
      if (!isNonEmptyString(alias) || !isNonEmptyString(target)) {
        errors.push(`data/model-aliases.json/${alias}: alias and target must be non-empty strings`);
      } else if (alias === target) {
        errors.push(`data/model-aliases.json/${alias}: alias points to itself`);
      } else if (!seen.has(target)) {
        errors.push(`data/model-aliases.json/${alias}: target "${target}" is missing from data/models.json`);
      }
    }
  }
  checkVisibleEnglish(input, errors, "data/models.json");
  checkVisibleEnglish(aliases, errors, "data/model-aliases.json");
  return errors;
}

export function validateReleaseDetails(input: unknown, releaseSlugs?: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return ["data/release-details.json: expected an object"];
  }
  for (const [slug, rawDetail] of Object.entries(input as ReleaseDetails)) {
    const where = `data/release-details.json/${slug}`;
    if (!SLUG.test(slug)) errors.push(`${where}: slug must be kebab-case`);
    if (releaseSlugs && !releaseSlugs.has(slug)) errors.push(`${where}: no release uses this slug`);
    if (!rawDetail || typeof rawDetail !== "object" || Array.isArray(rawDetail)) {
      errors.push(`${where}: detail must be an object`);
      continue;
    }
    if (rawDetail.tagline !== undefined && !isNonEmptyString(rawDetail.tagline)) {
      errors.push(`${where}: tagline must be a non-empty string`);
    }
    if (rawDetail.released) {
      const { date, source, readDate } = rawDetail.released;
      if (!isValidIsoDate(date)) errors.push(`${where}: invalid release date "${date}"`);
      if (!isValidIsoDate(readDate) || readDate > todayIso() || date > readDate) {
        errors.push(`${where}: invalid release read date "${readDate}"`);
      }
      checkSources(errors, [source], `${where}.released`);
    }
  }
  checkVisibleEnglish(input, errors, "data/release-details.json");
  return errors;
}

function checkCatalogPrice(errors: string[], listing: Listing, where: string): void {
  checkPrice(errors, listing.price as unknown as Record<string, unknown>, listing.type, where);
}

function checkCatalogListing(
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
  checkCatalogPrice(errors, listing, where);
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

  if (listing.deprecated !== undefined && typeof listing.deprecated !== "boolean") {
    errors.push(`${where}: deprecated must be a boolean`);
  }
  if (listing.replacement !== undefined && !isNonEmptyString(listing.replacement)) {
    errors.push(`${where}: replacement must be a non-empty string`);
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
    } else {
      checkChatOnlyQuote(errors, listing.quote.text, listing.type, where);
    }
    if (!isNonEmptyString(listing.caveat)) {
      errors.push(`${where}: chat only listing must carry the caveat`);
    }
  }
}

function checkCatalogHost(errors: string[], host: Host, knownHosts: Set<string>): void {
  const where = `hosts/${host.name ?? "?"}`;
  if (!isNonEmptyString(host.name)) {
    errors.push(`${where}: host without name`);
    return;
  }
  if (knownHosts.has(host.name)) errors.push(`${where}: duplicate host`);
  knownHosts.add(host.name);
  if (!isHttpsUrl(host.pricingUrl)) errors.push(`${where}: pricing URL must be https`);
  if (host.termsUrl !== undefined && !isHttpsUrl(host.termsUrl)) {
    errors.push(`${where}: terms URL must be https`);
  }
  if (host.website !== undefined && !isHttpsUrl(host.website)) {
    errors.push(`${where}: website URL must be https`);
  }
  if (host.modelsUrl !== undefined && !isHttpsUrl(host.modelsUrl)) {
    errors.push(`${where}: models URL must be https`);
  }
  if (host.modelsPageUrl !== undefined && !isHttpsUrl(host.modelsPageUrl)) {
    errors.push(`${where}: models page URL must be https`);
  }
  if (host.modelsEndpoint !== undefined && !isHttpsUrl(host.modelsEndpoint)) {
    errors.push(`${where}: models endpoint URL must be https`);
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
  checkVisibleEnglish(catalog, errors, "catalog");

  const knownHosts = new Set<string>();
  if (!Array.isArray(catalog.hosts) || catalog.hosts.length === 0) {
    errors.push("catalog: hosts registry is missing");
  } else {
    for (const host of catalog.hosts) checkCatalogHost(errors, host, knownHosts);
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
      if (!isNonEmptyString(release.summary)) errors.push(`${where}: missing summary`);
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
        checkCatalogListing(errors, listing, release, catalog.readDate, knownHosts, seenIds);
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
