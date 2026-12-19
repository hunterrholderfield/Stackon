#!/usr/bin/env bun
// Builds stackon.ai/docs from upstream OpenCode's English docs (services/site/src/docs), rebranded for Stackon.
// Re-run after merging upstream:   bun site/tools/build-docs.mjs
// Needs Bun (it imports upstream's TypeScript sidebar) and `bun install` (it borrows marked and shiki from
// node_modules/.bun).
//
// Docs pages also load /docs.css and /docs.js (docs only; the rest of the site does not). Code is highlighted here,
// at build time: shiki tokenizes it and each token becomes <span class="tok-…">, coloured by docs.css. Nothing is
// highlighted in the browser.
//
// What changes on the way:
//   - Pages that document OpenCode's hosted products, or that only apply to OpenCode builds, are left out
//     (EXCLUDE); links to them go to opencode.ai instead.
//   - "OpenCode" the app becomes "Stackon" and the `opencode` command becomes `stackon`, with the same exceptions as
//     script/rebrand-stackon.mjs (plus the OpenCode team/account, which here means OpenCode the company): OpenCode Zen/Go/Console/Enterprise, @opencode/* packages, code identifiers and
//     opencode.json config names keep their names.
//   - Stackon has its own intro and build overview; upstream's cover its installer and embedded SDK.
import fs from "node:fs"
import path from "node:path"
import { createHash } from "node:crypto"
import { pathToFileURL } from "node:url"
import { site, writePage, writeSitemap, escapeHtml } from "./shell.mjs"

const root = path.resolve(site, "..")
// Keep cached CSS/JS in step with regenerated pages, including returning visitors after a deployment.
const asset = (name) => `/${name}?v=${createHash("sha256").update(fs.readFileSync(path.join(site, name))).digest("hex").slice(0, 12)}`
const upstream = path.join(root, "services/site/src/docs")
const content = path.join(upstream, "content")
const markedDir = fs.readdirSync(path.join(root, "node_modules/.bun")).find((n) => n.startsWith("marked@"))
if (!markedDir) throw new Error("marked not found in node_modules/.bun; run bun install")
const { Marked } = await import(
  pathToFileURL(path.join(root, "node_modules/.bun", markedDir, "node_modules/marked/lib/marked.esm.js")).href
)
const shikiDir = fs.readdirSync(path.join(root, "node_modules/.bun")).find((n) => n.startsWith("shiki@"))
if (!shikiDir) throw new Error("shiki not found in node_modules/.bun; run bun install")
const { createHighlighter } = await import(
  pathToFileURL(path.join(root, "node_modules/.bun", shikiDir, "node_modules/shiki/dist/index.mjs")).href
)
const parse5Dir = fs.readdirSync(path.join(root, "node_modules/.bun")).find((n) => n.startsWith("parse5@"))
if (!parse5Dir) throw new Error("parse5 not found in node_modules/.bun; run bun install")
const { parseFragment } = await import(
  pathToFileURL(path.join(root, "node_modules/.bun", parse5Dir, "node_modules/parse5/dist/index.js")).href
)
const { docsSections } = await import(pathToFileURL(path.join(upstream, "lib/navigation.ts")).href)

const EXCLUDE = [
  /^console(\/|$)/, // OpenCode Console: OpenCode's hosted service
  /^enterprise$/, // OpenCode's enterprise offering
  /(^|\/)migrate-v1$/, // OpenCode V1 → V2 migration; Stackon started on V2
  /^build\/sdk(\/|$)/, // @opencode/sdk embeds the OpenCode server, not Stackon
  /^build\/api$/, // generated from OpenAPI, not MDX
]
const excluded = (slug) => EXCLUDE.some((re) => re.test(slug))
// Sections dropped from a page: [slug, heading text].
const DROP_SECTIONS = [["cli/web", "Docker"]] // no Stackon container image is published
// Literal replacements inside a page (code included): [slug, from, to].
const REPLACE = [
  ["cli/commands", "npm install --global @opencode/cli", "curl -fsSL https://stackon.ai/install | bash"],
  ["cli/commands", "name: OpenCode review", "name: Stackon review"],
  ["cli/acp", '"OpenCode": {\n      "command": "opencode"', '"Stackon": {\n      "command": "stackon"'],
  ["cli/acp", "can't find `opencode`", "can't find `stackon`"],
  ["cli/acp", "`which opencode`", "`which stackon`"],
  ["cli/acp", '"label": "OpenCode Login"', '"label": "Stackon Login"'],
  // The upstream MDX screenshot isn't shipped with the static site.
  ["cli/config", '<img src={`${import.meta.env.BASE_URL}assets/cli/settings.png`} alt="OpenCode TUI settings dialog" />', ""],
  ["cli/plugins", "OpenCode resolves the package", "Stackon resolves the package"],
  ["cli/theme", "The default theme is `opencode`. The previous default is still available as `opencode-classic`.", "The default theme is `stackon`."],
  ["themes", "`solarized`, `synthwave84`", "`solarized`, `stackon`, `synthwave84`"],
  ["cli/web", "This will expose your OpenCode server", "This will expose your Stackon server"],
  ["troubleshooting", "If `opencode` exits", "If `stackon` exits"],
  ["troubleshooting", "https://github.com/anomalyco/opencode/issues", "https://github.com/hunterrholderfield/Stackon/issues"],
  ["models", "[free Stackon models](/console/models#free-models)", "free models"],
  [
    "providers",
    "[OpenCode Go](/console/go) is an optional subscription for coding models tested by the OpenCode team. Subscribe in the\n[console](https://opencode.ai/console), then connect your **OpenCode** account.",
    "If you have an OpenCode Go subscription, connect it to Stackon and select a model.",
  ],
  ["providers", "are not stored as OpenCode API-key\naccounts.", "are not stored as API-key accounts in Stackon."],
  ["policies", "Clients older than 2.2.3", "OpenCode clients older than 2.2.3"],
  ["websearch", "[Claude Agent](/claude-agent)", "[Claude Agent](/providers#claude-agent)"],
  ["websearch", "→ OpenCode retries", "→ Stackon retries"],
  ["build/client", "await Service.ensure()", 'await Service.ensure({ command: ["stackon", "serve", "--service"] })'],
  ["build/client", 'command: ["opencode", "serve", "--service"]', 'command: ["stackon", "serve", "--service"]'],
  ["build/client", 'version.startsWith("2.")', 'version.startsWith("0.3.")'],
  [
    "build/client",
    "Omit these options to use the standard registration path and\n`stackon serve --service` command.",
    "Omit `file` to use the standard registration path. Pass `command` as shown to start Stackon. The client's default executable is `opencode`.",
  ],
  ["build/client/effect", "yield* Service.ensure()", 'yield* Service.ensure({ command: ["stackon", "serve", "--service"] })'],
  ["build/client/effect", '"OpenCode event"', '"Stackon event"'],
  ["build/plugins/cli", 'title: "OpenCode"', 'title: "Stackon"'],
  ["build/plugins/effect", '"OpenCode event"', '"Stackon event"'],
  ["build/plugins/effect", '"OpenCode plugins"', '"Stackon plugins"'],
  ["build/plugins/gui", "the OpenCode app provides", "the Stackon app provides"],
  ["build/plugins/gui", "opencode's database", "Stackon's database"],
  ["build/plugins/server", "loaded in OpenCode", "loaded in Stackon"],
  ["build/plugins/server", '"OpenCode plugins"', '"Stackon plugins"'],
]

const INTRO = {
  title: "Intro",
  description: "Install Stackon, start a session in your project, and choose a model.",
  body: `Stackon is an open source coding agent that runs on your computer. The terminal, desktop app, and web interface
share a local server, so you can switch between them and pick up the same session.

## CLI

Install the latest release on macOS, Linux, or Windows (from Git Bash or WSL):

\`\`\`bash
curl -fsSL https://stackon.ai/install | bash
\`\`\`

The installer puts \`stackon\` in \`~/.stackon/bin\` and adds it to your \`PATH\`. You can also download an archive for
your platform from the [latest release](https://github.com/hunterrholderfield/Stackon/releases/latest), or see
[Download](/download).

Then run it in a project:

\`\`\`bash
cd your-project
stackon
\`\`\`

\`stackon upgrade\` updates an installed copy to the newest release.

## Desktop

Desktop installers for macOS, Windows and Linux are on the [Download](/download) page.

## Web

Open the Stackon web interface from a browser with the \`stackon pair\` command. See [Web](/docs/cli/web).

## System requirements

Stackon runs on macOS, Linux, and Windows, on ARM64 and x64 CPUs.

On x64, the CPU must support SSE4.2 and POPCNT: Intel Nehalem (first-generation Core i3, i5, and i7) or AMD Bulldozer
or newer. Intel Macs also need AVX (Sandy Bridge or newer). Stackon does not run on older CPUs, such as Intel Core 2 or
AMD Athlon II and Phenom II.

The \`baseline\` downloads are for x64 CPUs without AVX2. The install script chooses them automatically.

---

## Connect

You can start without an account or API key using a free model from OpenCode Zen, a third-party provider.

To use your own provider, run \`/connect\` [in the terminal](/docs/cli/providers), then \`/models\` to choose a model.
You pay the provider directly for paid models. See [Providers](/docs/providers) for custom setups.

## Configure

Stackon reads existing OpenCode configuration files. You can keep your \`opencode.json\` file and \`.opencode/\`
directory. See [Config](/docs/config) for file locations and precedence.
`,
}

// ---------------------------------------------------------------- rebranding
const DISPLAY =
  /(?<![\w$@/.-])OpenCode(?![\w$])(?!\.[A-Za-z_$])(?!<(?!\/))(?!(?:\*\*)?\s+(?:Zen|Go|Console|Enterprise|Web Search|team|account|accounts|organization|workspace|`?\d+)\b)(?!'s\s+(?:Zen|Go|team)\b)/g
const IDENTIFIER_LINE = /\b(?:import|export)\b[^\n]*\bOpenCode\b|(?<!such )\bas OpenCode\b/
const NOTICE_LINE = /trademark|Anomaly/i
const command = (text) =>
  text
    .replaceAll("https://opencode.example.com", "https://stackon.example.com")
    // Followed by a subcommand, a flag, a placeholder or a path (`opencode ~/code/my-project`).
    .replace(/(?<![\w@/.-])opencode(?=[ \t]+(?:[a-z][\w-]*|--?\w|\[|<|~\/|\.{1,2}\/|\/[\w.-]+\/))/g, "stackon")
    // Only rename bare commands in shell contexts. Inline `opencode` also names a provider, theme and Basic auth user.
    .replace(/(^|\$ |\b[A-Z][A-Z0-9_]*=\S+ )opencode(?=$|\s*\n)/gm, "$1stackon")
const prose = (text) =>
  command(
    text
      .split("\n")
      .map((line) => (IDENTIFIER_LINE.test(line) || NOTICE_LINE.test(line) ? line : line.replace(DISPLAY, "Stackon").replace(/\b([Aa])n Stackon\b/g, "$1 Stackon")))
      .join("\n"),
  )

// ---------------------------------------------------------------- links
const slugs = new Set()
const docsUrl = (target) => {
  const [pathPart, hash] = target.split("#")
  const slug = pathPart.replace(/^\/+|\/+$/g, "") || "index"
  const anchor = hash ? `#${hash}` : ""
  if (excluded(slug) || !slugs.has(slug)) return `https://opencode.ai/docs/${slug === "index" ? "" : slug}${anchor}`
  return `/docs${slug === "index" ? "" : `/${slug}`}${anchor}`
}
const rewriteLink = (href) => {
  if (/^\/(?!\/)/.test(href) && !href.startsWith("/docs") && !href.startsWith("/download")) return docsUrl(href)
  const m = href.match(/^https:\/\/opencode\.ai\/docs(\/[^?]*)?$/)
  if (m) return docsUrl(m[1] ?? "/")
  return href
}

// ---------------------------------------------------------------- MDX → Markdown
const dedent = (text) => {
  const lines = text.replace(/^\n+|\s+$/g, "").split("\n")
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length))
  return lines.map((l) => l.slice(indent)).join("\n")
}
const attr = (attrs, name) => attrs.match(new RegExp(`${name}="([^"]*)"`))?.[1]

function mdxToMarkdown(slug, source) {
  // Code fences are left alone apart from command renames; everything else gets components and prose rebranding.
  const parts = source.split(/(^```[\s\S]*?^```\s*$)/m)
  return parts
    .map((part, i) => {
      if (i % 2 === 1) return command(part)
      const text = part
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
        .replace(/<Callout(?:\s+type="(\w+)")?\s*>([\s\S]*?)<\/Callout>/g, (_, type = "note", inner) =>
          `<div class="callout callout-${type}">\n\n${dedent(inner)}\n\n</div>`,
        )
        .replace(/<CardGroup[^>]*>([\s\S]*?)<\/CardGroup>/g, (_, inner) => `<div class="doc-cards">\n${inner.trim()}\n</div>`)
        .replace(/<Card\s+([^>]*)>([\s\S]*?)<\/Card>/g, (_, attrs, inner) =>
          `<a class="doc-card" href="${attr(attrs, "href")}"><strong>${attr(attrs, "title")}</strong><span>${dedent(inner).replace(/\s*\n\s*/g, " ")}</span></a>`,
        )
        // Tabbed code (one command per platform): a static page shows every tab, each under its label.
        .replace(/<CodeTabs\s[\s\S]*?tabs=\{\[([\s\S]*?)\]\}\s*\/>/g, (_, tabs) =>
          Array.from(
            tabs.matchAll(/\{\s*label:\s*("(?:[^"\\]|\\.)*")\s*,\s*code:\s*("(?:[^"\\]|\\.)*")\s*\}/g),
            ([, label, code]) => `**${JSON.parse(label)}**\n\n\`\`\`bash\n${JSON.parse(code)}\n\`\`\`\n`,
          ).join("\n"),
        )
      const stray = text.match(/^\s*<[A-Z][\w.]*/m)
      if (stray) throw new Error(`${slug}: unsupported MDX component ${stray[0].trim()}`)
      return prose(text)
    })
    .join("")
}

const BUILD = {
  title: "Build on Stackon",
  description: "Add features to Stackon with plugins or connect your own app to the local server.",
  body: mdxToMarkdown("build", `<CardGroup cols={1}>
  <Card title="Extend Stackon" href="/build/plugins">
    Add tools, commands, and agents, or customize the terminal and desktop apps.
  </Card>
  <Card title="Use the TypeScript client" href="/build/client">
    Start sessions, send prompts, and listen for events through Stackon's HTTP API.
  </Card>
</CardGroup>

If you use Effect, see [Effect plugins](/build/plugins/effect) and the [Effect client](/build/client/effect).`),
}

function dropSection(markdown, heading) {
  const lines = markdown.split("\n")
  const start = lines.findIndex((l) => new RegExp(`^(#{2,6})\\s+${heading}\\s*$`).test(l))
  if (start < 0) throw new Error(`section "${heading}" not found`)
  const level = lines[start].match(/^#+/)[0].length
  let fence = false
  const end = lines.findIndex((l, i) => {
    if (i <= start) return false
    if (/^```/.test(l)) fence = !fence
    return !fence && /^(#+)\s/.test(l) && l.match(/^#+/)[0].length <= level
  })
  return [...lines.slice(0, start), ...(end < 0 ? [] : lines.slice(end))].join("\n")
}

// ---------------------------------------------------------------- render
const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")

// ---------------------------------------------------------------- code highlighting
// Fence language → shiki grammar. Languages not listed (text, and anything new upstream) are left plain.
const GRAMMARS = {
  json: "json",
  jsonc: "jsonc",
  bash: "bash",
  sh: "bash",
  shell: "bash",
  ts: "ts",
  tsx: "tsx",
  js: "js",
  jsx: "jsx",
  yaml: "yaml",
  yml: "yaml",
  toml: "toml",
  md: "markdown",
  markdown: "markdown",
  xml: "xml",
  html: "html",
  diff: "diff",
  cmd: "bat",
}
// The label shown on a block, where the fence name is not already the clearest one.
const LANG_LABELS = { bash: "shell", sh: "shell", md: "markdown", yml: "yaml" }
// The theme only selects shiki's tokenizer output; its colours are discarded. docs.css owns the palette.
const THEME = "github-dark"
const highlighter = await createHighlighter({ themes: [THEME], langs: [...new Set(Object.values(GRAMMARS))] })

// TextMate scope → token class, tested from a token's innermost scope outward; the first match wins. "" means plain.
const TOKEN_RULES = [
  [/^comment|^punctuation\.definition\.comment/, "comment"],
  [/^(punctuation\.)?support\.type\.property-name|^meta\.object-literal\.key|^entity\.name\.tag\.yaml|^support\.type\.property-name\.toml|^entity\.other\.attribute-name/, "key"],
  [/^string\.unquoted\.argument\.shell|^string\.unquoted\.plain\.out\.yaml/, ""],
  [/^constant\.character\.escape/, "literal"],
  [/^markup\.heading|^entity\.name\.section/, "heading"],
  [/^markup\.inserted|^punctuation\.definition\.inserted/, "inserted"],
  [/^markup\.deleted|^punctuation\.definition\.deleted/, "deleted"],
  [/^markup\.bold/, "strong"],
  [/^markup\.italic/, "em"],
  [/^markup\.(inline\.raw|fenced_code|raw)|^markup\.underline\.link/, "string"],
  [/^string|^punctuation\.definition\.string/, "string"],
  [/^constant\.numeric/, "number"],
  [/^constant\.language|^variable\.language/, "literal"],
  [/^constant\.other\.option/, "flag"],
  [/^keyword\.operator\.(new|expression|delete|typeof|instanceof|void)|^keyword\.control|^storage/, "keyword"],
  [/^keyword\.operator|^punctuation|^meta\.brace|^meta\.delimiter/, "punct"],
  [/^keyword/, "keyword"],
  [/^entity\.name\.function|^support\.function|^entity\.name\.command/, "function"],
  [/^entity\.name\.(type|class|namespace)|^support\.(type|class)|^entity\.other\.inherited-class/, "type"],
  [/^entity\.name\.tag/, "keyword"],
  [/^variable\.other\.(normal|bracket|positional|special)\.shell|^variable\.other\.assignment\.shell/, "variable"],
]
const tokenClass = (scopes) => {
  for (const scope of scopes.toReversed()) {
    const rule = TOKEN_RULES.find(([re]) => re.test(scope))
    if (rule) return rule[1]
  }
  return ""
}

function highlight(code, grammar) {
  if (!grammar) return escapeHtml(code)
  return highlighter
    .codeToTokens(code, { lang: grammar, theme: THEME, includeExplanation: true })
    .tokens.map((line) =>
      line
        .flatMap((token) => token.explanation)
        // Whitespace joins the run before it, so a run of same-class tokens is one span.
        .reduce((runs, piece) => {
          const cls = piece.content.trim() ? tokenClass(piece.scopes.map((s) => s.scopeName)) : runs.at(-1)?.cls ?? ""
          if (runs.at(-1)?.cls === cls) runs.at(-1).text += piece.content
          else runs.push({ cls, text: piece.content })
          return runs
        }, [])
        .map((run) => (run.cls ? `<span class="tok-${run.cls}">${escapeHtml(run.text)}</span>` : escapeHtml(run.text)))
        .join(""),
    )
    .join("\n")
}

// A shell block whose commands start with "$ " is a transcript: the prompt is marked (docs.css keeps it out of
// selections, docs.js out of Copy) and lines without one are command output.
const transcript = (code) =>
  code
    .split("\n")
    .map((line) => {
      if (line.startsWith("$ ")) return `<span class="tok-prompt">$ </span>${highlight(line.slice(2), "bash")}`
      return line ? `<span class="tok-output">${escapeHtml(line)}</span>` : ""
    })
    .join("\n")

function renderCode(text, info) {
  const name = info.trim().split(/\s+/)[0] || "text"
  const title = attr(info, "title")
  const isTranscript = GRAMMARS[name] === "bash" && /^\$ /m.test(text)
  const label = isTranscript ? "terminal" : (LANG_LABELS[name] ?? name)
  return `<figure class="code"${isTranscript ? " data-transcript" : ""}><figcaption class="code-head">${
    title ? `<span class="code-title">${escapeHtml(title)}</span>` : ""
  }<span class="code-lang">${escapeHtml(label)}</span></figcaption><pre><code class="language-${escapeHtml(name)}">${
    isTranscript ? transcript(text) : highlight(text, GRAMMARS[name])
  }\n</code></pre></figure>\n`
}

/** Returns the page's HTML and its h2/h3 headings (for the "On this page" list). */
function renderMarkdown(markdown) {
  const seen = new Map()
  const toc = []
  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens)
        const base = slugify(html) || "section"
        const n = seen.get(base) ?? 0
        seen.set(base, n + 1)
        const id = n ? `${base}-${n}` : base
        if (depth === 2 || depth === 3) toc.push({ depth, id, text: html.replace(/<[^>]+>/g, "") })
        // Rendered text already contains HTML entities; escape only the attribute delimiter, not those entities again.
        const label = html.replace(/<[^>]+>/g, "").replaceAll('"', "&quot;")
        return `<h${depth} id="${id}" tabindex="-1"><a class="anchor" href="#${id}" aria-label="Permalink to ${label}">#</a>${html}</h${depth}>\n`
      },
      code({ text, lang }) {
        return renderCode(text, lang ?? "")
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens)
        const url = rewriteLink(href)
        const external = /^https?:/.test(url) ? ' rel="noopener"' : ""
        return `<a href="${escapeHtml(url)}"${title ? ` title="${escapeHtml(title)}"` : ""}${external}>${text}</a>`
      },
      table(token) {
        return `<div class="table-scroll">${marked.Renderer.prototype.table.call(this, token)}</div>`
      },
    },
  })
  const html = marked
    .parse(markdown)
    .replace(/(<a class="doc-card" href=")([^"]+)/g, (_, a, href) => a + rewriteLink(href))
    .replace(/<div class="callout callout-(\w+)">/g, (_, type) =>
      `<div class="callout callout-${type}" role="note"><p class="callout-label">${
        { note: "Note", tip: "Tip", warning: "Warning", caution: "Caution", danger: "Danger" }[type] ?? "Note"
      }</p>`,
    )
  return { html, toc }
}

// Index rendered content, not Markdown or navigation labels. The HTML parser decodes named/numeric entities
// once, without confusing escaped code such as &lt;div&gt; with markup.
function searchEntries(title, route, description, html) {
  const url = `/${route}/`
  const entries = [{ title, section: "", url, text: "" }]
  const blocks = /^(?:address|article|aside|blockquote|br|dd|details|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr|li|main|ol|p|pre|section|summary|table|tbody|td|th|thead|tr|ul)$/
  const attributes = (node) => Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]))
  const skipped = (node) =>
    /^(?:script|style|template|nav)$/.test(node.tagName) ||
    (attributes(node).class ?? "").split(/\s+/).some((name) => name === "anchor" || name === "callout-label")
  const boundary = (node) =>
    blocks.test(node.tagName) ||
    /(?:^|\s)(?:doc-card|code-title|code-lang)(?:\s|$)/.test(attributes(node).class ?? "") ||
    (attributes(node.parentNode ?? {}).class ?? "").split(/\s+/).includes("doc-card")
  const plain = (node) => {
    if (skipped(node)) return ""
    if (node.nodeName === "#text") return node.value
    if (node.tagName === "img") return ` ${attributes(node).alt ?? ""} `
    const text = (node.childNodes ?? []).map(plain).join("")
    return boundary(node) ? ` ${text} ` : text
  }
  const normalize = (text) => text.replace(/\s+/g, " ").trim()
  const visit = (node) => {
    if (skipped(node)) return
    if (/^h[2-6]$/.test(node.tagName)) {
      const section = normalize(plain(node))
      const id = attributes(node).id
      entries.push({ title, section, url: id ? `${url}#${id}` : url, text: "" })
      return
    }
    if (node.nodeName === "#text" || node.tagName === "img") {
      entries.at(-1).text += plain(node)
      return
    }
    if (boundary(node)) entries.at(-1).text += " "
    for (const child of node.childNodes ?? []) visit(child)
    if (boundary(node)) entries.at(-1).text += " "
  }
  visit(parseFragment(`${description ? `<p>${escapeHtml(description)}</p>` : ""}${html}`))
  // Keep introductions and heading-only sections; only exact duplicate entries are redundant.
  const seen = new Set()
  return entries
    .map((entry) => ({ ...entry, text: normalize(entry.text) }))
    .filter((entry) => {
      const key = JSON.stringify(entry)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

const frontmatter = (source) => {
  const m = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
  const fields = Object.fromEntries(
    (m?.[1] ?? "")
      .split(/\r?\n/)
      .map((l) => l.match(/^(\w+):\s*"?(.*?)"?\s*$/))
      .filter(Boolean)
      .map((x) => [x[1], x[2].replaceAll('\\"', '"')]),
  )
  return { fields, body: m ? source.slice(m[0].length) : source }
}

const fileFor = (slug) =>
  [path.join(content, `${slug}.mdx`), path.join(content, slug, "index.mdx")].find((f) => fs.existsSync(f))

// ---------------------------------------------------------------- sidebar
const sections = docsSections
  .map((section) => ({
    title: section.title,
    groups: section.groups
      .map((group) => ({ title: group.title, items: group.items.filter((item) => !item.href && !excluded(item.slug)) }))
      .filter((group) => group.items.length),
  }))
  .filter((section) => section.groups.length)
for (const section of sections) for (const group of section.groups) for (const item of group.items) slugs.add(item.slug)
const pages = sections.flatMap((s) => s.groups.flatMap((g) => g.items))

// The sidebar is a <details>: a collapsed "Docs menu" on narrow screens, always open beside the page on wide ones
// (docs.css shows its content there whatever the open state; docs.js keeps the state in step).
const sidebar = (active, title) =>
  `<details class="docs-menu">
      <summary><span>Docs menu</span><span class="docs-menu-current">${escapeHtml(title)}</span></summary>
      <nav class="docs-nav" aria-label="Docs">\n${sections
        .map(
          (section) =>
            `      <div class="docs-nav-section"><p class="docs-nav-title mono">${section.title}</p>\n${section.groups
              .map(
                (group) =>
                  `        <div class="docs-nav-group">${group.title ? `<p class="docs-nav-subtitle">${group.title}</p>` : ""}\n        <ul>\n${group.items
                    .map(
                      (item) =>
                        `          <li><a href="${docsUrl(`/${item.slug}`)}"${item.slug === active ? ' aria-current="page"' : ""}>${escapeHtml(prose(item.title))}</a></li>`,
                    )
                    .join("\n")}\n        </ul></div>`,
              )
              .join("\n")}\n      </div>`,
        )
        .join("\n")}\n      </nav>
    </details>`

// Where a page sits: Docs, then its section (unless that is "Docs" itself) and its group.
const crumbs = (slug) => {
  const section = sections.find((s) => s.groups.some((g) => g.items.some((item) => item.slug === slug)))
  const group = section.groups.find((g) => g.items.some((item) => item.slug === slug))
  const landing = section.groups[0].items[0].slug
  const trail = [
    slug === "index" ? "<li>Docs</li>" : `<li><a href="/docs">Docs</a></li>`,
    section.title === "Docs" ? "" : slug === landing ? `<li>${section.title}</li>` : `<li><a href="${docsUrl(`/${landing}`)}">${section.title}</a></li>`,
    group.title ? `<li>${group.title}</li>` : "",
  ]
  return `<nav class="docs-crumbs mono" aria-label="Breadcrumb"><ol>${trail.join("")}</ol></nav>`
}

// "On this page": a <details> like the sidebar, collapsed above the page on narrow screens and a sticky column on wide.
const onThisPage = (toc) => {
  if (toc.length < 2) return ""
  const groups = toc.reduce((items, heading) => {
    const parent = items.at(-1)
    if (heading.depth === 3 && parent?.depth === 2) {
      parent.children.push(heading)
      return items
    }
    items.push({ ...heading, children: [] })
    return items
  }, [])
  return `<details class="docs-toc">
      <summary><span>On this page</span></summary>
      <nav aria-label="On this page"><p class="docs-toc-title mono" aria-hidden="true">On this page</p><ol>
${groups.map((h) => `        <li${h.depth === 3 ? ' class="sub"' : ""}><a href="#${h.id}">${h.text}</a>${
  h.children.length ? `<ol>${h.children.map((child) => `<li class="sub"><a href="#${child.id}">${child.text}</a></li>`).join("")}</ol>` : ""
}</li>`).join("\n")}
      </ol></nav>
    </details>`
}

// ---------------------------------------------------------------- write
fs.rmSync(path.join(site, "docs"), { recursive: true, force: true })
const errors = []
const searchIndex = []
for (const [i, item] of pages.entries()) {
  try {
    const local = item.slug === "index" ? INTRO : item.slug === "build" ? BUILD : undefined
    const page =
      local
        ? { fields: local, markdown: local.body }
        : (() => {
            const file = fileFor(item.slug)
            if (!file) throw new Error("no MDX file")
            const { fields, body } = frontmatter(fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n"))
            if (item.slug === "providers") fields.description = "Connect Stackon to a model provider with an API key or subscription, run local models, or add a custom provider."
            let markdown = mdxToMarkdown(item.slug, body)
            for (const [slug, heading] of DROP_SECTIONS) if (slug === item.slug) markdown = dropSection(markdown, heading)
            for (const [slug, from, to] of REPLACE)
              if (slug === item.slug) {
                if (!markdown.includes(from)) throw new Error(`expected to find ${from}`)
                markdown = markdown.replaceAll(from, to)
              }
            return { fields: { title: prose(fields.title ?? item.title), description: prose(fields.description ?? "") }, markdown }
          })()
    const prev = pages[i - 1]
    const next = pages[i + 1]
    const pager = [
      prev ? `<a class="prev" href="${docsUrl(`/${prev.slug}`)}"><span>Previous</span>${escapeHtml(prose(prev.title))}</a>` : "<span></span>",
      next ? `<a class="next" href="${docsUrl(`/${next.slug}`)}"><span>Next</span>${escapeHtml(prose(next.title))}</a>` : "<span></span>",
    ].join("")
    const rendered = renderMarkdown(page.markdown)
    const route = item.slug === "index" ? "docs" : `docs/${item.slug}`
    searchIndex.push(...searchEntries(page.fields.title, route, page.fields.description, rendered.html))
    writePage({
      route,
      title: `${page.fields.title} · Docs`,
      description: page.fields.description,
      bodyClass: "docs",
      head: `<link rel="stylesheet" href="${asset("docs.css")}" />`,
      scripts: `<script src="${asset("docs.js")}" defer></script>`,
      // "Skip to content" goes past the 43-link sidebar, straight to the article.
      skipTo: "article",
      main: `    <div class="docs-layout">
    ${sidebar(item.slug, page.fields.title)}
    ${onThisPage(rendered.toc)}
      <article class="docs-body" id="article" tabindex="-1">
        <header class="docs-article-header">
          ${crumbs(item.slug)}
${item.slug === "index" ? '          <p class="docs-edition">The Stackon field manual</p>' : ""}
          <h1 tabindex="-1">${item.slug === "index" ? "Make yourself at home." : escapeHtml(page.fields.title)}</h1>
          ${page.fields.description ? `<p class="docs-lede">${escapeHtml(page.fields.description)}</p>` : ""}
        </header>
${item.slug === "index" ? `        <nav class="docs-entry" aria-label="Choose your Stackon interface">
          <a href="#desktop"><span class="docs-entry-number" aria-hidden="true">01</span><strong>Desktop</strong><span>A dedicated app for your workspace.</span></a>
          <a href="#cli"><span class="docs-entry-number" aria-hidden="true">02</span><strong>Terminal</strong><span>Start a session from your command line.</span></a>
          <a href="#web"><span class="docs-entry-number" aria-hidden="true">03</span><strong>Web</strong><span>Open your workspace in a browser.</span></a>
        </nav>` : ""}
${rendered.html}
        <footer class="docs-pager">${pager}</footer>${
          item.slug === "index" ? '\n        <p class="docs-source">Stackon documentation adapted from the OpenCode docs under the <a href="/legal">MIT License</a>.</p>' : ""
        }
      </article>
    </div>`,
    })
  } catch (error) {
    errors.push(`${item.slug}: ${error.message}`)
  }
}
if (errors.length) {
  console.error(errors.join("\n"))
  process.exit(1)
}
fs.writeFileSync(path.join(site, "docs/search-index.json"), `${JSON.stringify(searchIndex)}\n`)
console.log(`wrote ${pages.length} docs pages, ${searchIndex.length} search entries and a sitemap of ${writeSitemap()} URLs`)
