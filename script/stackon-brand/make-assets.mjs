#!/usr/bin/env bun
// Renders Stackon favicons, PWA icons and the social card into script/stackon-brand/assets/ from the brand SVGs in
// site/assets/. The output is committed; rebrand-stackon.mjs copies it over upstream's Stackon assets.
// Re-run only when the brand artwork changes: bun script/stackon-brand/make-assets.mjs
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"

const root = path.resolve(import.meta.dirname, "../..")
// sharp is not a root dependency; borrow the copy Bun installed for the workspace.
const sharpDir = fs
  .readdirSync(path.join(root, "node_modules/.bun"))
  .filter((name) => name.startsWith("sharp@"))
  .sort()
  .at(-1)
if (!sharpDir) throw new Error("sharp not found in node_modules/.bun; run bun install")
const sharp = createRequire(import.meta.url)(path.join(root, "node_modules/.bun", sharpDir, "node_modules/sharp"))

const out = path.join(import.meta.dirname, "assets")
fs.mkdirSync(path.join(out, "favicon"), { recursive: true })
fs.mkdirSync(path.join(out, "images"), { recursive: true })

const BG = "#0A0A0A"
const markInner = fs
  .readFileSync(path.join(root, "site/assets/mark.svg"), "utf8")
  .replace(/^[\s\S]*?<svg[^>]*>/, "")
  .replace(/<\/svg>\s*$/, "")
const wordmarkPath = fs.readFileSync(path.join(root, "site/assets/stackon-wordmark-dark.svg"), "utf8").match(/<path d="([^"]+)"/)[1]

// App icon: the mark on a rounded dark tile.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="96" fill="${BG}"/>
  <g transform="translate(64 56) scale(12)">${markInner}</g>
</svg>
`
fs.writeFileSync(path.join(out, "favicon/favicon.svg"), icon)
fs.writeFileSync(path.join(out, "favicon/favicon-v3.svg"), icon)

const png = (size) => sharp(Buffer.from(icon), { density: 72 * (size / 512) * 4 }).resize(size, size).png().toBuffer()
const sizes = {
  "favicon-96x96.png": 96,
  "favicon-96x96-v3.png": 96,
  "apple-touch-icon.png": 180,
  "apple-touch-icon-v3.png": 180,
  "web-app-manifest-192x192.png": 192,
  "web-app-manifest-512x512.png": 512,
}
for (const [name, size] of Object.entries(sizes)) fs.writeFileSync(path.join(out, "favicon", name), await png(size))

// .ico holding PNG images (supported by every current browser and Windows).
const ico = async (list) => {
  const images = await Promise.all(list.map(png))
  const header = Buffer.alloc(6 + 16 * images.length)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach((img, i) => {
    const e = 6 + 16 * i
    header.writeUInt8(list[i] >= 256 ? 0 : list[i], e)
    header.writeUInt8(list[i] >= 256 ? 0 : list[i], e + 1)
    header.writeUInt16LE(1, e + 4)
    header.writeUInt16LE(32, e + 6)
    header.writeUInt32LE(img.length, e + 8)
    header.writeUInt32LE(offset, e + 12)
    offset += img.length
  })
  return Buffer.concat([header, ...images])
}
const favicon = await ico([16, 32, 48])
fs.writeFileSync(path.join(out, "favicon/favicon.ico"), favicon)
fs.writeFileSync(path.join(out, "favicon/favicon-v3.ico"), favicon)

// Social card, 1280×721 like upstream's: mark + wordmark centred on the brand background.
const card = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 721" width="1280" height="721">
  <rect width="1280" height="721" fill="${BG}"/>
  <g transform="translate(250 250) scale(7)">${markInner}</g>
  <svg x="500" y="300" width="560" height="120" viewBox="31 -750 3676 790"><path d="${wordmarkPath}" fill="#FAFAFA"/></svg>
  <text x="640" y="560" text-anchor="middle" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="34" fill="#8a8a8a">The open source AI coding agent</text>
</svg>
`
const share = await sharp(Buffer.from(card)).png().toBuffer()
fs.writeFileSync(path.join(out, "images/social-share.png"), share)
fs.writeFileSync(path.join(out, "images/social-share-black.png"), share)
console.log("stackon brand assets written to", path.relative(root, out))
