#!/usr/bin/env bun
// Renders Stackon favicons, PWA icons, the social card and the desktop app icons into script/stackon-brand/assets/ from
// the brand SVGs in site/assets/. The output is committed; rebrand-stackon.mjs copies it over upstream's assets.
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
// Desktop app icons: the whole matrix under packages/desktop/icons/<channel>, which rebrand-stackon.mjs fills from here.
// Every size is rendered from the vector, so no size carries the light edge a downscaled bitmap would have.
const desktop = path.join(out, "desktop")
fs.rmSync(desktop, { recursive: true, force: true })
// The mark's artwork spans x 4..28 and y 2..30.5 of its 32-unit box; centre that, not the box.
const mark = (scale) => `<g transform="translate(${512 - 16 * scale} ${512 - 16.25 * scale}) scale(${scale})">${markInner}</g>`
const art = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${body}</svg>`
const shapes = {
  // Rounded dark tile, like the favicon: Windows, Linux and the web app manifest.
  tile: art(`<rect width="1024" height="1024" rx="192" fill="${BG}"/>${mark(24)}`),
  // Full bleed: iOS and the macOS 26 Icon Composer layer, which the system masks itself.
  square: art(`<rect width="1024" height="1024" fill="${BG}"/>${mark(22)}`),
  round: art(`<circle cx="512" cy="512" r="512" fill="${BG}"/>${mark(21)}`),
  // Android adaptive foreground: only the middle 61% of the canvas is always visible.
  foreground: art(mark(19)),
  // macOS before 26: Apple's icon grid, an 824px rounded square inset 100px, with its drop shadow.
  mac: art(`<defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#000" flood-opacity="0.35"/></filter></defs>
  <rect x="100" y="100" width="824" height="824" rx="185" fill="${BG}" filter="url(#s)"/>
  <rect x="101.5" y="101.5" width="821" height="821" rx="183.5" fill="none" stroke="#fff" stroke-opacity="0.1" stroke-width="3"/>
  ${mark(19.3)}`),
}
const draw = (shape, size) =>
  sharp(Buffer.from(shapes[shape]), { density: Math.min(72 * (size / 1024) * 4, 288) })
    .resize(size, size)
    .png()
    .toBuffer()
const write = async (rel, data) => {
  const file = path.join(desktop, rel)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, await data)
}

const android = { mdpi: [48, 108], hdpi: [49, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] }
const pngs = {
  tile: {
    "32x32.png": 32,
    "64x64.png": 64,
    "128x128.png": 128,
    "128x128@2x.png": 256,
    "icon.png": 512,
    "StoreLogo.png": 50,
    ...Object.fromEntries([30, 44, 71, 89, 107, 142, 150, 284, 310].map((n) => [`Square${n}x${n}Logo.png`, n])),
    ...Object.fromEntries(Object.entries(android).map(([dpi, [n]]) => [`android/mipmap-${dpi}/ic_launcher.png`, n])),
  },
  round: Object.fromEntries(Object.entries(android).map(([dpi, [n]]) => [`android/mipmap-${dpi}/ic_launcher_round.png`, n])),
  foreground: Object.fromEntries(
    Object.entries(android).map(([dpi, [, n]]) => [`android/mipmap-${dpi}/ic_launcher_foreground.png`, n]),
  ),
  square: {
    "icon.icon/Assets/icon.png": 1024,
    "ios/AppIcon-512@2x.png": 1024,
    ...Object.fromEntries(
      [
        ["20x20@1x", 20], ["20x20@2x", 40], ["20x20@2x-1", 40], ["20x20@3x", 60],
        ["29x29@1x", 29], ["29x29@2x", 58], ["29x29@2x-1", 58], ["29x29@3x", 87],
        ["40x40@1x", 40], ["40x40@2x", 80], ["40x40@2x-1", 80], ["40x40@3x", 120],
        ["60x60@2x", 120], ["60x60@3x", 180], ["76x76@1x", 76], ["76x76@2x", 152], ["83.5x83.5@2x", 167],
      ].map(([name, n]) => [`ios/AppIcon-${name}.png`, n]),
    ),
  },
  // The Dock icon of an unpackaged build; the same image as the ICNS's 128x128@2x.
  mac: { "dock.png": 256 },
}
for (const [shape, files] of Object.entries(pngs))
  for (const [rel, size] of Object.entries(files)) await write(rel, draw(shape, size))
await write(
  "android/values/ic_launcher_background.xml",
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">${BG}</color>\n</resources>`,
)

const shapedIco = async (shape, list) => {
  const images = await Promise.all(list.map((size) => draw(shape, size)))
  const header = Buffer.alloc(6 + 16 * images.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  images.reduce((offset, img, i) => {
    const e = 6 + 16 * i
    header.writeUInt8(list[i] >= 256 ? 0 : list[i], e)
    header.writeUInt8(list[i] >= 256 ? 0 : list[i], e + 1)
    header.writeUInt16LE(1, e + 4)
    header.writeUInt16LE(32, e + 6)
    header.writeUInt32LE(img.length, e + 8)
    header.writeUInt32LE(offset, e + 12)
    return offset + img.length
  }, header.length)
  return Buffer.concat([header, ...images])
}
// Windows reads the 256px image for large icon views and the installer.
await write("icon.ico", shapedIco("tile", [16, 24, 32, 48, 64, 256]))

// ICNS, written by hand so it can be made on any OS. 16px and 32px use the old RGB + mask pair, which every macOS
// reads; the rest are PNG. An RGB channel here is stored as literal runs (control byte n means n + 1 raw bytes follow).
const icnsEntry = (type, data) => {
  const head = Buffer.alloc(8)
  head.write(type, 0, "latin1")
  head.writeUInt32BE(data.length + 8, 4)
  return Buffer.concat([head, data])
}
const literalRuns = (channel) =>
  Buffer.concat(
    Array.from({ length: Math.ceil(channel.length / 128) }, (_, i) => {
      const run = channel.subarray(i * 128, i * 128 + 128)
      return Buffer.concat([Buffer.from([run.length - 1]), run])
    }),
  )
const legacy = async (size, rgbType, maskType) => {
  const raw = await sharp(await draw("mac", size)).ensureAlpha().raw().toBuffer()
  const channel = (c) => Buffer.from(raw.filter((_, i) => i % 4 === c))
  return [
    icnsEntry(rgbType, Buffer.concat([0, 1, 2].map((c) => literalRuns(channel(c))))),
    icnsEntry(maskType, channel(3)),
  ]
}
const icnsBody = Buffer.concat([
  ...(await legacy(16, "is32", "s8mk")),
  ...(await legacy(32, "il32", "l8mk")),
  ...(await Promise.all(
    [
      ["ic11", 32], ["ic12", 64], ["ic07", 128], ["ic13", 256],
      ["ic08", 256], ["ic14", 512], ["ic09", 512], ["ic10", 1024],
    ].map(async ([type, size]) => icnsEntry(type, await draw("mac", size))),
  )),
])
await write("icon.icns", icnsEntry("icns", icnsBody))

console.log("stackon brand assets written to", path.relative(root, out))
