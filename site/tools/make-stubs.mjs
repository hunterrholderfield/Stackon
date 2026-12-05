#!/usr/bin/env node
// Generates placeholder pages for routes the home page links to but that don't have real content yet.
// Each stub reuses index.html's header, nav and footer, so re-run this after editing them:
//   node site/tools/make-stubs.mjs
// To replace a stub with a real page, delete its entry below and write <route>/index.html by hand.
import fs from "node:fs"
import path from "node:path"

const site = path.resolve(import.meta.dirname, "..")
const home = fs.readFileSync(path.join(site, "index.html"), "utf8").replaceAll("\r\n", "\n")

const between = (start, end) => {
  const a = home.indexOf(start)
  const b = home.indexOf(end, a)
  if (a < 0 || b < 0) throw new Error(`index.html: cannot find ${start} … ${end}`)
  return home.slice(a, b + end.length)
}
// Stubs live in subdirectories, so root-relative asset URLs must become absolute.
const absolute = (html) => html.replace(/(src|href)="(?!\/|#|https?:|mailto:)([^"]+)"/g, '$1="/$2"')
const head = absolute(between("<head>", "</head>"))
const header = absolute(between('<a class="skip"', "</nav>"))
const footer = absolute(between('<footer class="footer">', '<div class="toast" role="status" aria-live="polite"></div>'))

const install = "curl -fsSL https://stackon.ai/install | bash"
const actions = {
  install: `<button class="btn" data-copy="${install}">Copy install command</button>`,
  github: `<a class="btn btn-ghost" data-link="github" href="#">GitHub</a>`,
  readme: `<a class="btn btn-ghost" data-link="readme" href="#">Read the README</a>`,
  releases: `<a class="btn btn-ghost" data-link="releases" href="#">GitHub releases</a>`,
  community: `<a class="btn btn-ghost" data-link="community" href="#">Discussions</a>`,
  home: `<a class="btn btn-ghost" href="/">Back home</a>`,
}

const docsTopics = {
  sdk: "SDK",
  models: "Models",
  sessions: "Sessions",
  plugins: "Plugins",
  mcp: "MCP servers",
  agents: "Agents",
  skills: "Skills",
  commands: "Commands",
  permissions: "Permissions",
  snapshots: "Undo and redo",
  providers: "Providers",
}

const pages = {
  docs: ["Docs", "The Stackon docs are being written. Until they're up, the README on GitHub covers installing, configuring providers and everyday use.", ["readme", "install", "community"]],
  ...Object.fromEntries(
    Object.entries(docsTopics).map(([slug, title]) => [
      `docs/${slug}`,
      [`${title} · Docs`, `This part of the Stackon docs is being written. Until it's up, the README on GitHub is the best place to start.`, ["readme", "community", "home"]],
    ]),
  ),
  download: ["Download", "The Stackon terminal app is available now for macOS, Linux and Windows (Git Bash). Desktop installers are coming soon.", ["install", "releases"]],
  terminal: ["Terminal", "A fast TUI that works in any shell, any editor and over SSH on any server. Install it with one command.", ["install", "readme"]],
  desktop: ["Desktop", "The Stackon desktop app is coming soon. In the meantime, the terminal app runs the same agent.", ["install", "releases"]],
  mobile: ["Mobile", "The Stackon mobile app is coming soon.", ["install", "home"]],
  sdk: ["SDK", "SDK documentation is coming soon. The SDK source lives in the Stackon repository on GitHub.", ["github", "readme"]],
  product: ["Product", "A full product tour is coming soon.", ["install", "github"]],
  models: ["Models", "Stackon works with hosted frontier models, open-weight models and models running on your own hardware. A model directory is coming soon.", ["readme", "install"]],
  console: ["Console", "The Stackon console is coming soon.", ["install", "home"]],
  pricing: ["Pricing", "Stackon plans are coming soon. The agent itself is open source and free to use with your own providers.", ["install", "github"]],
  enterprise: ["Enterprise", "Enterprise plans are coming soon. Start a discussion on GitHub if you'd like to talk.", ["community", "home"]],
  changelog: ["Changelog", "Release notes for every Stackon version are published with each GitHub release.", ["releases", "home"]],
  press: ["Press", "A press kit is coming soon.", ["home"]],
  brand: ["Brand", "Brand guidelines and logo downloads are coming soon.", ["home"]],
  legal: ["Legal", "Stackon is open source under the MIT license and is based on OpenCode. Full terms and privacy information are coming soon.", ["github", "home"]],
  status: ["Status", "A public status page is coming soon.", ["home"]],
}

for (const [route, [title, body, buttons]] of Object.entries(pages)) {
  const html = `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${head
  .replace(/<title>[^<]*<\/title>/, `<title>${title} — Stackon</title>`)
  .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="https://stackon.ai/${route}" />\n  <meta name="robots" content="noindex" />`)
  .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${title} — Stackon" />`)
  .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="https://stackon.ai/${route}" />`)}
<body>
  ${header}

  <main id="content">
    <section class="hero">
      <h1 class="mono">${title.split(" · ")[0]}<span class="caret" aria-hidden="true"></span></h1>
      <p class="lede">${body}</p>
      <div class="actions">
        ${buttons.map((b) => actions[b]).join("\n        ")}
      </div>
    </section>
  </main>

  ${footer}
  <script src="/main.js" defer></script>
</body>
</html>
`
  const dir = path.join(site, route)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, "index.html"), html)
}
console.log(`wrote ${Object.keys(pages).length} stub pages`)
