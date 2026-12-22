import catalog from "../src/data/catalog.json";
import { validateCatalog } from "../src/data/catalog-schema";

const errors = validateCatalog(catalog);

if (errors.length > 0) {
  for (const error of errors) console.error(`- ${error}`);
  console.error(`catalog invalid: ${errors.length} error(s)`);
  process.exit(1);
}

const listings = catalog.releases.reduce((total, release) => total + release.listings.length, 0);
console.log(
  `catalog ok: ${catalog.releases.length} releases, ${catalog.hosts.length} hosts, ${listings} listings`,
);
