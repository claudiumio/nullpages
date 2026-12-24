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
| `/` | the directory: every release, newest first, with sort and release-window filters, plus a GET search over base model, host name, alias, API id, context and capability (`/?q=`) |
| `/models/<slug>` | one release: title `<base> · abliterated`, release date, then a bento grid with one tile per listing, the Brazilian company first and largest, then cheapest input |
| `/models/<old-host-slug>` | 301 to the model-first path, keeping the query string |

Query controls, all server-rendered so they work without JavaScript:

- `?d=d1` (default, **CRT-09**, green phosphor) or `?d=d2` (**VT-52**, amber CRT) — visual theme.

## Project layout

```text
src/pages/        routes: directory, model page, 404
src/components/   server-rendered Astro components and theme controls
src/data/         catalog.json (curated data), catalog.ts (types/helpers), catalog-schema.ts (validator)
src/layouts/      HTML shell
src/scripts/      optional client-side navigation aids
src/styles/       design tokens and styles (CRT-09 / VT-52)
scripts/          validate-catalog.ts, the CI gate for catalog data
tests/            catalog invariants, routes, contrast and script behavior
```

## Commands

All run from the repository root with Bun 1.5.0 and Node 22.18+ on the PATH:

```bash
bun install
bun run dev        # local dev server on http://localhost:4321
bun run validate   # catalog invariants (scripts/validate-catalog.ts)
bun run typecheck  # astro check
bun run lint       # biome check .
bun run format     # biome format --write .
bun run test       # vitest under Bun: validation, search, routes, 404, 301s, token contrast
bun run build      # Astro + Cloudflare Worker build
bun run check      # validate, typecheck, lint, test, build
bun run preview    # serve the built Worker locally on 0.0.0.0:4321
bun run deploy:dry # build + wrangler deploy --dry-run (no upload)
bun run deploy     # build + wrangler deploy (needs Cloudflare login)
```

`bun run build`, `bun run preview`, `bun run typecheck` and `bun run deploy` run their binaries
on Node (`astro`, `wrangler`, `cf`); `@cloudflare/config` loads `cloudflare.config.ts` through
`module.registerHooks` and refuses to run on Bun, so do not pass `--bun` to those commands.

## Deploy

One Worker, no bindings, no database: the catalog ships with the build. `astro build` runs
through `@astrojs/cloudflare` (configured by `cloudflare.config.ts`, worker name `nullpages`)
and writes the Worker bundle and assets to `.cloudflare/output/v1/workers/default/`.
`wrangler.jsonc` points `wrangler deploy` at that bundle and its assets directory.

Before building for your own domain, set `site` in `astro.config.mjs` to its full
URL (for example, `https://example.com`). Astro uses it for canonical page URLs.

For local deployments, sign in with `wrangler login`. For CI, use your CI secret
store to set the deploy step's environment variable:
`CLOUDFLARE_API_TOKEN=<your-cloudflare-api-token>`. Replace only the placeholder
with your own token. Never commit the token.

```bash
bun run check
bun run deploy:dry   # builds and validates the Worker upload without sending it
bun run deploy       # uploads to your Cloudflare account
```

`wrangler.jsonc` sets no routes or custom domain. To use your own domain, open the
deployed Worker in the Cloudflare dashboard and go to **Settings → Domains & Routes →
Add custom domain**. The Worker needs no runtime secrets or environment variables.
The same build can also
be deployed with `bunx cf deploy` (the `cf` CLI), which reads
`cloudflare.config.ts`.

## Data

`src/data/catalog.json` is the single source of truth: hosts, releases, listings, read
dates. Its top-level keys are `readDate`, `hosts`, `directorySources`, `legacySlugs`
(301 redirects from retired host-first slugs) and `releases`. `src/data/catalog.ts` holds
the types and pure helpers; `src/data/catalog-schema.ts` is the validator; `tests/` covers
both plus the rendered routes.

To add or update a host or model:

1. Read the host's own pages today: models page or public models endpoint, pricing page,
   terms (for the legal entity). Do not use a third-party directory as the source.
2. Add the host to `hosts` (name, operator when printed, pricing and terms URLs, public
   models endpoint if any) and the listing under the matching `<base> · abliterated`
   release. A host that sells two offer types occupies two listings.
3. Attach the literal quote that says the host serves an abliterated model, the literal
   price with its unit, context, max output, the host's alias and API id when they differ
   from the title, every source URL and the read date.
4. Run `bun run validate`, `bun run test` and `bun run check`.

Rules the validator enforces (`src/data/catalog-schema.ts`):

- Offer type is always present and shown before the price: `subscription`, `pay-as-you-go`,
  `free tier` or `chat only` (one listing per type).
- Prices are literal as the host prints them, with their unit; nothing is converted or
  estimated; "not published" stays "not published".
- Every listing has at least one `https://` source and a valid read date; every release
  carries at least one host quote stating abliteration.
- The Brazilian flag (SVG from `flag-icons`, not emoji) marks a Brazilian legal entity only when the host's own terms print its CNPJ and
  registered seat; the seal never comes from server location.
- `chat only` listings quote the host terms that restrict the plan to chat; they are shown
  with the caveat, not hidden.
- Visible catalog text is English; host quotes are kept verbatim.

No generated data file is edited by hand outside this flow — the JSON **is** the curated
input and the validator is its gate.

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
