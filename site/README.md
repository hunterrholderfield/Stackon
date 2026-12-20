# stackon.ai

The static stackon.ai site: `index.html`, `styles.css`, `main.js`, `favicon.svg`, `favicon.ico`, `apple-touch-icon.png` (the last two rendered from `assets/mark.svg`) and `assets/`, plus
generated pages. The only external requests are Google Fonts (Geist, Geist Mono and Hanken Grotesk, the Stackon brand
fonts) and, on `/changelog`, the GitHub releases API. (`/models` reads models.dev only when it is generated, not in
the browser.) Once `CF_BEACON_TOKEN` at the top of `main.js` is set, every page
also loads the Cloudflare Web Analytics beacon (cookieless visit counts; skipped on `localhost` and `127.0.0.1`).

- `install` is served at `https://stackon.ai/install` (`curl -fsSL https://stackon.ai/install | bash`). It downloads
  `stackon-<target>.tar.gz` from the latest GitHub release of `hunterrholderfield/Stackon` into `~/.stackon/bin`.
- `vercel.json` (Vercel) and `_redirects` / `_headers` (Cloudflare Pages, Netlify) do the same things on each host:
  send `/update/api/latest/desktop/stackon/<file>` (the desktop app's updater) to that file in the latest release, send
  every other `/update/api/*` (what `stackon upgrade` asks) to the latest release's `latest.json`, and serve `install`
  as a shell script.
- External links (GitHub, contributing, community, releases) are set in the `LINKS` block at the top of `main.js`.

## Generated pages

The generators wrap content in `index.html`'s head, header, nav and footer (`tools/shell.mjs`), so re-run all three
after editing those parts of `index.html`. Commit the output.

- `node tools/make-pages.mjs` writes `mobile/`, `download/`, `pricing/`, `changelog/`, `brand/`, `legal/`, `terms/`,
  `privacy/` and `refunds/`. Their content is in that file. `support/` is written by hand and keeps its own copy of the head.
- The Download page also loads `download.css` and `download.js`. Its "Show downloads for" switch is four radio
  buttons that the stylesheet filters on, so it works without JavaScript; the script only preselects the visitor's
  platform. File names in `make-pages.mjs` must match the release assets.
- The Pricing page also loads `pricing.css` (no script): it leads with the free app and local models, then own-key
  use and free Console sync. Optional Stackon Plan tiers use the approved Base/Plus/Pro prices; purchase links go
  to `/console/plan?plan=base|plus|pro` for authenticated tier review and renewal consent (one tier per link).
  Pricing content lives in `make-pages.mjs`.
- The Mobile page also loads `mobile.css` and `mobile.js`. The script makes Deny and Approve in the phone play a
  short scripted demonstration (nothing runs). Its phone is drawn in HTML and CSS and captioned as an
  illustration, because the app is not out; replace it with real screenshots or a video when the app is published.
- `node tools/make-models.mjs` writes `models/`: the Models, Data and Subscriptions tabs. The model table is a snapshot
  of [models.dev](https://models.dev) (the latest model in each family from the labs in `LABS`, plus OpenCode Zen's
  free models) with the date it was taken, so re-run it (it needs network) and deploy to refresh prices. The labs'
  logos (models.dev, single colour) are inlined into the page as SVG symbols, so it makes no extra requests. The hero's
  lab stack (`STACK`) and the "From free to frontier" price line are built from the same snapshot. The Data tab is a
  "coming soon" placeholder, and the Subscriptions tab shows free Console sign-in. The `stackon-models` workflow
  (`.github/workflows/stackon-models.yml`) re-runs the generator at 8 AM and 5 PM Central, commits real price or
  model changes to `main`, and deploys `site/`, so the page's "Prices checked" time (shown in each visitor's time
  zone) stays current. It deploys everything in `site/` on `main`, so unfinished site work belongs on a branch. The tabs, lab chips, search,
  column sorting and "View all" are in `main.js`; without JavaScript every tab and every model shows.
- The generators finish by rewriting `sitemap.xml` from every `index.html` under `site/`. `robots.txt` is written by
  hand and points to it. The home page's structured data (JSON-LD) sits after the footer, so it stays on the home page
  only.
- Docs pages also load `docs.css` and `docs.js` (code colours, Copy/Wrap buttons, "On this page", full-text Search Docs). The
  generator colours code at build time with Shiki, borrowed from the repo's `node_modules`; code blocks are dark in
  every theme.
- The docs-only frame places navigation near the viewport edges: three columns from 1200px, two from 901px,
  disclosures below that. The article grows to 1120px for examples/tables; running prose stays at 74ch. Keep CSS and
  JS breakpoints in sync. Mobile search sits outside the collapsed menu; Alt+/ opens search, Escape closes it and
  restores the opener. Code wrapping is per block and never changes copied text.
- Contents use nested lists for H2/H3 hierarchy. Callout labels are real text, available without CSS. The generator
  emits body-only search excerpts so the section title is not repeated; heading-only entries remain searchable.
- The docs build also writes `docs/search-index.json`: all article text and code, split at headings with deep links.
  Search loads this index on first use and runs locally in the browser. All query words must match a section's title,
  page title, or text; results show highlighted excerpts and sort by relevance or page title. Rebuild the index whenever
  docs change. The generator borrows the installed `parse5` HTML parser to extract and decode text.
- `bun tools/build-docs.mjs` writes `docs/` from upstream OpenCode's English docs (`services/site/src/docs`), rebranded
  for Stackon. Re-run it after merging upstream. Pages about OpenCode's hosted products (Console, Enterprise), the V1
  migration and the embedded SDK are left out, and links to them go to opencode.ai. The Intro and Build overview pages are written in the
  generator. It needs Bun and `bun install` at the repo root.

The homepage uses `assets/integrations.svg` for the provider and tool buttons (monochrome symbols from
`services/site/public/logos/` and `services/site/public/providers/`). The provider previews read names from
the generated `/models` catalog as the section comes into view. The MCP prompts and the sample diff are local examples.

## Legal policies

The December 19, 2026 legal release identifies ANOMALIZING LLC doing business as Stackon. Paid-plan sections
explicitly apply only when the plan is offered; publishing them does not launch billing. Existing users receive
notice before material changes apply, with any required consent. Earlier published Terms and Privacy are preserved
in `legal/archive/2026-12-18/terms.html` and `privacy.html`, with archive banners and `noindex`. These standalone
`.html` files are intentionally not listed by the `index.html`-based sitemap generator.

The owner's private counsel packet and the HQ pick-up notes track implementation requirements before paid launch:
immediate failed-payment suspension, a sign-in payment notice, overdue cancellation, consent/receipt evidence and
retention, credit classification, late-paid top-ups/refund status, and discontinuation/misuse operations.
The older paid-plan Pricing/homepage draft remains on local `plan-legal`; do not merge it wholesale.
The current pricing/subscription launch preview is on `pricing-preview`, awaiting owner publication approval.
Its current-availability note on the live legal routes reflects the enabled optional Plan; the versioned
policy sections, effective dates and immutable archived copies are unchanged.

The owner authorized the December 19, 2026 revision 2 retention update: Stackon Plan usage, billing, consent and
notice records are retained for one year after subscription termination; abandoned Checkout records have no
automatic deletion period and are kept as long as needed for the purposes disclosed in Privacy. Free Console
accounts, keys and devices are unaffected. Publication does not activate billing or complete existing-user notice
and consent obligations. Downloading an acknowledgment does not send an email; that workflow is outside this site.

Immutable, byte-for-byte policy HTML snapshots are in `legal/archive/2026-12-19-r1/{terms,privacy,refunds}.html`
(the previous December 19 release) and `legal/archive/2026-12-19-r2/{terms,privacy,refunds}.html` (this revision).
Do not regenerate or overwrite these snapshots. Their stable clean URLs omit `.html`; archive responses are
marked `noindex` by hosting headers, preserving the snapshot bytes. Later policy edits need a new revision path.

## Preview locally

    python -m http.server 8765 --bind 127.0.0.1    # then open http://127.0.0.1:8765

The redirects and headers only take effect on the static host.

## Releases

Run the `stackon-release` workflow (Actions → stackon-release → Run workflow) with a version such as `0.2.0`. It builds
the CLI for every target and the desktop app for macOS (arm64, x64), Windows (x64) and Linux (x64), then publishes GitHub
release `v<version>` with the archives, installers, `latest.json`, the desktop update feeds and `SHA256SUMS`. The
installer, `stackon upgrade`, the desktop updater and the Download page links pick it up immediately; the site doesn't
need a redeploy.

## Deploy

`vercel deploy --prod` from `site/` (Vercel project `stackon-site`, which serves stackon.ai and www.stackon.ai).
Cloudflare Pages or Netlify also work unchanged.
