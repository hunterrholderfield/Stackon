#!/usr/bin/env node
// Writes site/models/: the models Stackon can use (Models tab), model data (Data tab, coming soon) and subscriptions
// (Subscriptions tab), inside the home page's shell. The model table, the lab stack and the price line are a snapshot of
// models.dev (prices and the labs' logos), taken when this runs:
//   node site/tools/make-models.mjs        (needs network; re-run to refresh prices, then deploy the site)
// .github/workflows/stackon-models.yml runs it at 8 AM and 5 PM Central and redeploys stackon.ai.
// The tabs, lab filter, search, sorting and "View all" are in main.js; without JavaScript every section and model shows.
import { escapeHtml, writePage, writeSitemap } from "./shell.mjs"

// Providers shown, in this order, each with its own lab's models (several also host other labs' models, which would
// repeat here). Stackon connects to many more providers (see /docs/providers); these are the major labs.
const LABS = {
  anthropic: /^claude/i,
  openai: /^(gpt|o\d|codex)/i,
  google: /^(gemini|gemma)/i,
  xai: /^grok/i,
  deepseek: /^deepseek/i,
  mistral: /^(mistral|ministral|magistral|devstral|codestral)/i,
  moonshotai: /^kimi/i,
  zai: /^glm/i,
  alibaba: /^(qwen|qwq)/i,
  minimax: /^minimax/i,
}
const PROVIDERS = Object.keys(LABS)
// Specialised or alias variants that would otherwise win "newest in its family".
const SKIP = /healthcare|legal|preview|latest|-exp|search|deep-research|computer-use|embedding|image|audio|tts|realtime|transcribe|live/i
// OpenCode Zen serves these for free; Stackon's default model is first.
const ZEN = "opencode"
const DEFAULT_FREE = "big-pickle"
// Layers of the hero's lab stack, under the "Your code" layer, top to bottom.
const STACK = ["anthropic", "openai", "google", "deepseek", "moonshotai", "zen"]

const api = await (await fetch("https://models.dev/api.json")).json()
// When models.dev was checked. The page shows it in the visitor's own time zone (main.js); the stackon-models
// workflow re-runs this at 8 AM and 5 PM Central. Kept on one line marked data-checked, so the workflow can tell a
// new check time from a real price change.
const checked = new Date().toISOString().replace(/\.\d+Z$/, "Z")
const checkedFallback = `${checked.slice(0, 10)} ${checked.slice(11, 16)} UTC`

const usable = (m) =>
  m.tool_call === true &&
  m.status !== "deprecated" &&
  m.status !== "beta" &&
  m.modalities?.input?.includes("text") &&
  m.modalities?.output?.length === 1 &&
  m.modalities.output[0] === "text"

const row = (provider, providerName, m, free) => ({
  provider,
  providerName,
  id: m.id,
  name: m.name,
  context: m.limit?.context,
  free,
  cost: free ? { input: 0, output: 0, cache_read: 0, cache_write: 0 } : m.cost,
  reasoning: m.reasoning === true,
  images: m.modalities.input.includes("image"),
  openWeights: m.open_weights === true,
  released: m.release_date ?? "",
})

// The newest usable model in each family; on a tie the shorter id (the base model, not a variant).
function latestPerFamily(id) {
  const families = new Map()
  for (const m of Object.values(api[id].models)) {
    if (!usable(m) || !LABS[id].test(m.id) || SKIP.test(m.id)) continue
    if (typeof m.cost?.input !== "number" || typeof m.cost?.output !== "number") continue
    const key = m.family ?? m.id
    const cur = families.get(key)
    const newer = !cur || m.release_date > cur.release_date || (m.release_date === cur.release_date && m.id.length < cur.id.length)
    if (newer) families.set(key, m)
  }
  return [...families.values()].sort((a, b) => b.release_date.localeCompare(a.release_date) || a.name.localeCompare(b.name))
}

const providerName = (id) => api[id].name.replace(/\s*\(.*\)$/, "")
const paid = PROVIDERS.filter((id) => api[id]).flatMap((id) => latestPerFamily(id).map((m) => row(id, providerName(id), m, false)))
const free = Object.values(api[ZEN].models)
  .filter((m) => usable(m) && (m.cost?.input ?? 0) === 0 && (m.cost?.output ?? 0) === 0)
  .sort((a, b) => (a.id === DEFAULT_FREE ? -1 : b.id === DEFAULT_FREE ? 1 : a.name.localeCompare(b.name)))
  .map((m) => row("zen", "OpenCode Zen", m, true))

// Shown before "View all": the newest model from each provider, and Stackon's default free model.
const newest = (provider) => (provider === "zen" ? free[0] : paid.find((r) => r.provider === provider))
const featured = new Set([...PROVIDERS.map(newest), free[0]].filter(Boolean))
const rows = [...featured, ...paid.filter((r) => !featured.has(r)), ...free.filter((r) => !featured.has(r))]
const labs = [...new Map(rows.map((r) => [r.provider, r.providerName])).entries()].map(([id, name]) => ({
  id,
  name: id === "zen" ? "Free" : name,
  count: rows.filter((r) => r.provider === id).length,
}))

// ---------------------------------------------------------------- logos and icons
// The labs' logos from models.dev (single colour, currentColor), inlined once as <symbol>s: the page makes no extra
// requests for them and they follow the light and dark themes. Ids inside a logo are prefixed so they can't collide.
const logoId = (provider) => (provider === "zen" ? ZEN : provider)
const symbols = await Promise.all(
  [...new Set(rows.map((r) => logoId(r.provider)))].map(async (id) => {
    const svg = await (await fetch(`https://models.dev/logos/${id}.svg`)).text()
    if (/<script|\son\w+\s*=|<foreignObject|(?:xlink:)?href\s*=\s*"(?!#)/i.test(svg)) throw new Error(`${id}: unexpected logo content`)
    const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1] ?? "0 0 24 24"
    const body = svg
      .replace(/^[\s\S]*?<svg[^>]*>/, "")
      .replace(/<\/svg>\s*$/, "")
      .replace(/\bid="([^"]+)"/g, `id="logo-${id}-$1"`)
      .replace(/url\(#([^)]+)\)/g, `url(#logo-${id}-$1)`)
      .replace(/href="#([^"]+)"/g, `href="#logo-${id}-$1"`)
      .trim()
    return `<symbol id="logo-${id}" viewBox="${viewBox}">${body}</symbol>`
  }),
)
const logo = (provider) => `<svg class="logo" aria-hidden="true"><use href="#logo-${logoId(provider)}"></use></svg>`

// Line icons drawn for this page (16 x 16, stroked in currentColor).
const ICONS = {
  reasoning: '<path d="M8 1.8a4.2 4.2 0 0 0-2.6 7.5c.5.4.8 1 .8 1.6v.6h3.6v-.6c0-.6.3-1.2.8-1.6A4.2 4.2 0 0 0 8 1.8Z"/><path d="M6.3 13.7h3.4"/>',
  images: '<rect x="1.8" y="2.8" width="12.4" height="10.4" rx="1.6"/><path d="m2.4 11.2 3.4-3.4 2.9 2.9 1.9-1.9 3 3"/><circle cx="10.6" cy="5.9" r="1.1"/>',
  openWeights: '<rect x="2.8" y="7" width="10.4" height="7.2" rx="1.6"/><path d="M5.3 7V4.9a2.7 2.7 0 0 1 5.2-1"/>',
  key: '<circle cx="5.2" cy="10.8" r="3.2"/><path d="m7.5 8.5 6-6M11.6 4.4l1.6 1.6M9.9 6.1l1.3 1.3"/>',
  spark: '<path d="M8 1.5v3.2M8 11.3v3.2M1.5 8h3.2M11.3 8h3.2M3.4 3.4l2.2 2.2M10.4 10.4l2.2 2.2M12.6 3.4l-2.2 2.2M5.6 10.4l-2.2 2.2"/>',
  chip: '<rect x="4" y="4" width="8" height="8" rx="1.2"/><path d="M6.2 1.5V4M9.8 1.5V4M6.2 12v2.5M9.8 12v2.5M1.5 6.2H4M1.5 9.8H4M12 6.2h2.5M12 9.8h2.5"/>',
  sort: '<path d="m5 6 3-3 3 3M5 10l3 3 3-3"/>',
  search: '<circle cx="7" cy="7" r="4.6"/><path d="m10.4 10.4 3.8 3.8"/>',
}
const icon = (name, cls = "icon") =>
  `<svg class="${cls}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`

// ---------------------------------------------------------------- formatting
const price = (n) => {
  if (typeof n !== "number") return undefined
  if (n === 0) return "$0"
  // At least two decimals, more only when needed: $4.00, $0.125, $0.0024.
  const [whole, decimals = ""] = (n >= 1 ? n.toFixed(2) : n.toFixed(6).replace(/0+$/, "")).split(".")
  return `$${whole}.${decimals.padEnd(2, "0")}`
}
const notListed = `<span class="na" aria-hidden="true">—</span><span class="sr-only">Not listed</span>`
const tokens = (n) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(2)}M` : `${Math.round(n / 1000)}K`)
// Context bar: log scale from 32K to 4M tokens.
const contextWidth = (n) => Math.round(Math.min(100, Math.max(6, (Math.log(n / 32_000) / Math.log(4_200_000 / 32_000)) * 100)))
const FEATURES = [
  ["reasoning", "Reasoning"],
  ["images", "Reads images"],
  ["openWeights", "Open weights"],
]
const features = (r) =>
  FEATURES.map(([key, label]) =>
    r[key]
      ? `<span class="fi on" title="${label}">${icon(key)}<span class="sr-only">${label}</span></span>`
      : `<span class="fi" aria-hidden="true">${icon(key)}</span>`,
  ).join("")

// ---------------------------------------------------------------- the table
const PRICE_COLUMNS = [
  ["input", "Input"],
  ["output", "Output"],
  ["cache_read", "Cache read"],
  ["cache_write", "Cache write"],
]
const sortValue = (n) => (typeof n === "number" ? n : "")
const tableRows = rows
  .map((r) => {
    const search = escapeHtml(`${r.name} ${r.id} ${r.providerName}`.toLowerCase())
    const data = [
      `data-provider="${r.provider}"`,
      `data-search="${search}"`,
      `data-name="${escapeHtml(r.name.toLowerCase())}"`,
      `data-context="${r.context ?? ""}"`,
      ...["input", "output", "cache_read", "cache_write"].map((k) => `data-${k.replace("_", "-")}="${sortValue(r.cost[k])}"`),
      featured.has(r) ? "data-featured" : "",
    ].filter(Boolean)
    const prices = r.free
      ? `<td class="free-cell" colspan="4"><span class="free-band">${icon("spark")} Free with OpenCode Zen, no account needed</span></td>`
      : PRICE_COLUMNS.map(([k, label]) => `<td class="num" data-label="${label}">${price(r.cost[k]) ?? notListed}</td>`).join("\n            ")
    return `          <tr ${data.join(" ")}>
            <th scope="row">
              <div class="model-cell">
                <span class="logo-tile">${logo(r.provider)}</span>
                <span class="model-text"><span class="model-name">${escapeHtml(r.name)}</span><span class="model-meta">${escapeHtml(r.providerName)} · <code>${escapeHtml(r.id)}</code></span></span>
              </div>
            </th>
            <td class="feat">${features(r)}</td>
            <td class="num ctx" data-label="Context">${r.context ? `<span>${tokens(r.context)}</span><i style="--w:${contextWidth(r.context)}%"></i>` : notListed}</td>
            ${prices}
          </tr>`
  })
  .join("\n")

const sortHeader = (key, label, cls = "num") =>
  `<th scope="col" class="${cls}" aria-sort="none"><button type="button" data-sort="${key}">${label}${icon("sort", "sort-icon")}</button></th>`

// ---------------------------------------------------------------- the lab stack (hero picture)
const stackLayers = STACK.map((provider, i) => {
  const r = newest(provider)
  if (!r) return ""
  const cost = r.free ? `<span class="slab-free">Free</span>` : `<span class="slab-price">${price(r.cost.input)} <em>/ ${price(r.cost.output)}</em></span>`
  return `        <button type="button" class="slab" data-lab="${provider}" style="--i:${STACK.length - i}" aria-label="Show ${escapeHtml(r.providerName)} models">
          <span class="logo-tile">${logo(provider)}</span>
          <span class="slab-text"><strong>${escapeHtml(r.providerName)}</strong><span>${escapeHtml(r.name)}</span></span>
          ${cost}
        </button>`
}).join("\n")

// ---------------------------------------------------------------- free to frontier (price line)
// Each lab's newest model placed by output price per 1M tokens on a log scale; free models sit at the left end.
const LOW = 0.1
const HIGH = 200
const position = (p) => (p === 0 ? 0 : 9 + ((Math.log10(p) - Math.log10(LOW)) / (Math.log10(HIGH) - Math.log10(LOW))) * 89)
const points = [...featured]
  .map((r) => ({ r, x: position(r.cost.output) }))
  .sort((a, b) => a.x - b.x)
// Markers closer than the gap (in % of the width) go in a higher lane, so none overlap: one set of lanes for wide
// screens and one with a wider gap for phones.
const assignLanes = (gap, key) => {
  const lanes = []
  for (const p of points) {
    const lane = lanes.findIndex((last) => p.x - last >= gap)
    p[key] = lane < 0 ? lanes.length : lane
    lanes[p[key]] = p.x
  }
  return lanes.length
}
const laneCount = assignLanes(4.2, "lane")
const laneCountSmall = assignLanes(11, "laneSmall")
const ticks = [
  [0, "Free"],
  [position(0.1), "$0.10", "minor"],
  [position(1), "$1"],
  [position(10), "$10"],
  [position(100), "$100"],
]
const markers = points
  .map(({ r, x, lane, laneSmall }) => {
    const label = `${r.name}: ${r.free ? "free" : `${price(r.cost.output)} per 1M output tokens`}`
    return `          <li class="marker" style="--x:${x.toFixed(2)}%;--lane:${lane};--lane-sm:${laneSmall}" tabindex="0" title="${escapeHtml(label)}">
            <span class="logo-tile">${logo(r.provider)}</span>
            <span class="marker-tip"><strong>${escapeHtml(r.name)}</strong> ${r.free ? "Free" : `${price(r.cost.output)} out`}</span>
          </li>`
  })
  .join("\n")
const cheapest = points.find((p) => !p.r.free)
const dearest = points.at(-1)

// ---------------------------------------------------------------- page
const tabs = [
  ["models", "Models"],
  ["data", "Data"],
  ["subscriptions", "Subscriptions"],
]

const main = `    <svg class="sprite" aria-hidden="true" focusable="false">${symbols.join("")}</svg>

    <section class="hero models-hero">
      <div class="models-hero-text">
        <h1 class="mono">Models<span class="caret" aria-hidden="true"></span></h1>
        <p class="lede">Use the frontier models from every major lab, open-weight models, or free ones, all from one app.
        Bring your own key and pay the provider directly: Stackon adds nothing on top.</p>
        <div class="actions">
          <a class="btn" href="/download">Download Stackon</a>
          <a class="btn btn-ghost" href="/docs/providers">Connect a provider</a>
        </div>
      </div>
      <div class="lab-stack" data-stack>
        <div class="slab slab-top" style="--i:${STACK.length + 1}">
          <span class="logo-tile"><img src="/assets/mark.svg" alt="" width="22" height="22" /></span>
          <span class="slab-text"><strong>Your code</strong><span>Stackon any model below</span></span>
        </div>
${stackLayers}
      </div>
    </section>

    <nav class="tabs" aria-label="Models page" data-tabs>
${tabs.map(([id, label]) => `      <a href="#${id}" data-tab="${id}">${label}</a>`).join("\n")}
    </nav>

    <section class="tab-panel" id="models" aria-labelledby="models-h" data-panel="models">
      <h2 id="models-h" class="sr-only">Models</h2>
      <ol class="steps">
        <li>
          <span class="step-head">${icon("key", "step-icon")}<span class="step-n mono">BYO</span></span>
          <h3 class="mono">Your keys</h3>
          <p>Connect Anthropic, OpenAI, Google and 75+ other providers with your own API key. You pay them at their list prices.</p>
          <a class="btn btn-ghost" href="/docs/providers">Providers</a>
        </li>
        <li>
          <span class="step-head">${icon("spark", "step-icon")}<span class="step-n mono">$0</span></span>
          <h3 class="mono">Free to start</h3>
          <p>With no provider connected, OpenCode Zen's free models work without an account. Big Pickle is the default.</p>
          <a class="btn btn-ghost" href="/download">Download</a>
        </li>
        <li>
          <span class="step-head">${icon("chip", "step-icon")}<span class="step-n mono">Local</span></span>
          <h3 class="mono">Your hardware</h3>
          <p>Run models with Ollama, LM Studio or any OpenAI-compatible server, with no per-token cost at all.</p>
          <a class="btn btn-ghost" href="/docs/models">Models docs</a>
        </li>
      </ol>

      <section class="price-line" aria-labelledby="price-line-h">
        <div class="catalog-head">
          <h3 id="price-line-h" class="mono">From free to frontier</h3>
          <p class="catalog-count">Output price per 1M tokens · log scale</p>
        </div>
        <p class="price-line-lede">Each lab's newest model by what its output costs. ${escapeHtml(cheapest ? `${cheapest.r.name} starts at ${price(cheapest.r.cost.output)}` : "")}${
          dearest && !dearest.r.free ? escapeHtml(`, ${dearest.r.name} tops out at ${price(dearest.r.cost.output)}`) : ""
        }, and ${escapeHtml(free[0]?.name ?? "the free models")} costs nothing.</p>
        <div class="line" style="--lanes:${laneCount};--lanes-sm:${laneCountSmall}">
          <ul class="markers" aria-label="Newest model from each lab, by output price">
${markers}
          </ul>
          <div class="axis" aria-hidden="true">
${ticks.map(([x, label, minor]) => `            <span${minor ? ' class="minor"' : ""} style="--x:${x.toFixed(2)}%">${label}</span>`).join("\n")}
          </div>
        </div>
      </section>

      <div class="model-catalog" data-catalog>
        <div class="catalog-head">
          <h3 class="mono">Models you can use</h3>
          <p class="catalog-count" aria-live="polite"><span data-count>${rows.length} models</span> · Prices per 1M tokens</p>
        </div>
        <p class="catalog-updated"><span class="live-dot" aria-hidden="true"></span>Prices checked
          <time datetime="${checked}" data-checked data-local-time>${checkedFallback}</time><span class="ago" data-ago></span></p>
        <div class="catalog-tools" data-tools hidden>
          <div class="lab-chips" role="group" aria-label="Filter by lab">
            <button type="button" class="chip" data-lab="" aria-pressed="true">All <span class="n">${rows.length}</span></button>
${labs
  .map(
    (l) =>
      `            <button type="button" class="chip" data-lab="${l.id}" aria-pressed="false">${l.id === "zen" ? icon("spark") : logo(l.id)}${escapeHtml(l.name)} <span class="n">${l.count}</span></button>`,
  )
  .join("\n")}
          </div>
          <label class="search-field">
            <span class="sr-only">Search models</span>
            ${icon("search")}
            <input type="search" placeholder="Search models" autocomplete="off" data-search />
          </label>
        </div>
        <div class="table-scroll">
          <table class="model-table">
            <caption class="sr-only">Models with their features, context window and list prices in US dollars per 1M tokens</caption>
            <colgroup>
              <col class="c-model" /><col class="c-feat" /><col class="c-ctx" /><col class="c-price" /><col class="c-price" /><col class="c-price" /><col class="c-price" />
            </colgroup>
            <thead>
              <tr>
                ${sortHeader("name", "Model", "")}
                <th scope="col" class="feat">Features</th>
                ${sortHeader("context", "Context")}
                ${sortHeader("input", "Input")}
                ${sortHeader("output", "Output")}
                ${sortHeader("cache-read", "Cache read")}
                ${sortHeader("cache-write", "Cache write")}
              </tr>
            </thead>
            <tbody>
${tableRows}
            </tbody>
          </table>
        </div>
        <p class="catalog-empty" data-empty hidden>No models match. Stackon connects to many more providers than this list shows: see <a href="/docs/providers">Providers</a>.</p>
        <div class="view-all" data-more-wrap hidden><button class="btn btn-ghost" type="button" data-more>View all ${rows.length} models</button></div>
        <p class="catalog-legend">
          <span>${icon("reasoning")} Reasoning</span>
          <span>${icon("images")} Reads images</span>
          <span>${icon("openWeights")} Open weights</span>
          <span><span class="na">—</span> Not listed</span>
        </p>
        <p class="catalog-note">Prices are each provider's list prices in US dollars per 1M tokens, from
        <a href="https://models.dev" rel="noopener">models.dev</a>, checked twice a day at 8 AM and 5 PM Central time. The list shows the latest model in
        each family from the major labs; Stackon connects to many more providers and models. Your provider bills you
        directly at its current prices. OpenCode Zen is a separate service run by the OpenCode team, and which of its
        models are free changes often. Lab logos from models.dev.</p>
      </div>

      <div class="callout callout-note">
        <p><strong>Looking for a subscription?</strong> Stackon Console is free, and plans you already pay for, such as
        ChatGPT, GitHub Copilot or Google AI Ultra, connect without an API key. <a href="#subscriptions" data-tab-link="subscriptions">See subscriptions</a>.</p>
      </div>
    </section>

    <section class="tab-panel" id="data" aria-labelledby="data-h" data-panel="data">
      <span class="status-pill">Coming soon</span>
      <h2 id="data-h" class="mono">Model data</h2>
      <p class="lede">Which models people use with Stackon, how that changes over time, and what they cost.</p>
      <ul class="faq-list">
        <li>Top models by usage, this week and over time</li>
        <li>Trends by model and by lab</li>
        <li>Prices, cache use and typical cost per session</li>
      </ul>
      <p>Stackon doesn't collect model usage today. Anything published here will be aggregated across users, and the
      <a href="/privacy">Privacy Policy</a> will say what is collected before it starts. Until then, see
      <a href="https://models.dev" rel="noopener">models.dev</a> for each model's capabilities and prices.</p>
    </section>

    <section class="tab-panel" id="subscriptions" aria-labelledby="subscriptions-h" data-panel="subscriptions">
      <h2 id="subscriptions-h" class="sr-only">Subscriptions</h2>
      <ol class="steps steps-2">
        <li>
          <span class="step-head">${icon("key", "step-icon")}<span class="step-n mono">Free</span></span>
          <h3 class="mono">Stackon Console</h3>
          <p>Sign in with GitHub, Microsoft or Apple. Save your provider keys once, encrypted, and every Stackon you sign in
          to uses them. See and remove the devices you've signed in. No subscription and no card.</p>
          <ul class="faq-list">
            <li>$0, with every Console feature</li>
            <li>Keys stay yours: you pay your providers directly</li>
            <li>Sign in from the desktop app or with <code>stackon login</code></li>
          </ul>
          <a class="btn" href="/console">Sign in to Console</a>
        </li>
        <li>
          <span class="step-head">${icon("spark", "step-icon")}<span class="step-n mono">BYO</span></span>
          <h3 class="mono">A plan you already have</h3>
          <p>Use a subscription instead of an API key: a ChatGPT Plus or Pro plan, GitHub Copilot, or a Google AI Ultra
          plan. Run <code>/connect</code> in Stackon and sign in with it.</p>
          <a class="btn btn-ghost" href="/docs/providers">How to connect</a>
        </li>
      </ol>
      <p class="catalog-note">The Stackon app itself is free and open source. See <a href="/pricing">Pricing</a>.</p>
    </section>`

writePage({
  route: "models",
  title: "Models",
  description:
    "The models you can use with Stackon, with list prices per 1M tokens, plus free models and subscriptions: bring your own key, start free, or sign in to Stackon Console for free.",
  main,
  bodyClass: "models-page",
})
const urls = writeSitemap()
console.log(
  `wrote models/ (${rows.length} models: ${paid.length} paid, ${free.length} free; ${featured.size} shown first; ${symbols.length} logos; price line in ${laneCount} lanes, ${laneCountSmall} on phones) and a sitemap of ${urls} URLs`,
)
