# LDGraph API and MCP server

A Cloudflare Worker that builds LDGraph projects from JSON, so Claude (and scripts) can
hand people finished analyses, graph pictures, data files and a link that opens the whole
project at https://ldgraph.com/app/. It uses the app's own code (`../src/api`, which
imports the same statistics, graph and file code as the app), keeps nothing between
requests, needs no keys and logs no request bodies.

| Address | What it does |
| --- | --- |
| `POST /mcp` | Model Context Protocol, stateless (2026-07-28, and the 2025 handshake without sessions) |
| `GET /v1/guide` | Table types, analyses and graph types, as Markdown |
| `POST /v1/project` | `create_project`: tables, analyses and graphs in; results, SVG (add `?png=1` for PNG), link and files out |
| `POST /v1/open` | `open_file`: a CSV, Excel, project or data-table file as `content_text`, `content_base64` or an https `url`, plus optional analyses and graphs |
| `POST /v1/analyze` | `run_analysis` |
| `POST /v1/graph` | `render_graph` (`?format=png` or `?format=svg` returns the picture itself) |
| `POST /v1/export` | `export_pzfx` (`?format=pzfx` returns the file itself) |
| `POST /v1/read-link` | `read_share_link` |
| `POST /v1/advanced` | `advanced_analysis`: analyses not in the app (discriminant, factor analysis, PLS, time series, reliability growth, decision trees, conjoint) on named columns |

Limits: 1 MB per request (8 MB for `/v1/open` and `/mcp`, so a 6 MB file fits as base64), 20 tables, 40 analyses, 40 graphs and 100,000 values per
project, 60 requests a minute per address (Cloudflare's rate limiting binding).

## Deploy (once)

You need a Cloudflare account (the free plan works to start) and Node 22.

The server bundles the app's own code, so install the app's packages first.

```sh
npm ci                  # in the repository root
cd server
npm ci
npx wrangler login      # opens Cloudflare in the browser
npx wrangler deploy     # prints the address, e.g. https://ldgraph-api.<you>.workers.dev
```

Try it: `curl https://ldgraph-api.<you>.workers.dev/v1/guide`.

### Serve it at api.ldgraph.com

A Worker custom domain needs the domain's DNS on Cloudflare. ldgraph.com's DNS is at
Porkbun today, so either:

1. **Move DNS to Cloudflare** (free): add ldgraph.com as a site in Cloudflare, copy the
   existing records (the GitHub Pages A/AAAA records and the `www` CNAME), then change the
   nameservers at Porkbun to the two Cloudflare gives you. Keep the Pages records
   "DNS only" (grey cloud) so GitHub Pages keeps issuing its certificate. Then uncomment
   the `routes` line in `wrangler.toml` and run `npx wrangler deploy` again; Cloudflare
   makes the `api` record and its certificate.
2. **Or keep DNS at Porkbun** and use the `workers.dev` address. Change `API_URL` in
   `src/brand.ts` to it so the docs show the address that works.

### Cost

Workers Free allows 100,000 requests a day but only 10 ms of CPU per request. Measured
on this code: a t test with a bar graph takes about 3 ms to build, each PNG picture about
8 ms more, and a four-parameter curve fit of two data sets about 60 ms. So on the free
plan, requests with pictures or curve fits fail with error 1102. Workers Paid ($5 a
month, 10 million requests included) allows 30 s per request, which covers everything
here: switch the plan in the dashboard.

### Or let Cloudflare deploy from GitHub

In the dashboard: Workers & Pages, Create, Import a repository, pick
`scott-jeffers/ldgraph`, and set:

- Project name: `ldgraph-api` (must match `name` in `wrangler.toml`)
- Root directory: `server`
- Build command: `npm ci --prefix .. && npm ci`
- Deploy command: `npx wrangler deploy`

Every push to main then redeploys the server.

## Where it runs now

Since Dec 16, 2026 it is deployed by Cloudflare Workers Builds from this repository
(project `ldgraph-api`, root `server`, the build command above) on every push to main, at
https://ldgraph-api.scott-jeffers.workers.dev. That address is `API_URL` in `src/brand.ts`.

## Add it to Claude

Settings, Connectors, Add, Add custom connector. Name: LDGraph. Address:
`https://ldgraph-api.scott-jeffers.workers.dev/mcp`. Choose No sign in.

## Develop

```sh
npm run dev     # local Worker at http://localhost:8787
npm run check   # type check and a dry-run bundle
```

The tools themselves are tested from the repository root with `npm test`
(`tests/api.test.ts`, `tests/mcp-server.test.ts`).

Graph pictures are drawn with resvg (WebAssembly, MPL-2.0). The bundled font is Arimo
(SIL Open Font License 1.1, `fonts/LICENSE-Arimo.txt`), which has the same letter
widths as the Arial the graphs ask for.
