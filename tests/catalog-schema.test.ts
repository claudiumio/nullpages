import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCatalog, type HostFile, type ReleaseDetails } from "../src/data/build-catalog";
import catalogJson from "../src/data/catalog.json";
import {
  type ModelRegistryFile,
  validateCatalog,
  validateHostFiles,
  validateModelRegistry,
  validateReleaseDetails,
} from "../src/data/catalog-schema";

const root = join(__dirname, "..");
const hostFiles = readdirSync(join(root, "data/hosts"))
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map((name) => JSON.parse(readFileSync(join(root, "data/hosts", name), "utf8")) as HostFile);
const legacySlugs = JSON.parse(readFileSync(join(root, "data/legacy-slugs.json"), "utf8")) as Record<
  string,
  string
>;
const modelsRegistry = JSON.parse(readFileSync(join(root, "data/models.json"), "utf8")) as ModelRegistryFile;
const modelAliases = JSON.parse(readFileSync(join(root, "data/model-aliases.json"), "utf8")) as Record<
  string,
  string
>;
const releaseDetails = JSON.parse(
  readFileSync(join(root, "data/release-details.json"), "utf8"),
) as ReleaseDetails;

function cloneHostFiles() {
  return structuredClone(hostFiles);
}

function cloneCatalog() {
  return structuredClone(catalogJson) as typeof catalogJson;
}

describe("host file validation", () => {
  it("accepts the committed host files", () => {
    expect(validateHostFiles(hostFiles)).toEqual([]);
  });

  it("accepts the committed model registry and aliases", () => {
    expect(validateModelRegistry(modelsRegistry, modelAliases)).toEqual([]);
  });

  it("keeps the generated catalog in sync with the host files, registry and aliases", () => {
    expect(buildCatalog(hostFiles, legacySlugs, modelsRegistry.models, modelAliases, releaseDetails)).toEqual(
      catalogJson,
    );
  });

  it("rejects a listing without an offer type", () => {
    const broken = cloneHostFiles() as any;
    broken[0].listings[0].type = "";
    expect(validateHostFiles(broken).join("\n")).toContain("invalid or missing offer type");
  });

  it("rejects a listing without a source", () => {
    const broken = cloneHostFiles() as any;
    broken[0].listings[0].sources = [];
    expect(validateHostFiles(broken).join("\n")).toContain("without a source");
  });

  it("rejects a non-https source URL", () => {
    const broken = cloneHostFiles() as any;
    broken[0].listings[0].sources[0].url = "http://example.com/models";
    expect(validateHostFiles(broken).join("\n")).toContain("must be https");
  });

  it("rejects a price without a unit", () => {
    const broken = cloneHostFiles() as any;
    delete broken[0].listings[0].price.unit;
    expect(validateHostFiles(broken).join("\n")).toContain("price without unit");
  });

  it("rejects absent price with a unit", () => {
    const broken = cloneHostFiles() as any;
    broken[0].listings[0].price = { unit: "USD per 1M tokens" };
    expect(validateHostFiles(broken).join("\n")).toContain("absent price");
  });

  it("rejects a BR seal without a CNPJ", () => {
    const broken = cloneHostFiles() as any;
    const withBr = broken.find((file: HostFile) => file.host.br);
    delete withBr.host.br.cnpj;
    expect(validateHostFiles(broken).join("\n")).toContain("CNPJ");
  });

  it("rejects an invalid read date", () => {
    const broken = cloneHostFiles() as any;
    broken[0].listings[0].readDate = "2026-13-40";
    expect(validateHostFiles(broken).join("\n")).toContain("invalid read date");
  });

  it("rejects duplicate host ids and names", () => {
    const broken = cloneHostFiles() as any;
    const copy = structuredClone(broken[0]);
    copy.host.pricingUrl = "https://dup.example/pricing";
    copy.host.termsUrl = "https://dup.example/terms";
    for (const listing of copy.listings) {
      listing.host = copy.host.name;
      listing.sources = [{ label: "dup.example", url: "https://dup.example/models" }];
      listing.quote.source = "https://dup.example/models";
    }
    broken.push(copy);
    const errors = validateHostFiles(broken).join("\n");
    expect(errors).toContain("duplicate host id");
    expect(errors).toContain("duplicate host name");
  });

  it("rejects an abliterated name as the base model", () => {
    const broken = cloneHostFiles() as any;
    broken[0].listings[0].baseModel = "Kimi K3.1 Pro Abliterated";
    expect(validateHostFiles(broken).join("\n")).toContain("canonical base name");
  });

  it("rejects a listing declared not abliterated outside chat only", () => {
    const broken = cloneHostFiles() as any;
    const token = broken[0].listings.find((listing: any) => listing.type === "pay-as-you-go");
    token.declaredAbliterated = false;
    expect(validateHostFiles(broken).join("\n")).toContain("not declared abliterated");
  });

  it("rejects a chat only listing without the restriction quote", () => {
    const broken = cloneHostFiles() as any;
    const chat = broken.find((file: HostFile) =>
      file.listings.some((listing) => listing.type === "chat only"),
    );
    const entry = chat.listings.find((listing: any) => listing.type === "chat only");
    delete entry.quote;
    expect(validateHostFiles(broken).join("\n")).toContain("must quote the host terms");
    entry.quote = { text: "A friendly chat plan.", attribution: "Terms", source: entry.sources[0].url };
    expect(validateHostFiles(broken).join("\n")).toContain("does not state the chat-only restriction");
  });

  it("rejects a chat only listing without the caveat", () => {
    const broken = cloneHostFiles() as any;
    const chat = broken.find((file: HostFile) =>
      file.listings.some((listing) => listing.type === "chat only"),
    );
    const entry = chat.listings.find((listing: any) => listing.type === "chat only");
    delete entry.caveat;
    expect(validateHostFiles(broken).join("\n")).toContain("must carry the caveat");
  });

  it("rejects visible text outside English", () => {
    const broken = cloneHostFiles() as any;
    broken[0].listings[0].capabilities.push("模型 sem censura");
    expect(validateHostFiles(broken).join("\n")).toContain("not in English");
  });

  it("rejects a candidate without a source", () => {
    const broken = cloneHostFiles() as any;
    const withCandidate = broken.find((file: HostFile) => (file.candidatesNotIncluded ?? []).length > 0);
    withCandidate.candidatesNotIncluded[0].url = "ftp://example.com/model";
    expect(validateHostFiles(broken).join("\n")).toContain("URL must be https");
  });
});

describe("model registry validation", () => {
  function cloneRegistry() {
    return structuredClone(modelsRegistry);
  }

  it("rejects duplicate base models", () => {
    const broken = cloneRegistry() as any;
    broken.models.push(structuredClone(broken.models[0]));
    expect(validateModelRegistry(broken, modelAliases).join("\n")).toContain("duplicate baseModel");
  });

  it("rejects a missing size, license or invalid read date", () => {
    const broken = cloneRegistry() as any;
    delete broken.models[0].size;
    broken.models[0].license = "";
    broken.models[0].readDate = "2026-13-40";
    const errors = validateModelRegistry(broken, modelAliases).join("\n");
    expect(errors).toContain("missing size");
    expect(errors).toContain("missing license");
    expect(errors).toContain("invalid read date");
  });

  it("accepts null for unconfirmed size, context and license", () => {
    const registry = cloneRegistry() as any;
    Object.assign(registry.models[0], { size: null, context: null, license: null });
    expect(validateModelRegistry(registry, modelAliases)).toEqual([]);
  });

  it("rejects a registry entry without sources and a repo without https or counts", () => {
    const broken = cloneRegistry() as any;
    const withRepo = broken.models.find((model: any) => model.hfRepos.length > 0);
    withRepo.sources = [];
    withRepo.hfRepos[0].url = "http://example.com/model";
    withRepo.hfRepos[0].downloads = -1;
    withRepo.hfRepos[0].likes = "many";
    const errors = validateModelRegistry(broken, modelAliases).join("\n");
    expect(errors).toContain("without a source");
    expect(errors).toContain("URL must be https");
    expect(errors).toContain("downloads must be a non-negative number");
    expect(errors).toContain("likes must be a non-negative number");
  });

  it("rejects an alias pointing at itself or a missing base", () => {
    const brokenAliases = { ...modelAliases, "GLM 5.3": "GLM 5.3", "Ghost Base": "Missing Base" };
    const errors = validateModelRegistry(modelsRegistry, brokenAliases).join("\n");
    expect(errors).toContain("alias points to itself");
    expect(errors).toContain('target "Missing Base" is missing');
  });

  it("rejects visible text outside English in the registry", () => {
    const broken = cloneRegistry() as any;
    broken.models[0].sources[0].label = "模型 sem censura";
    expect(validateModelRegistry(broken, modelAliases).join("\n")).toContain("not in English");
  });
});

describe("release details validation", () => {
  it("accepts the committed release details", () => {
    expect(validateReleaseDetails(releaseDetails)).toEqual([]);
  });

  it("rejects invalid taglines, dates, sources and non-English visible text", () => {
    const broken = structuredClone(releaseDetails) as any;
    const [slug] = Object.keys(broken);
    broken[slug].tagline = "";
    broken[slug].released.date = "2026-02-30";
    broken[slug].released.source.url = "http://example.com/release";
    broken[slug].released.readDate = "2099-01-01";
    const errors = validateReleaseDetails(broken).join("\n");
    expect(errors).toContain("tagline must be a non-empty string");
    expect(errors).toContain("invalid release date");
    expect(errors).toContain("URL must be https");
    expect(errors).toContain("invalid release read date");
    broken[slug].tagline = "模型 sem censura";
    expect(validateReleaseDetails(broken).join("\n")).toContain("not in English");
  });

  it("rejects a release date after its own read date and a malformed slug", () => {
    const broken = structuredClone(releaseDetails) as any;
    const [slug] = Object.keys(broken);
    broken[slug].released.date = "2026-12-30";
    broken[slug].released.readDate = "2026-12-23";
    broken.Not_A_Slug = { tagline: "Visible tagline." };
    const errors = validateReleaseDetails(broken).join("\n");
    expect(errors).toContain("invalid release read date");
    expect(errors).toContain("slug must be kebab-case");
  });
});

describe("built catalog validation", () => {
  it("accepts the committed catalog", () => {
    expect(validateCatalog(catalogJson)).toEqual([]);
  });

  it("rejects duplicate listing ids", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings.push(structuredClone(broken.releases[0].listings[0]));
    expect(validateCatalog(broken).join("\n")).toContain("duplicate listing id");
  });

  it("rejects an unknown host", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].listings[0].host = "NoSuchHost";
    expect(validateCatalog(broken).join("\n")).toContain("unknown host");
  });

  it("rejects a legacy slug pointing nowhere", () => {
    const broken = cloneCatalog() as any;
    broken.legacySlugs["old-model"] = "missing-release";
    expect(validateCatalog(broken).join("\n")).toContain("does not exist");
  });

  it("rejects a release with no abliteration claim", () => {
    const broken = cloneCatalog() as any;
    for (const listing of broken.releases[0].listings) delete listing.abliteration;
    expect(validateCatalog(broken).join("\n")).toContain("abliteration claim");
  });

  it("rejects visible text outside English", () => {
    const broken = cloneCatalog() as any;
    broken.releases[0].summary = "模型 sem censura";
    expect(validateCatalog(broken).join("\n")).toContain("not in English");
  });
});
