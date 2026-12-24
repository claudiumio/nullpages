# Contributing to NullPages

Thanks for helping keep the catalog accurate. Data corrections and small, focused code
changes are welcome. Read [AGENTS.md](AGENTS.md) for the repository conventions,
[README.md](README.md) for routes, scripts and data rules, and
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations.

## Setup

Requirements: Bun 1.5.0 and Node 22.18+ on your PATH (Node is required for `astro`,
`wrangler` and `cf`; do not pass `--bun` to those commands).

```bash
bun install
bun run dev        # http://localhost:4321
```

## Before opening a pull request

Run the full check from the repository root and report the result in the PR:

```bash
bun run check      # validate, typecheck, lint, test, build
```

Individual steps are listed in [README.md](README.md#commands).

## Pull requests

- Branch from `main`; never push directly to `main`.
- One pull request per piece of work. The body should say what shipped, what proves it
  (checks run, sources for catalog data) and what is deliberately out of scope.
- Commits follow Conventional Commits: subject in Portuguese, body summary in English, e.g.
  `fix(catalogo): corrigir preco da Logits`.
- Keep the change small and reversible. Do not include unrelated refactors or formatting
  churn.

## Catalog changes

Check the [catalog exclusions](README.md#catalog-exclusions) before proposing a listing.

Follow the steps in [README.md](README.md#data). In short:

- Use the host's own pages (models page or public models endpoint, pricing page, terms).
  Third-party directories are not accepted as sources.
- Add or update the literal quote, literal price with its unit, context, max output, source
  URLs and the ISO `readDate` (never in the future, and not after the catalog `readDate`).
- Every release needs at least one host quote that explicitly states abliteration.
- Never infer the Brazilian flag seal from server location; it requires the legal entity,
  CNPJ, registered seat and terms URL printed by the host.
- Do not hide `chat only` listings; quote the host's terms and keep the caveat.

## Code and site rules

- Essential content (directory, model pages, prices, tags, seals, quotes, source links,
  search and theme controls) must render without JavaScript; query state lives in the URL.
- Keep visible copy in English and host quotes verbatim.
- No marketing copy, login or institutional footer. Cloudflare Web Analytics stays on: the maintainer
  uses it to count visits. The `aeglelabs.dev` zone injects the script and the per-response CSP nonce
  from `src/middleware.ts` lets it load. The app itself sets no cookies.
- Add or update a test in `tests/` for any new catalog invariant or behavior.
- Do not commit secrets, API keys, tokens or personal data. The app needs no runtime
  secrets.
- Do not attach production DNS or deploy from a pull request; maintainers handle deploys to
  `nullpages.aeglelabs.dev`.

## License

By contributing, you agree that your contributions are licensed under the MIT License
(see [LICENSE](LICENSE)).
