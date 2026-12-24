# NullPages

The directory of **abliterated** LLMs — weights with the refusal direction removed — and
the API hosts that serve them. One page per base model (`<base> · abliterated`), with one
listing per host and offer type: price, context, max output, the host's own name and API
id, and the dated source each number was read from.

NullPages lists and organizes only. It does not host weights, downloads, benchmarks or
accounts. Visits are counted with Cloudflare Web Analytics, which uses no cookies. Built
with Astro + React + Bun and deployed as one Cloudflare Worker.

Live site: <https://nullpages.aeglelabs.dev>

## Routes

| Route | What it is |
| --- | --- |
| `/` | the directory: every release, newest first, with sort, release-window and filter controls, plus a GET search over base model, host name, alias, API id, context and capability (`/?q=`) |
| `/models/<slug>` | one release: title `<base> · abliterated`, release date, a bento grid with one tile per listing (Brazilian company first and largest, then cheapest input), registry metadata and provenance, deprecated-listings toggle |
| `/models/<old-slug>` | 301 to the current model-first path for retired host-first or renamed slugs, keeping the query string |

Query controls, all server-rendered so they work without JavaScript:

- `?d=d1` (default, **CRT-09 (green)**, green phosphor) or `?d=d2` (**VT-52 (amber)**, amber CRT) — visual theme.
- `?deprecated=1` — show deprecated host listings on a release page; they are hidden by
  default and counts use only active listings. The release page links the toggle and keeps
  the other query parameters.
- Directory filters and sort are plain GET parameters (`q`, `host`, `offer`, `tab`,
  `letter`, `released`, `sort`); links preserve the active query state.
- Legacy split-view links (`?compare=1`) are retired: the parameter is ignored and stripped
  from generated links.

## Project layout

```text
data/hosts/*.json curated input: one file per host (host metadata, listings, candidates left out)
data/hosts-checked.json researched hosts with no qualifying listing and the reason
data/legacy-slugs.json old host-first or renamed slugs that 301 to current model-first slugs
data/models.json       dated base-model registry (size, native context, license, HF weights, sources)
data/model-aliases.json host-given base names mapped to registry names before grouping
data/release-details.json curated release taglines and release dates/sources
src/pages/             routes: directory, model page, 404
src/components/        server-rendered Astro components and React theme controls
src/data/              generated catalog.json, builder, helpers, types, validator, labs
src/layouts/           HTML shell
src/scripts/           optional client-side navigation aids
src/styles/            design tokens and styles (CRT-09 / VT-52)
src/middleware.ts      security headers and CSP nonce on rendered pages
public/_headers        matching security headers for static assets served without the Worker
scripts/               build-catalog.ts and validate-catalog.ts (the CI gate)
tests/                 data, builder, routes, headers, contrast and script behavior
```

## Commands

All run from the repository root with Bun 1.5.0+ and Node 22.23.4+ on the PATH:

```bash
bun install
bun run dev            # local dev server on http://localhost:4321
bun run build:catalog  # regenerate src/data/catalog.json from the curated inputs
bun run validate       # host files, registry, release details, catalog invariants and stale check
bun run typecheck      # astro check
bun run lint           # biome check .
bun run format         # biome format --write .
bun run test           # vitest under Bun: data, builder, routes, 404, 301s, headers, contrast
bun run build          # build:catalog + Astro + Cloudflare Worker build
bun run test:e2e       # Playwright against the built Worker (run `bun run build` first)
bun run check          # validate, typecheck, lint, test, build
bun run preview        # serve the built Worker locally on 0.0.0.0:4321
bun run deploy:dry     # build + bunx --no-install cf deploy --prebuilt --dry-run (no upload)
bun run deploy         # build + bunx --no-install cf deploy --prebuilt (needs Cloudflare auth)
```

`bun run build`, `bun run preview`, `bun run typecheck` and `bun run deploy` run their binaries
on Node (`astro`, `cf`); `@cloudflare/config` loads `cloudflare.config.ts` through
`module.registerHooks` and refuses to run on Bun, so do not pass `--bun` to those commands.

## Deploy

One Worker, one assets binding (`ASSETS`), no database or app secrets: the catalog ships
with the build. `astro build` runs through `@astrojs/cloudflare` (configured by
`cloudflare.config.ts`, worker name `nullpages`, `env.ASSETS: bindings.assets()`,
`previewUrls: false` and custom domain `nullpages.aeglelabs.dev`) and writes the Worker
bundle, assets and Build Output config to `.cloudflare/output/v1/workers/default/`.

`cf` is the deploy CLI because the Astro adapter writes Cloudflare Build Output: `wrangler`
refuses to deploy when `.cloudflare/output` exists (`Cloudflare Build Output was found`).
`wrangler.jsonc` mirrors the Worker name, compatibility, `ASSETS` binding and custom-domain
route for Wrangler tooling and `wrangler deploy --dry-run`, but production deploys use
`cf deploy`.

Before building for your own domain, set `site` in `astro.config.mjs` to its full URL
(for example, `https://example.com`). Astro uses it for canonical page URLs.

```bash
bun install --frozen-lockfile
bun run check
bun run deploy:dry   # builds and validates the Worker, ASSETS binding and route without uploading
CLOUDFLARE_API_TOKEN=... bun run deploy   # builds and uploads with `bunx --no-install cf deploy --prebuilt`
```

`bunx --no-install` keeps `cf` at the pinned `1.3.0` in `node_modules`, so a deploy never
downloads a different CLI from the registry. `cf` reads `CLOUDFLARE_API_TOKEN` (or
`bunx --no-install cf auth login`); the token needs Workers Scripts edit access and access to
the `aeglelabs.dev` zone to attach or update the custom domain. No D1, KV, R2 or app secrets
are required. The owner of the `aeglelabs.dev` zone owns production DNS; the custom domain is
applied from `cloudflare.config.ts`.

`src/middleware.ts` adds security headers (CSP with a per-response script nonce, HSTS,
frame/content-type/referrer/permissions policies) to rendered responses and rejects
non-GET/HEAD methods with 405. `public/_headers` mirrors those headers for static assets.

## Data

Curated input lives in `data/hosts/<host-id>.json`, one file per host: the host itself
(name, operator, pricing and terms URLs, public models endpoint, optional BR entity) plus its
listings and the candidates it left out. `data/hosts-checked.json` records researched hosts
that had no qualifying listing, with the reason. `data/legacy-slugs.json` maps old
host-first or renamed slugs to current model-first slugs for 301s.

Model metadata lives in `data/models.json`, the dated base-model registry: one record per
canonical base with size, native context, license, read date, Hugging Face weight
repositories (repo, URL, downloads, likes, optional note) and source links.
`data/model-aliases.json` maps host-given base names to registry names before listings are
grouped; aliases that do not match a registry record stay as their own pages. Registry
metadata is shown beside the host specs and under weights, dated with the registry read
date. When the registry has no entry for a base, a `null` size, context or license, or no
weight repository for it, the page prints the literal `metadata not published` instead of guessing.

Curated release copy and release dates live in `data/release-details.json`, keyed by
release slug: an optional `tagline` and an optional `released` object with the maker's
announcement date, source URL/label and read date. When a release has no entry, the builder
uses the generated host/listing summary as its tagline and leaves the release date
unverified. Never edit `src/data/catalog.json` by hand.

`src/data/catalog.json` is **generated** from those inputs (`bun run build:catalog`, also
run by `bun run build`). `src/data/build-catalog.ts` is the pure builder (groups listings by
base model, orders cheapest first, derives ids, summaries and the source list);
`src/data/order.ts` holds the price ordering; `src/data/types.ts` holds the data types;
`src/data/catalog-schema.ts` validates host files, the registry, release details and the
built catalog; `src/data/catalog.ts` holds the types and pure helpers;
`scripts/validate-catalog.ts` is the CI gate, which also fails when `catalog.json` is stale.

To add or update a host or model:

1. Read the host's own pages today: models page or public models endpoint, pricing page,
   terms (for the legal entity). Do not use a third-party directory as the source.
2. Edit `data/hosts/<host-id>.json` (create it with the host metadata and listings). Use
   the canonical base model name (`DeepSeek V4.1 Flash 1214`, `GLM-5.3`, `Kimi K3.1 Pro`)
   with the host's own name in `alias` and its API id in `apiId`; when a host prints a
   variant name that maps to a registry base, add the alias to `data/model-aliases.json`
   instead of duplicating the base. A host that sells two offer types gets two listings. A
   model the host does not declare abliterated, or cannot name a base for, goes to
   `candidatesNotIncluded` with its URL and reason. Add or update curated taglines and
   release dates in `data/release-details.json` when you have a source for them.
3. Attach a literal, contiguous quote from the cited host page or API response that says
   the host serves an abliterated model (JSON fields stay as printed, e.g.
   `"abliterated":true`), the literal price with its unit, context, max output, every
   source URL and the read date.
4. Run `bun run build:catalog`, then `bun run validate`, `bun run test` and `bun run check`.

Rules the validator enforces (`src/data/catalog-schema.ts`):

- Offer type is always present and shown before the price: `subscription`, `pay-as-you-go`,
  `free tier` or `chat only` (one listing per type).
- Prices are literal as the host prints them, with their unit; nothing is converted or
  estimated; "not published" stays "not published".
- Every listing has at least one `https://` source and a valid read date; every release
  carries at least one host quote stating abliteration.
- A deprecated listing stays in its host file with `deprecated: true` and, when the host
  names one, `replacement`; it is hidden on release pages by default (`?deprecated=1` shows
  it with the replacement note) and excluded from summaries, active search and counts.
- Every registry entry validates its base name uniqueness, size, context, license, read
  date, sources and Hugging Face repo URLs/counts; every alias must point at a registry
  base and cannot point at itself. Release details must have a valid slug, non-empty
  tagline when present, valid release dates and an `https://` source when a release date is
  present.
- The Brazilian flag (SVG from `flag-icons`, not emoji) marks a Brazilian legal entity only
  when the host's own terms print its CNPJ and registered seat; the seal never comes from
  server location. BR place names use the English "Brazil".
- `chat only` listings quote the host terms that restrict the plan to chat and carry the
  caveat; they are shown with the caveat, not hidden.
- Titles and slugs are `<base> · abliterated` / `<base>-abliterated`; a legacy slug cannot
  collide with a live release slug and must point at an existing release.
- Visible catalog text is English. A host quote is a contiguous literal excerpt of the
  cited source, never assembled from separate fields/lines or paraphrased; a longer excerpt
  may be truncated at a word or sentence boundary with a trailing `…` only. Explanations
  belong in `price.note` or `caveat`, not inside the quote.

`data/hosts/*.json` is curated input and `src/data/catalog.json` is generated output; edit
the inputs (never the generated file) and let the validator gate them in CI.

### Catalog exclusions

Before proposing a listing, check the host's documentation and terms. Do not submit:

- Services without an API endpoint.
- Model weight downloads or models available only through self-hosting.
- Services that promote child sexual exploitation or non-consensual intimate content.
- Services explicitly designed for criminal activity.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the setup, checks and PR flow,
[AGENTS.md](AGENTS.md) for the repository conventions, and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
for community expectations. Security reports go through [SECURITY.md](SECURITY.md).

## License

MIT — see [LICENSE](LICENSE).
