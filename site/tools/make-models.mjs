#!/usr/bin/env node
// Writes site/models/: the models Stackon can use (Models tab), model data (Data tab, coming soon) and subscriptions
// (Subscriptions tab), inside the home page's shell. The model table is a snapshot of models.dev, taken when this runs:
//   node site/tools/make-models.mjs        (needs network; re-run to refresh prices, then deploy the site)
// The tabs, search, provider filter and "View all" are in main.js; without JavaScript every section shows in order.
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

const api = await (await fetch("https://models.dev/api.json")).json()
const snapshot = new Date().toISOString().slice(0, 10)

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
  cost: free ? undefined : m.cost,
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
const featured = new Set([...PROVIDERS.map((id) => paid.find((r) => r.provider === id)), free[0]].filter(Boolean))
const rows = [...featured, ...paid.filter((r) => !featured.has(r)), ...free.filter((r) => !featured.has(r))]
const providers = [...new Map(rows.map((r) => [r.provider, r.providerName])).entries()]

const price = (n) => {
  if (typeof n !== "number") return `<span class="na">Not listed</span>`
  if (n === 0) return "$0"
  // At least two decimals, more only when needed: $4.00, $0.125, $0.0024.
  const [whole, decimals = ""] = (n >= 1 ? n.toFixed(2) : n.toFixed(6).replace(/0+$/, "")).split(".")
  return `$${whole}.${decimals.padEnd(2, "0")}`
}
const tokens = (n) => {
  if (!n) return `<span class="na">Not listed</span>`
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(2)}M`
  return `${Math.round(n / 1000)}K`
}
const tags = (r) =>
  [r.free && "Free", r.reasoning && "Reasoning", r.images && "Images", r.openWeights && "Open weights"]
    .filter(Boolean)
    .map((t) => `<span class="tag${t === "Free" ? " tag-free" : ""}">${t}</span>`)
    .join("")

const tableRows = rows
  .map((r) => {
    const search = escapeHtml(`${r.name} ${r.id} ${r.providerName}`.toLowerCase())
    const cells = r.free
      ? `<td class="num" colspan="4"><strong>Free</strong> <span class="na">through OpenCode Zen</span></td>`
      : [r.cost.input, r.cost.output, r.cost.cache_read, r.cost.cache_write].map((n) => `<td class="num">${price(n)}</td>`).join("")
    return `          <tr data-provider="${r.provider}" data-search="${search}"${featured.has(r) ? " data-featured" : ""}>
            <th scope="row"><span class="model-name">${escapeHtml(r.name)}</span> <code>${escapeHtml(r.id)}</code></th>
            <td>${escapeHtml(r.providerName)}</td>
            <td class="tags">${tags(r)}</td>
            <td class="num">${tokens(r.context)}</td>
            ${cells}
          </tr>`
  })
  .join("\n")

const tabs = [
  ["models", "Models"],
  ["data", "Data"],
  ["subscriptions", "Subscriptions"],
]

const main = `    <section class="hero">
      <h1 class="mono">Models<span class="caret" aria-hidden="true"></span></h1>
      <p class="lede">Use the frontier models from every major lab, open-weight models, or free ones, all from one app. Bring your
      own key and pay the provider directly: Stackon adds nothing on top.</p>
      <div class="actions">
        <a class="btn" href="/download">Download Stackon</a>
        <a class="btn btn-ghost" href="/docs/providers">Connect a provider</a>
      </div>
    </section>

    <nav class="tabs" aria-label="Models page" data-tabs>
${tabs.map(([id, label]) => `      <a href="#${id}" data-tab="${id}">${label}</a>`).join("\n")}
    </nav>

    <section class="tab-panel" id="models" aria-labelledby="models-h" data-panel="models">
      <h2 id="models-h" class="sr-only">Models</h2>
      <ol class="steps">
        <li>
          <span class="step-n mono">BYO</span>
          <h3 class="mono">Your keys</h3>
          <p>Connect Anthropic, OpenAI, Google and 75+ other providers with your own API key. You pay them at their list prices.</p>
          <a class="btn btn-ghost" href="/docs/providers">Providers</a>
        </li>
        <li>
          <span class="step-n mono">$0</span>
          <h3 class="mono">Free to start</h3>
          <p>With no provider connected, OpenCode Zen's free models work without an account. Big Pickle is the default.</p>
          <a class="btn btn-ghost" href="/download">Download</a>
        </li>
        <li>
          <span class="step-n mono">Local</span>
          <h3 class="mono">Your hardware</h3>
          <p>Run models with Ollama, LM Studio or any OpenAI-compatible server, with no per-token cost at all.</p>
          <a class="btn btn-ghost" href="/docs/models">Models docs</a>
        </li>
      </ol>

      <div class="model-catalog" data-catalog>
        <div class="catalog-head">
          <h3 class="mono">Models you can use</h3>
          <p class="catalog-count" aria-live="polite" data-count>${rows.length} models</p>
        </div>
        <div class="catalog-tools" data-tools hidden>
          <label class="sr-only" for="model-search">Search models</label>
          <input id="model-search" type="search" placeholder="Search models" autocomplete="off" data-search />
          <label class="sr-only" for="model-provider">Provider</label>
          <select id="model-provider" data-provider-filter>
            <option value="">All providers</option>
${providers.map(([id, name]) => `            <option value="${id}">${escapeHtml(name)}</option>`).join("\n")}
          </select>
        </div>
        <div class="table-scroll">
          <table class="model-table">
            <caption class="sr-only">Models with their context window and list prices in US dollars per 1M tokens</caption>
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Provider</th>
                <th scope="col">Features</th>
                <th scope="col" class="num">Context</th>
                <th scope="col" class="num">Input</th>
                <th scope="col" class="num">Output</th>
                <th scope="col" class="num">Cache read</th>
                <th scope="col" class="num">Cache write</th>
              </tr>
            </thead>
            <tbody>
${tableRows}
            </tbody>
          </table>
        </div>
        <p class="catalog-empty" data-empty hidden>No models match. Stackon connects to many more providers than this list shows: see <a href="/docs/providers">Providers</a>.</p>
        <div class="actions" data-more-wrap hidden><button class="btn btn-ghost" type="button" data-more>View all ${rows.length} models</button></div>
        <p class="catalog-note">Prices are each provider's list prices in US dollars per 1M tokens, from
        <a href="https://models.dev" rel="noopener">models.dev</a> as of ${snapshot}. The list shows the latest model in
        each family from the major labs; Stackon connects to many more providers and models. Your provider bills you
        directly at its current prices. OpenCode Zen is a separate service run by the OpenCode team, and which of its
        models are free changes often.</p>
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
          <span class="step-n mono">Free</span>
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
          <span class="step-n mono">BYO</span>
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
console.log(`wrote models/ (${rows.length} models: ${paid.length} paid, ${free.length} free; ${featured.size} shown first) and a sitemap of ${urls} URLs`)
