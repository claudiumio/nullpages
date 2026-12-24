import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalog, type HostFile, type ReleaseDetails } from "../src/data/build-catalog";
import {
  validateCatalog,
  validateHostFiles,
  validateModelRegistry,
  validateReleaseDetails,
} from "../src/data/catalog-schema";
import type { ModelRecord } from "../src/data/types";

const root = fileURLToPath(new URL("..", import.meta.url));
const hostsDir = join(root, "data/hosts");
const legacyPath = join(root, "data/legacy-slugs.json");
const modelsPath = join(root, "data/models.json");
const aliasesPath = join(root, "data/model-aliases.json");
const releaseDetailsPath = join(root, "data/release-details.json");
const catalogPath = join(root, "src/data/catalog.json");

const hostFiles: HostFile[] = readdirSync(hostsDir)
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map((name) => JSON.parse(readFileSync(join(hostsDir, name), "utf8")) as HostFile);

const legacySlugs = JSON.parse(readFileSync(legacyPath, "utf8")) as Record<string, string>;
const registryFile = JSON.parse(readFileSync(modelsPath, "utf8"));
const models = (registryFile as { models: ModelRecord[] }).models;
const aliases = JSON.parse(readFileSync(aliasesPath, "utf8")) as Record<string, string>;
const releaseDetails = JSON.parse(readFileSync(releaseDetailsPath, "utf8")) as ReleaseDetails;

const errors = validateHostFiles(hostFiles);
errors.push(...validateModelRegistry(registryFile, aliases));
const built = buildCatalog(hostFiles, legacySlugs, models, aliases, releaseDetails);
errors.push(
  ...validateReleaseDetails(releaseDetails, new Set(built.releases.map((release) => release.slug))),
);
errors.push(...validateCatalog(built));

const onDisk = existsSync(catalogPath) ? readFileSync(catalogPath, "utf8") : "";
const generated = `${JSON.stringify(built, null, 2)}\n`;
if (onDisk !== generated) {
  errors.push("src/data/catalog.json is stale: run `bun run build:catalog` and commit the result");
}

if (errors.length > 0) {
  for (const error of errors) console.error(`- ${error}`);
  console.error(`catalog invalid: ${errors.length} error(s)`);
  process.exit(1);
}

const listings = built.releases.reduce((total, release) => total + release.listings.length, 0);
console.log(
  `catalog ok: ${built.releases.length} releases, ${built.hosts.length} hosts, ${listings} listings`,
);
