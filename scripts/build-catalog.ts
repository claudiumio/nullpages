import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalog, type HostFile, type ReleaseDetails } from "../src/data/build-catalog";
import type { ModelRecord } from "../src/data/types";

const root = fileURLToPath(new URL("..", import.meta.url));
const hostsDir = join(root, "data/hosts");
const legacyPath = join(root, "data/legacy-slugs.json");
const modelsPath = join(root, "data/models.json");
const aliasesPath = join(root, "data/model-aliases.json");
const releaseDetailsPath = join(root, "data/release-details.json");
const outPath = join(root, "src/data/catalog.json");

export function readHostFiles(): HostFile[] {
  return readdirSync(hostsDir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(hostsDir, name), "utf8")) as HostFile);
}

export function readLegacySlugs(): Record<string, string> {
  return JSON.parse(readFileSync(legacyPath, "utf8")) as Record<string, string>;
}

export function readModelRegistry(): ModelRecord[] {
  const parsed = JSON.parse(readFileSync(modelsPath, "utf8")) as { models: ModelRecord[] };
  return parsed.models;
}

export function readModelAliases(): Record<string, string> {
  return JSON.parse(readFileSync(aliasesPath, "utf8")) as Record<string, string>;
}

export function readReleaseDetails(): ReleaseDetails {
  return JSON.parse(readFileSync(releaseDetailsPath, "utf8")) as ReleaseDetails;
}

export function generateCatalog(
  hostFiles: HostFile[],
  legacySlugs: Record<string, string>,
  models: ModelRecord[] = [],
  aliases: Record<string, string> = {},
  releaseDetails: ReleaseDetails = {},
): string {
  return `${JSON.stringify(buildCatalog(hostFiles, legacySlugs, models, aliases, releaseDetails), null, 2)}\n`;
}

const check = process.argv.includes("--check");
const output = generateCatalog(
  readHostFiles(),
  readLegacySlugs(),
  readModelRegistry(),
  readModelAliases(),
  readReleaseDetails(),
);
const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : "";

if (check) {
  if (current !== output) {
    console.error("src/data/catalog.json is stale: run `bun run build:catalog` and commit the result");
    process.exit(1);
  }
  console.log("src/data/catalog.json is up to date");
} else {
  writeFileSync(outPath, output);
  const catalog = JSON.parse(output);
  console.log(
    `wrote src/data/catalog.json: ${catalog.releases.length} releases, ${catalog.hosts.length} hosts, ${catalog.releases.reduce((total: number, release: { listings: unknown[] }) => total + release.listings.length, 0)} listings`,
  );
}
