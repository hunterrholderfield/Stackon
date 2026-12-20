// Wraps page content in index.html's <head>, header, nav and footer, so every generated page matches the home page.
// Re-run the generators (make-pages.mjs, build-docs.mjs) after editing those parts of index.html.
import fs from "node:fs"
import path from "node:path"

export const site = path.resolve(import.meta.dirname, "..")
const home = fs.readFileSync(path.join(site, "index.html"), "utf8").replaceAll("\r\n", "\n")

const between = (start, end) => {
  const a = home.indexOf(start)
  const b = home.indexOf(end, a)
  if (a < 0 || b < 0) throw new Error(`index.html: cannot find ${start} … ${end}`)
  return home.slice(a, b + end.length)
}
// Pages live in subdirectories, so root-relative asset URLs must become absolute.
const absolute = (html) => html.replace(/(src|href)="(?!\/|#|https?:|mailto:)([^"]+)"/g, '$1="/$2"')
const head = absolute(between("<head>", "</head>"))
const header = absolute(between('<a class="skip"', "</header>"))
const footer = absolute(between('<footer class="footer">', '<div class="toast" role="status" aria-live="polite"></div>'))

export const escapeHtml = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")

/** Writes site/<route>/index.html. `main` is the page's <main> content. `head` and `scripts` add a section's own
 *  tags after the shared stylesheet and script; `skipTo` is the id the "Skip to content" link jumps to. */
export function writePage({ route, title, description, main, bodyClass, head: extraHead, scripts, skipTo }) {
  if (skipTo && !header.includes('href="#content"')) throw new Error("index.html: the skip link no longer points to #content")
  const url = `https://stackon.ai/${route}`
  const desc = escapeHtml(description ?? "")
  const html = `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${head
  .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)} — Stackon</title>`)
  .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${desc}" />`)
  .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`)
  .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${escapeHtml(title)} — Stackon" />`)
  .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${desc}" />`)
  .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`)
  .replace("</head>", extraHead ? `  ${extraHead}\n</head>` : "</head>")}
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
  ${skipTo ? header.replace('href="#content"', `href="#${skipTo}"`) : header}

  <main id="content">
${main}
  </main>

  ${footer}
  <script src="/main.js" defer></script>${scripts ? `\n  ${scripts}` : ""}
</body>
</html>
`
  const dir = path.join(site, route)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, "index.html"), html)
}

/** Writes site/sitemap.xml from every index.html under site/, using the same URLs as the pages' canonical links. */
export function writeSitemap() {
  const routes = []
  const walk = (dir, route) => {
    if (fs.existsSync(path.join(dir, "index.html"))) routes.push(route)
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isDirectory() && (route || !["assets", "tools"].includes(entry.name)))
        walk(path.join(dir, entry.name), route ? `${route}/${entry.name}` : entry.name)
    }
  }
  walk(site, "")
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map((r) => `  <url><loc>https://stackon.ai/${r}</loc></url>`).join("\n")}
</urlset>
`
  fs.writeFileSync(path.join(site, "sitemap.xml"), xml)
  return routes.length
}
