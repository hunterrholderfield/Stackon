#!/usr/bin/env node
// Rebrands this OpenCode fork as Stackon. Idempotent: safe to re-run after pulling upstream changes.
//
// Phase 1 (this script) changes what users see and what they type:
//   - display name "OpenCode" -> "Stackon" (UI, TUI, CLI help, desktop, locales, docs)
//   - CLI command `opencode` -> `stackon`, published platform packages -> @stackon/cli-*
//   - desktop app id / product name / URL scheme / update feed
//   - TUI logo + default "stackon" theme, desktop icons
//
// Deliberately NOT renamed (wire/storage compatibility, same approach as the HunterADE -> Stackon rename):
//   - internal workspace package scope @opencode/*, code identifiers (OpenCodeClient, ...)
//   - OPENCODE_* env vars, opencode.json / .opencode/ config paths, ~/.local/share/opencode data dirs
//   - third-party hosted services that remain OpenCode's: "OpenCode Zen", "OpenCode Go", opencode.ai API endpoints
import fs from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "..")
// The Stackon brand repo (desktop icons), checked out next to stackon-harness by default.
const brandRepo = process.env.STACKON_BRAND_DIR ?? path.resolve(root, "../../StackOn")
const stats = { files: 0, replacements: 0 }

// ---------------------------------------------------------------- 1. display name
const TEXT_EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".html", ".md", ".mdx", ".css", ".rs", ".toml", ".yml", ".yaml", ".xml", ".plist", ".txt", ".nsh", ".desktop"])
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "out", ".turbo", "target"])
const SKIP_PATHS = [
  "services/", // OpenCode's own hosted infra + website; stackon.ai replaces the site
  "site/", // Stackon's own site, written as Stackon; its OpenCode mentions are attribution
  "packages/ai/", // LLM library; its "OpenCode" is the OpenCode Zen provider, a third-party service
  "CHANGELOG.md",
  "LICENSE",
  "packages/app/src/voice/search.ts", // credits code ported from OpenCode's iOS app; history, not branding
  "packages/gui-plugins/src/browser/github-pr.test.ts", // parses real github.com/anomalyco/OpenCode URLs
  "packages/script/test/highlights.test.ts", // asserts on OpenCode's historical release notes
  "packages/app/e2e/utils/", // e2e fixture data; editing it trips upstream's lint:changed on pre-existing warnings
  "packages/merman/", // diagram renderer; "OpenCode" there is fixed-width layout fixture text
  "packages/sdk/test/contract-identity.test.ts", // lists the SDK's export keys, which keep the OpenCode identifier
  "packages/core/test/session-store.test.ts", // fixture title must match its "opencode" search
]
// "OpenCode" as a standalone word, not: an identifier part (OpenCodeClient), namespace access (OpenCode.opencode),
// an import/export binding, or the name of an OpenCode-hosted service.
const DISPLAY = /(?<![\w$@/.-])OpenCode(?![\w$])(?!\.[A-Za-z_$])(?!<)(?!\s+(?:Zen|Go|Console|Enterprise)\b)(?!'s\s+(?:Zen|Go)\b)/g
// Lines left untouched entirely:
//   - import/export bindings, destructuring (`const { OpenCode } = ...`), bare export-list entries (`  OpenCode,`)
//   - trademark / attribution notices, which must keep naming OpenCode and Anomaly accurately
const IDENTIFIER_LINE =
  /\b(?:import|export)\b[^\n]*\bOpenCode\b|\bas OpenCode\b|\{[^}]*\bOpenCode\b[^}]*\}\s*=|^\s*OpenCode,?\s*$|trademark|Anomaly/i

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (TEXT_EXT.has(path.extname(entry.name))) out.push(full)
  }
  return out
}

for (const file of walk(root)) {
  const rel = path.relative(root, file).replaceAll("\\", "/")
  if (rel === "script/rebrand-stackon.mjs" || SKIP_PATHS.some((p) => rel.startsWith(p) || rel.endsWith(p))) continue
  const src = fs.readFileSync(file, "utf8")
  if (!src.includes("OpenCode")) continue
  let count = 0
  const next = src
    .split("\n")
    .map((line) => {
      if (IDENTIFIER_LINE.test(line)) return line
      return line.replace(DISPLAY, () => (count++, "Stackon")).replace(/\b([Aa])n Stackon\b/g, "$1 Stackon")
    })
    .join("\n")
  if (count) {
    fs.writeFileSync(file, next)
    stats.files++
    stats.replacements += count
  }
}

// ---------------------------------------------------------------- 2. exact edits
function edit(rel, pairs) {
  const file = path.join(root, rel)
  let src = fs.readFileSync(file, "utf8")
  const eol = src.includes("\r\n") ? "\r\n" : "\n"
  for (const [from, to] of pairs.map((p) => p.map((s) => s.replaceAll("\n", eol)))) {
    if (to !== "" && src.includes(to)) continue // already applied (also covers `to` that contains `from`)
    if (src.includes(from)) {
      src = src.replaceAll(from, to)
      continue
    }
    if (to === "") continue // removal already applied
    throw new Error(`${rel}: expected to find ${JSON.stringify(from)}`)
    src = src.replaceAll(from, to)
  }
  fs.writeFileSync(file, src)
}

// CLI command name. The user-facing command becomes `stackon` (with `opencode` kept as an alias); the compiled
// binary file keeps its name because the desktop bundle, installer and updater locate it by that name.
// pack.ts already supports command !== binary (it records `opencodeSourceBinary`).
edit("packages/cli/script/build.ts", [[`OPENCODE_CLI_NAME: "'opencode'"`, `OPENCODE_CLI_NAME: "'stackon'"`]])
edit("packages/cli/script/pack.ts", [
  ['  command: "opencode",\n  legacyCommand: "opencode2",', '  command: "stackon",\n  legacyCommand: "opencode",'],
])
edit("packages/cli/src/commands/commands.ts", [[': "opencode", {', ': "stackon", {']])
{
  const pkgFile = path.join(root, "packages/cli/package.json")
  const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"))
  pkg.bin = { stackon: "./bin/opencode.cjs", ...pkg.bin }
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + "\n")
}
// Self-update must never pull OpenCode releases over a Stackon install. Until stackon.ai serves this feed,
// `stackon upgrade` fails with "Could not check for Stackon updates" instead of installing something else.
edit("packages/cli/src/services/updater.ts", [["https://opencode.ai/update/api/", "https://stackon.ai/update/api/"]])
// curl installs: `curl -fsSL https://stackon.ai/install | bash` puts the binary at ~/.stackon/bin/stackon. The updater
// detects that path as the "curl" method and upgrades by re-running Stackon's installer, never OpenCode's.
edit("packages/cli/src/services/updater.ts", [
  [
    '    ".opencode",\n    "bin",\n    process.platform === "win32" ? "opencode.exe" : "opencode",',
    '    ".stackon",\n    "bin",\n    process.platform === "win32" ? "stackon.exe" : "stackon",',
  ],
  ['"https://opencode.ai/v2/install"', '"https://stackon.ai/install"'],
  ['displayCommand: ["opencode", "upgrade", version', 'displayCommand: ["stackon", "upgrade", version'],
])
edit("packages/cli/src/services/retained-image.ts", [
  ['path.resolve(home, ".opencode", "bin", "opencode.exe")', 'path.resolve(home, ".stackon", "bin", "stackon.exe")'],
])
edit("packages/cli/src/commands/handlers/uninstall.ts", [
  ['line.includes(".opencode/bin")', 'line.includes(".stackon/bin")'],
  ['line.trim() === "# opencode"', 'line.trim() === "# stackon"'],
])
edit("packages/cli/test/updater-install.test.ts", [
  ['"https://opencode.ai/v2/install"]', '"https://stackon.ai/install"]'],
  ['path.join(home, ".opencode", "bin", "opencode.exe")', 'path.join(home, ".stackon", "bin", "stackon.exe")'],
  ['path.join(realHome, ".opencode", "bin", "opencode")', 'path.join(realHome, ".stackon", "bin", "stackon")'],
])
edit("packages/cli/test/retained-image.test.ts", [
  ['[path.join(home, ".opencode", "bin", "opencode.exe"), true]', '[path.join(home, ".stackon", "bin", "stackon.exe"), true]'],
])

// Command hints shown to users ("run opencode upgrade again") name the new command. Source files only;
// scripts and package.json keep invoking the binary by its file name.
const SUBCOMMAND =
  /(?<![\w@/.-])opencode (?=(?:upgrade|update|uninstall|auth|run|serve|pair|service|models|mcp|agent|login|logout|acp|api|web|session|export|import|github|stats|debug|plugin|machine)\b)/g
for (const dir of ["packages/cli/src", "packages/tui/src", "packages/app/src", "packages/desktop/src", "packages/core/src", "packages/server/src"]) {
  for (const file of walk(path.join(root, dir)).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f))) {
    const src = fs.readFileSync(file, "utf8")
    const next = src.replace(SUBCOMMAND, "stackon ")
    if (next !== src) fs.writeFileSync(file, next)
  }
}
// The bundled agent skill tells the model which CLI commands to run; curl installs only ship `stackon`.
// Its test asserts the `stackon api ...` hint that codemode/fetch.ts now produces.
for (const rel of ["packages/core/src/plugin/skill/opencode.md", "packages/core/test/tool-execute.test.ts", "packages/server/test/process.test.ts"]) {
  const file = path.join(root, rel)
  const src = fs.readFileSync(file, "utf8")
  const next = src.replace(SUBCOMMAND, "stackon ")
  if (next !== src) fs.writeFileSync(file, next)
}
// The shareable `stackon stats` card is signed with the product URL.
edit("packages/cli/src/commands/handlers/stats.ts", [['style("opencode.ai", "2", options.color)', 'style("stackon.ai", "2", options.color)']])
// CLI tests assert the rendered help/usage text and the update URL; they follow the new names.
for (const file of walk(path.join(root, "packages/cli/test")).filter((f) => /\.tsx?$/.test(f))) {
  const src = fs.readFileSync(file, "utf8")
  const next = src
    .replace(SUBCOMMAND, "stackon ")
    .replaceAll("https://opencode.ai/update/api/", "https://stackon.ai/update/api/")
    .replaceAll("all projects\\n\\nopencode.ai", "all projects\\n\\nstackon.ai")
    .replaceAll('"opencode <subcommand>', '"stackon <subcommand>')
  if (next !== src) fs.writeFileSync(file, next)
}

// Desktop identity. The update feed MUST move off opencode.ai, or installed Stackon apps would auto-update to OpenCode.
for (const rel of walk(path.join(root, "packages/desktop")).map((f) => path.relative(root, f))) {
  const file = path.join(root, rel)
  const src = fs.readFileSync(file, "utf8")
  const next = src
    .replaceAll("ai.opencode.desktop", "ai.stackon.desktop")
    .replaceAll("AI.OpenCode.Desktop", "AI.Stackon.Desktop")
    .replaceAll("ai.opencode %U", "ai.stackon %U")
    .replaceAll("https://opencode.ai/update/api/${feed}/desktop/opencode/", "https://stackon.ai/update/api/${feed}/desktop/stackon/")
    .replaceAll('schemes: ["opencode"]', 'schemes: ["stackon"]')
    .replaceAll('packageName: "opencode"', 'packageName: "stackon"')
  if (next !== src) fs.writeFileSync(file, next)
}
for (const dir of ["packages/desktop/resources/linux", "packages/desktop/resources/windows"]) {
  const abs = path.join(root, dir)
  if (!fs.existsSync(abs)) continue
  for (const name of fs.readdirSync(abs).filter((n) => n.includes("ai.opencode.desktop")))
    fs.renameSync(path.join(abs, name), path.join(abs, name.replaceAll("ai.opencode.desktop", "ai.stackon.desktop")))
}
// Desktop publisher metadata: Stackon publishes this build, so it must not claim Anomaly as the developer.
edit("packages/desktop/script/copy-metainfo.ts", [
  ['<developer id="ly.anoma">\n    <name>Anomaly Innovations Inc.</name>', '<developer id="ai.stackon">\n    <name>Stackon</name>'],
  ['<url type="homepage">https://opencode.ai</url>', '<url type="homepage">https://stackon.ai</url>'],
  [
    '  <screenshots>\n    <screenshot type="default">\n      <image>https://raw.githubusercontent.com/anomalyco/opencode/b75d4d1c5ec449585d515c756fc81f080a157a9a/packages/web/src/assets/lander/screenshot.png</image>\n    </screenshot>\n  </screenshots>\n',
    "",
  ],
])
edit("packages/desktop/package.json", [
  ['"homepage": "https://opencode.ai"', '"homepage": "https://stackon.ai"'],
  ['"email": "hello@opencode.ai"', '"email": "hello@stackon.ai"'],
])

// Deep links: register stackon:// and keep accepting legacy opencode:// links.
edit("packages/desktop/src/main/lifecycle/environment.ts", [
  ['app.setAsDefaultProtocolClient("opencode")', 'app.setAsDefaultProtocolClient("stackon")'],
])
edit("packages/desktop/src/main/lifecycle/launch-links.ts", [
  ['arg.startsWith("opencode://")', '(arg.startsWith("stackon://") || arg.startsWith("opencode://"))'],
])
edit("packages/app/src/shell/deep-links/machine.ts", [
  ['if (url.protocol !== "opencode:") return', 'if (url.protocol !== "stackon:" && url.protocol !== "opencode:") return'],
])

// TUI logo: "stack" (muted) + "on" (bold), mirroring the Stackon wordmark.
fs.writeFileSync(
  path.join(root, "packages/tui/src/logo.ts"),
  `// Block glyphs: "_" = shaded cell, "^" = shaded upper half, "~" = shadow lower edge (see component/logo.tsx).
const glyphs: Record<string, string[]> = {
  s: ["    ", "█▀▀▀", "▀▀▀█", "▀▀▀▀"],
  t: [" ▄  ", "▀█▀▀", " █__", " ▀▀▀"],
  a: ["    ", "▀▀▀█", "█▀▀█", "▀▀▀▀"],
  c: ["    ", "█▀▀▀", "█___", "▀▀▀▀"],
  k: ["▄   ", "█_▄▀", "█▀▄_", "▀~~▀"],
  o: ["    ", "█▀▀█", "█__█", "▀▀▀▀"],
  n: ["    ", "█▀▀▄", "█__█", "▀~~▀"],
}

const word = (text: string) => [0, 1, 2, 3].map((row) => Array.from(text, (ch) => glyphs[ch][row]).join(" "))

export const logo = {
  left: word("stack"),
  right: word("on"),
}

export const go = {
  left: ["    ", "█▀▀▀", "█_^█", "▀▀▀▀"],
  right: ["    ", "█▀▀█", "█__█", "▀▀▀▀"],
}
`,
)

// TUI theme: "stackon" (brand orange accent on #0A0A0A), and make it the default.
{
  const dir = path.join(root, "packages/tui/src/theme/assets/v2")
  const theme = JSON.parse(fs.readFileSync(path.join(dir, "opencode.json"), "utf8"))
  theme.dark.hue.gray["900"] = "#0a0a0a"
  theme.dark.hue.gray["800"] = "#111111"
  theme.dark.hue.gray["700"] = "#1a1a1a"
  theme.dark.hue.stackon = {
    "100": "#fdf3ee", "200": "#c4a090", "300": "#8f786d", "400": "#e07a4f",
    "500": "#a85a3a", "600": "#4a2c20", "700": "#2e1c15", "800": "#1b110d", "900": "#0e0907",
  }
  theme.light.hue.stackon = {
    "100": "#2b1a12", "200": "#7a5c4e", "300": "#b08f80", "400": "#c9643a",
    "500": "#f0c4ae", "600": "#f7dccf", "700": "#fcefe8", "800": "#fdf7f3", "900": "#fffcfa",
  }
  for (const mode of [theme.dark, theme.light]) {
    mode.hue.accent = "$hue.stackon"
    mode.hue.interactive = "$hue.stackon"
  }
  fs.writeFileSync(path.join(dir, "stackon.json"), JSON.stringify(theme, null, 2) + "\n")
}
edit("packages/tui/src/theme/index.ts", [
  [
    'import opencode from "./assets/v2/opencode.json" with { type: "json" }',
    'import opencode from "./assets/v2/opencode.json" with { type: "json" }\nimport stackon from "./assets/v2/stackon.json" with { type: "json" }',
  ],
  [
    "let opencodeClassicTheme: BothModes | undefined\n",
    "let opencodeClassicTheme: BothModes | undefined\nlet stackonTheme: BothModes | undefined\n\n/** The default Stackon theme: the default design with the Stackon brand accent. */\nexport function getStackonTheme() {\n  stackonTheme ??= parseThemeDocument(stackon, \"stackon\") as BothModes\n  return stackonTheme\n}\n",
  ],
  ['    opencode: getOpenCodeTheme(),\n', '    stackon: getStackonTheme(),\n    opencode: getOpenCodeTheme(),\n'],
  ["themes.system ?? themes.opencode,", "themes.system ?? themes.stackon,"],
])
edit("packages/tui/src/context/theme.tsx", [
  ['active: "opencode",', 'active: "stackon",'],
  ['config.theme?.name || "opencode"', 'config.theme?.name || "stackon"'],
  ['const theme = name || "opencode"', 'const theme = name || "stackon"'],
  ['.catch(() => setStore("active", "opencode"))', '.catch(() => setStore("active", "stackon"))'],
  ['sources[active] ? active : "opencode"', 'sources[active] ? active : "stackon"'],
  ['if (name === "opencode") throw error', 'if (name === "stackon") throw error'],
  ['setStore("active", "opencode")\n        return loadTheme(sources.opencode, "opencode",', 'setStore("active", "stackon")\n        return loadTheme(sources.stackon, "stackon",'],
])

// Tests that pin the default theme follow it to "stackon".
edit("packages/tui/test/cli/tui/theme-mode.test.tsx", [
  ['expect(themes?.selected).toBe("opencode")', 'expect(themes?.selected).toBe("stackon")'],
])
edit("packages/tui/test/context/theme.test.tsx", [
  ['import { getOpenCodeTheme, getOpenCodeClassicTheme } from "../../src/theme"', 'import { getOpenCodeTheme, getOpenCodeClassicTheme, getStackonTheme } from "../../src/theme"'],
  ['const opencodeLight = resolveThemeDocument(getOpenCodeTheme(), "light")', 'const opencodeLight = resolveThemeDocument(getStackonTheme(), "light")'],
  ['expect(themes.selected).toBe("opencode")', 'expect(themes.selected).toBe("stackon")'],
])

// Desktop icons from the Stackon brand repo (same Tauri-style icon matrix).
{
  const from = path.join(brandRepo, "desktop/src-tauri/icons")
  if (fs.existsSync(from)) {
    for (const channel of ["prod", "beta", "dev"]) {
      const to = path.join(root, "packages/desktop/icons", channel)
      for (const name of fs.readdirSync(from)) {
        const src = path.join(from, name)
        if (fs.statSync(src).isFile() && fs.existsSync(path.join(to, name))) fs.copyFileSync(src, path.join(to, name))
      }
    }
  } else console.warn(`! brand icons not found at ${from}; set STACKON_BRAND_DIR`)
}

console.log(`display name: ${stats.replacements} replacements in ${stats.files} files`)
console.log("rebrand complete")
