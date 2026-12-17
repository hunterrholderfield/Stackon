#!/usr/bin/env bun
// Builds stackon.ai/docs from upstream OpenCode's English docs (services/site/src/docs), rebranded for Stackon.
// Re-run after merging upstream:   bun site/tools/build-docs.mjs
// Needs Bun (it imports upstream's TypeScript sidebar) and `bun install` (it borrows marked from node_modules/.bun).
//
// What changes on the way:
//   - Pages that document OpenCode's hosted products, or that only apply to OpenCode builds, are left out
//     (EXCLUDE); links to them go to opencode.ai instead.
//   - "OpenCode" the app becomes "Stackon" and the `opencode` command becomes `stackon`, with the same exceptions as
//     script/rebrand-stackon.mjs (plus the OpenCode team/account, which here means OpenCode the company): OpenCode Zen/Go/Console/Enterprise, @opencode/* packages, code identifiers and
//     opencode.json config names keep their names.
//   - The intro page is Stackon's own (INTRO); upstream's installs OpenCode.
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { site, writePage, writeSitemap, escapeHtml } from "./shell.mjs"

const root = path.resolve(site, "..")
const upstream = path.join(root, "services/site/src/docs")
const content = path.join(upstream, "content")
const markedDir = fs.readdirSync(path.join(root, "node_modules/.bun")).find((n) => n.startsWith("marked@"))
if (!markedDir) throw new Error("marked not found in node_modules/.bun; run bun install")
const { Marked } = await import(
  pathToFileURL(path.join(root, "node_modules/.bun", markedDir, "node_modules/marked/lib/marked.esm.js")).href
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
const REPLACE = [["cli/commands", "npm install --global @opencode/cli", "curl -fsSL https://stackon.ai/install | bash"]]

const INTRO = {
  title: "Intro",
  description: "Install Stackon, the open coding agent, as a CLI or desktop app, then connect a model provider.",
  body: `Stackon is an open source coding agent. It's available as a terminal interface, a desktop app, and a web interface,
all backed by the same local server. Stackon is an MIT-licensed fork of [OpenCode](https://github.com/anomalyco/opencode).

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

Stackon has built-in support for many LLM providers. Connect them [in the TUI](/docs/cli/providers) with \`/connect\`,
or see [Providers](/docs/providers) to configure custom ones.

Stackon itself is free: you pay your model provider directly. With no provider connected, OpenCode Zen's free models
work without an account. Zen is a separate service run by the OpenCode team.

## Configure

Stackon reads the same configuration files as OpenCode (\`opencode.json\`, \`.opencode/\`), so existing OpenCode
setups work unchanged. See [Config](/docs/config).
`,
}

// ---------------------------------------------------------------- rebranding
const DISPLAY =
  /(?<![\w$@/.-])OpenCode(?![\w$])(?!\.[A-Za-z_$])(?!<(?!\/))(?!(?:\*\*)?\s+(?:Zen|Go|Console|Enterprise|team|account|accounts|organization|workspace)\b)(?!'s\s+(?:Zen|Go|team)\b)/g
const IDENTIFIER_LINE = /\b(?:import|export)\b[^\n]*\bOpenCode\b|(?<!such )\bas OpenCode\b/
const NOTICE_LINE = /trademark|Anomaly/i
const command = (text) =>
  text
    .replace(/(?<![\w@/.-])opencode(?=[ \t]+(?:[a-z][\w-]*|--?\w|\[|<))/g, "stackon")
    // The server's HTTP Basic username is a protocol constant, not the executable.
    .replace(/(?<!username is always )(^|\$ |`)opencode(?=$|`| --| \[|\s*\n)/gm, "$1stackon")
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

function renderMarkdown(markdown) {
  const seen = new Map()
  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens)
        const base = slugify(html) || "section"
        const n = seen.get(base) ?? 0
        seen.set(base, n + 1)
        const id = n ? `${base}-${n}` : base
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${html}</h${depth}>\n`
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
  return marked.parse(markdown).replace(/(<a class="doc-card" href=")([^"]+)/g, (_, a, href) => a + rewriteLink(href))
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

const sidebar = (active) =>
  `<nav class="docs-nav" aria-label="Docs">\n${sections
    .map(
      (section) =>
        `      <div class="docs-nav-section"><h2 class="mono">${section.title}</h2>\n${section.groups
          .map(
            (group) =>
              `${group.title ? `        <h3>${group.title}</h3>\n` : ""}        <ul>\n${group.items
                .map(
                  (item) =>
                    `          <li><a href="${docsUrl(`/${item.slug}`)}"${item.slug === active ? ' aria-current="page"' : ""}>${escapeHtml(prose(item.title))}</a></li>`,
                )
                .join("\n")}\n        </ul>`,
          )
          .join("\n")}\n      </div>`,
    )
    .join("\n")}\n    </nav>`

// ---------------------------------------------------------------- write
fs.rmSync(path.join(site, "docs"), { recursive: true, force: true })
const errors = []
for (const [i, item] of pages.entries()) {
  try {
    const page =
      item.slug === "index"
        ? { fields: { title: INTRO.title, description: INTRO.description }, markdown: INTRO.body }
        : (() => {
            const file = fileFor(item.slug)
            if (!file) throw new Error("no MDX file")
            const { fields, body } = frontmatter(fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n"))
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
    writePage({
      route: item.slug === "index" ? "docs" : `docs/${item.slug}`,
      title: `${page.fields.title} · Docs`,
      description: page.fields.description,
      bodyClass: "docs",
      main: `    <div class="docs-layout">
    ${sidebar(item.slug)}
      <article class="docs-body">
        <h1>${escapeHtml(page.fields.title)}</h1>
        ${page.fields.description ? `<p class="docs-lede">${escapeHtml(page.fields.description)}</p>` : ""}
${renderMarkdown(page.markdown)}
        <footer class="docs-pager">${pager}</footer>
        <p class="docs-source">Adapted from the <a href="https://github.com/anomalyco/opencode">OpenCode</a> docs (MIT).</p>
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
console.log(`wrote ${pages.length} docs pages and a sitemap of ${writeSitemap()} URLs`)
