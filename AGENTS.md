# Conventions — NullPages

Astro + React + Bun site that renders a versioned catalog of abliterated models and the
API hosts that serve them. `src/` is the app, `src/data/catalog.json` is the curated
catalog, `scripts/` validates it, `tests/` covers data and rendered routes.

## Commits and pull requests

- Conventional Commits, subject in Portuguese and body summary in English:
  `feat(catalogo): adicionar hosts pay-as-you-go` followed by an English paragraph on what
  changed and why.
- PR first: never push directly to `main` once the repository is seeded. Branch → PR →
  review. One pull request per piece of work, with a body that says what shipped, what
  proves it and what is deliberately out of scope.
- Before pushing, run from the repository root and report the checks:
  `bun run validate`, `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build`.
  `bun run check` runs all five.

## Commands

The toolchain runs on Bun. `astro` and `cf` run on Node; commands that load
`cloudflare.config.ts` (`build`, `preview`, `typecheck`, `deploy`) must not be invoked with
`--bun`. `bun run test` runs Vitest through Bun because the route tests import `.astro`
pages (`@astrojs/react/container-renderer` renderer via `addServerRenderer`).

## Data

- `src/data/catalog.json` is the curated input and the published catalog. Every fact
  carries its source URL and the day it was read (`readDate`, ISO date).
- Every listing has an offer type (`subscription`, `pay-as-you-go`, `free tier`,
  `chat only`), a literal price with its unit (or `not published`), context, max output,
  at least one `https://` source, and a valid read date. A host that sells two offer types
  gets two listings.
- Every release carries at least one `abliteration` quote from a host saying it serves an
  abliterated model. Generic "uncensored" claims without abliteration stay out.
- A release may carry `released`: the day the model's own maker first announced it, with the
  maker's page as source and a `readDate`. Leave it out when the maker prints no date; the
  site then says "release date not verified" and sorts the model last.
- Titles and slugs are `<base> · abliterated` / `<base>-abliterated`; the host's alias and
  API id appear beside its listing and in "Also known as", never in the title.
- `chat only` listings quote the host's own terms and carry the caveat; do not hide them.
- The Brazilian flag (`BrSeal.astro`, SVG from `flag-icons`, never emoji) requires the legal
  entity, CNPJ, registered seat and terms URL printed by the host itself. Never infer it
  from server location, and never flag a host whose country is not verified.
- Prices are literal as printed, in the printed currency; no conversions, estimates or
  derived totals. "not published" is a literal value.
- Apply the [catalog exclusions](README.md#catalog-exclusions) before adding a listing.
- Visible copy is English; quotes from hosts are kept verbatim.

## Code

- Pure data helpers live in `src/data/catalog.ts`; the validator in
  `src/data/catalog-schema.ts`; `scripts/validate-catalog.ts` is the CI gate. New
  invariants need a test in `tests/`.
- Pages and components consume the catalog; the essential data (directory, model pages,
  prices, tags, seals, quotes, source links, search and theme controls) must render
  without JavaScript. Query state lives in the URL. Split view (`compare`) is retired.
- Design tokens live in `src/styles/global.css` (`.dir-scope[data-dir="d1"|"d2"]`);
  CRT-09 (dark green phosphor) is the base, VT-52 (amber CRT) is `?d=d2`.
  Scanlines and glow sit below the content, and scanlines show only in the side margins, never behind the type.
  Glitch bursts are ≤300 ms: on theme switch, and on one random heading at a time (brand, page and section titles,
  model and host names) every 2 to 5 s. Body text, numbers and the background never move while idle.
  `prefers-reduced-motion` turns the idle bursts off; theme switch still changes state. Hovering a model row or the
  brand splits its name into magenta and cyan; the maintainer wants this, keep it. Text contrast stays
  AA or better (covered by `tests/contrast.test.ts`). Page composition takes cues from
  ModelPages (slug bar, masthead + summary notepad, host bento grid), not
  its light color palette or fonts. Prose is IBM Plex Sans (`--font-prose`); data, labels
  and controls stay in IBM Plex Mono, 12px or larger. Icons come from Phosphor Bold only
  (`@phosphor-icons/core`), inline as SVG, `aria-hidden`, beside a text label or inside a named control. Host names use Departure Mono in the tile header,
  and indicators (cheapest input, Brazilian company, promo) are badges, cheapest input the filled one.
- No marketing copy, login or institutional footer. Cloudflare Web Analytics stays on: the maintainer
  uses it to count visits. The `aeglelabs.dev` zone injects the script and the per-response CSP nonce
  from `src/middleware.ts` lets it load. The app itself sets no cookies.

## Deploy

`cloudflare.config.ts` defines the single Worker (`nullpages`) for the Astro adapter build;
`wrangler.jsonc` points `wrangler deploy` at the built bundle and assets.
`bun run deploy` is `bun run build && wrangler deploy`; validate with `bun run deploy:dry`.
Do not attach production DNS from a PR: the maintainer owns the `aeglelabs.dev` zone. No
secrets are needed in the app.
