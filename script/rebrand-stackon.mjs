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
const TEXT_EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".html", ".md", ".mdx", ".css", ".rs", ".toml", ".yml", ".yaml", ".xml", ".plist", ".txt", ".nsh", ".desktop", ".webmanifest"])
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "out", ".turbo", "target"])
const SKIP_PATHS = [
  "services/", // OpenCode's own hosted infra + website; stackon.ai replaces the site
  "site/", // Stackon's own site, written as Stackon; its OpenCode mentions are attribution
  "NEXT-STEPS.md", // Stackon's own handoff notes; "OpenCode" there means upstream
  "docs/", // Stackon's own design docs; "OpenCode" there means upstream
  "packages/ai/", // LLM library; its "OpenCode" is the OpenCode Zen provider, a third-party service
  "packages/core/src/plugin/provider/opencode.ts", // connector for OpenCode's hosted Zen/Go/Console/web search
  "packages/core/test/plugin/provider-opencode.test.ts", // its tests assert that connector's OpenCode messages
  "packages/data/", // OpenCode's hosted model-rankings site (OpenCode Data), not part of Stackon
  "CHANGELOG.md",
  "LICENSE",
  "packages/app/src/voice/search.ts", // credits code ported from OpenCode's iOS app; history, not branding
  "packages/gui-plugins/src/browser/github-pr.test.ts", // parses real github.com/anomalyco/OpenCode URLs
  "packages/script/test/highlights.test.ts", // asserts on OpenCode's historical release notes
  "packages/app/e2e/utils/", // e2e fixture data; editing it trips upstream's lint:changed on pre-existing warnings
  "packages/merman/", // diagram renderer; "OpenCode" there is fixed-width layout fixture text
  "packages/sdk/test/contract-identity.test.ts", // lists the SDK's export keys, which keep the OpenCode identifier
  "packages/app/src/settings/search-results.test.ts", // fixture project named OpenCode, searched as "opencode"
  "packages/core/test/session-store.test.ts", // fixture title must match its "opencode" search
]
// "OpenCode" as a standalone word, not: an identifier part (OpenCodeClient), namespace access (OpenCode.opencode),
// an import/export binding, or the name of an OpenCode-hosted service (Zen, Go, Console, its free models, and Go plan
// names filled in from a variable: `OpenCode ${plan}`).
// Also matched: text before a closing tag (\`OpenCode</title>\`; \`OpenCode<T>\` generics are not), Hebrew prefixes
// joined by a hyphen (\`ל-OpenCode\`), and names wrapped in escaped bidi isolates (\`\u2068OpenCode\u2069\`).
const DISPLAY =
  /(?:(?<![\w$@/.\\-])|(?<=\\u2068)|(?<=[\u0590-\u05FF]-))OpenCode(?![\w$])(?!\.[A-Za-z_$])(?!<(?!\/))(?!\s+(?:Zen|Go|Console|Enterprise|Free)\b)(?!\s+\$\{(?:plan|product|GoRefusal)\b)(?!'s\s+(?:Zen|Go|workspace)\b)/g
// Lines left untouched entirely:
//   - import/export bindings, destructuring (`const { OpenCode } = ...`), bare export-list entries (`  OpenCode,`)
//   - trademark / attribution notices, which must keep naming OpenCode and Anomaly accurately
const IDENTIFIER_LINE =
  /\b(?:import|export)\b[^\n]*\bOpenCode\b|(?<!such )\bas OpenCode\b|\{[^}]*\bOpenCode\b[^}]*\}\s*=|^\s*OpenCode,?\s*$|X-BILLING-INVOKE-ORIGIN/
const NOTICE_LINE = /trademark|Anomaly/i
// i18n keys whose copy names OpenCode's hosted service (sign-in, Console keys, its free models), which stays
// "OpenCode". A key with its value on the next line also protects that line.
const SERVICE_KEY =
  /"(?:provider\.connect\.(?:opencode|console)\.[\w.]+|dialog\.model\.unpaid\.[\w.]+|command\.provider\.connect\.description)"\s*:/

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
    .map((line, i, lines) => {
      if (IDENTIFIER_LINE.test(line) || NOTICE_LINE.test(line) || SERVICE_KEY.test(line)) return line
      if (i > 0 && SERVICE_KEY.test(lines[i - 1]) && /:\s*\r?$/.test(lines[i - 1])) return line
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
  if (!fs.existsSync(file)) { console.error(`GONE ${rel}`); return }
  let src = fs.readFileSync(file, "utf8")
  const eol = src.includes("\r\n") ? "\r\n" : "\n"
  for (const [from, to] of pairs.map((p) => p.map((s) => s.replaceAll("\n", eol)))) {
    if (to !== "" && src.includes(to)) continue // already applied (also covers `to` that contains `from`)
    if (src.includes(from)) {
      src = src.replaceAll(from, to)
      continue
    }
    if (to === "") continue // removal already applied
    { console.error(`MISSING ${rel}: ${JSON.stringify(from)}`); continue }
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
// Provider User-Agent. OpenCode Zen gates its free tier on the client version in `opencode/<channel>/<version>/<name>`,
// and Stackon's own version (0.x) is below that gate, so every free-model request failed with "OpenCode 1.18.0 or
// newer is required". The version slot reports the upstream OpenCode version this code is built from (read from
// packages/core/package.json, which upstream merges keep current), and `stackon/<version>` follows so providers can
// tell it's Stackon. CI's "Rebrand is up to date" check fails if the generated constant drifts.
{
  const upstream = JSON.parse(fs.readFileSync(path.join(root, "packages/core/package.json"), "utf8")).version
  const file = path.join(root, "packages/core/src/stackon-upstream.ts")
  const next =
    "// Generated by script/rebrand-stackon.mjs from packages/core/package.json. Do not edit.\n" +
    "// The upstream version this Stackon build is based on; App.useragent reports it to providers.\n" +
    `export const upstreamVersion = ${JSON.stringify(upstream)}\n`
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n") : undefined
  if (current !== next) fs.writeFileSync(file, next)
}
edit("packages/core/src/app.ts", [
  [
    'import { makeGlobalNode } from "@opencode/util/effect/app-node"\n',
    'import { makeGlobalNode } from "@opencode/util/effect/app-node"\nimport { upstreamVersion } from "./stackon-upstream.js"\n',
  ],
  [
    "  return `opencode/${app.channel}/${app.version}/${app.name}`",
    "  return `opencode/${app.channel}/${upstreamVersion}/${app.name} stackon/${app.version}`",
  ],
])
edit("packages/core/test/app.test.ts", [
  [
    'import { App } from "@opencode/core/app"\n',
    'import { App } from "@opencode/core/app"\nimport { upstreamVersion } from "@opencode/core/stackon-upstream"\n',
  ],
  [
    'test("formats app metadata as a user agent", () => {\n  expect(App.useragent(App.make({ name: "sdk", version: "1.2.3", channel: "beta" }))).toBe("opencode/beta/1.2.3/sdk")',
    'test("formats app metadata as a user agent with the upstream base version", () => {\n  expect(App.useragent(App.make({ name: "sdk", version: "1.2.3", channel: "beta" }))).toBe(\n    `opencode/beta/${upstreamVersion}/sdk stackon/1.2.3`,\n  )',
  ],
])
edit("packages/core/test/plugin/provider-opencode.test.ts", [
  [
    'import { App } from "@opencode/core/app"\n',
    'import { App } from "@opencode/core/app"\nimport { upstreamVersion } from "@opencode/core/stackon-upstream"\n',
  ],
  [
    'expect(agents).toEqual(requests.map(() => "opencode/beta/1.2.3/test"))',
    "expect(agents).toEqual(requests.map(() => `opencode/beta/${upstreamVersion}/test stackon/1.2.3`))",
  ],
])
// Links that took users to OpenCode instead of Stackon: the Help menu, Send feedback, Settings > About, docs pages,
// the error page, notification icons and What's new. OpenCode's hosted services (its Console, Go and Zen links) and
// protocol identifiers (schema $id URLs, the MCP OAuth client document, models.dev, provider attribution headers)
// keep their opencode.ai URLs on purpose.
{
  const repo = "https://github.com/hunterrholderfield/Stackon"
  const feedback = `${repo}/discussions`
  const bugReport = `${repo}/issues/new?template=bug-report.yml`
  edit("packages/app/src/shell/commands/desktop-menu.ts", [
    ['href: "https://opencode.ai/docs"', 'href: "https://stackon.ai/docs"'],
    ['href: "https://discord.com/invite/opencode"', `href: "${feedback}"`],
    [
      'href: "https://github.com/anomalyco/opencode/issues/new?template=feature_request.yml"',
      `href: "${repo}/issues/new?template=feature-request.yml"`,
    ],
    ['href: "https://github.com/anomalyco/opencode/issues/new?template=bug_report.yml"', `href: "${bugReport}"`],
  ])
  edit("packages/tui/src/app.tsx", [['openUrl("https://opencode.ai/docs")', 'openUrl("https://stackon.ai/docs")']])
  edit("packages/tui/src/component/error-component.tsx", [
    ['"https://github.com/anomalyco/opencode/issues/new?template=bug-report.yml"', `"${bugReport}"`],
  ])
  edit("packages/app/src/settings/about/about.tsx", [
    ['href="https://github.com/anomalyco/opencode/graphs/contributors"', `href="${repo}/graphs/contributors"`],
    ['<ExternalLink href="https://opencode.ai">', '<ExternalLink href="https://stackon.ai">'],
  ])
  edit("packages/app/src/settings/about/contributors.ts", [
    ['"https://api.github.com/repos/anomalyco/opencode/contributors', '"https://api.github.com/repos/hunterrholderfield/Stackon/contributors'],
  ])
  for (const rel of [
    "packages/app/src/home/projects/controller.tsx",
    "packages/app/src/settings/general/general.tsx",
    "packages/app/src/shell/titlebar/titlebar.tsx",
  ])
    edit(rel, [['"https://opencode.ai/desktop-feedback"', `"${feedback}"`]])
  // The crash page asks for a report: send it to Stackon's issues, with GitHub's icon instead of Discord's.
  edit("packages/app/src/shell/errors/error.tsx", [
    ['platform.openExternal("https://opencode.ai/desktop-feedback")', `platform.openExternal("${bugReport}")`],
    ['<Icon name="discord" class="text-text-interactive-base" />', '<Icon name="github" class="text-text-interactive-base" />'],
  ])
  for (const rel of [
    "packages/app/src/settings/providers/extensions.tsx",
    "packages/app/src/settings/workspaces/project-extensions.tsx",
  ])
    edit(rel, [['href="https://opencode.ai/docs/skills"', 'href="https://stackon.ai/docs/skills"']])
  edit("packages/app/src/settings/appearance/appearance.tsx", [
    ['href="https://opencode.ai/docs/themes"', 'href="https://stackon.ai/docs/themes"'],
  ])
  for (const rel of ["packages/desktop/src/renderer/platform/notifications.ts", "packages/app/src/runtime/platform/web.ts"])
    edit(rel, [['icon: "https://opencode.ai/favicon-96x96-v3.png"', 'icon: "https://stackon.ai/favicon-96x96.png"']])
  // The web-fetch tool's User-Agent tells site owners who is fetching; its contact URL must be Stackon's.
  for (const rel of ["packages/core/src/tool/plugin/webfetch.ts", "packages/core/test/tool-webfetch.test.ts"])
    edit(rel, [["Stackon-User/1.0; +https://opencode.ai", "Stackon-User/1.0; +https://stackon.ai"]])
  // What's new after an update reads release highlights; OpenCode's would describe another product.
  edit("packages/gui-plugins/src/updater/whats-new.tsx", [
    ['const CHANGELOG_URL = "https://opencode.ai/changelog.json"', 'const CHANGELOG_URL = "https://stackon.ai/changelog.json"'],
  ])
  edit(".github/ISSUE_TEMPLATE/config.yml", [
    ["url: https://discord.gg/opencode", `url: ${feedback}`],
    ["Discord Community", "GitHub Discussions"],
  ])
  // Copy: English names stackon.ai and GitHub; translations that said opencode.ai or Discord are dropped so every
  // locale falls back to the English text (locales are Partial, and the app falls back to English per key).
  const i18n = path.join(root, "packages/app/src/runtime/i18n")
  for (const name of fs.readdirSync(i18n).filter((name) => name.endsWith(".ts"))) {
    const file = path.join(i18n, name)
    const src = fs.readFileSync(file, "utf8")
    const next =
      name === "en.ts"
        ? src
            .replace(/("settings\.about\.website":\s*)"www\.opencode\.ai"/, '$1"stackon.ai"')
            .replace(/("error\.page\.report\.discord":\s*)"on Discord"/, '$1"on GitHub"')
        : src.replace(/^[ \t]*"(?:settings\.about\.website|error\.page\.report\.discord)":[^\n]*\n/gm, "")
    if (next !== src) fs.writeFileSync(file, next)
  }
}
// Remote projects over SSH and WSL install the CLI on the other machine and require its version to match the desktop.
// Upstream installs OpenCode there (its install script, npm packages, ~/.opencode/bin/opencode), which has no release
// with Stackon's version, so remote projects could never start. Install Stackon instead: stackon.ai/install for
// managed installs, and the GitHub release archives (a single `stackon` binary at the archive root) for private ones.
// The service registration files keep their path: the CLI writes them under its internal app name, `opencode`.
{
  const releases = "https://github.com/hunterrholderfield/Stackon/releases/download"
  const discover = [
    'if [ -z "$cli" ] && [ -x "$HOME/.opencode/bin/opencode" ]; then cli="$HOME/.opencode/bin/opencode"; fi',
    'if [ -z "$cli" ] && [ -x "$HOME/.stackon/bin/stackon" ]; then cli="$HOME/.stackon/bin/stackon"; fi',
  ]
  const installer = [
    "curl -fsSL https://raw.githubusercontent.com/anomalyco/opencode/v2/install | bash -s --",
    "curl -fsSL https://stackon.ai/install | bash -s --",
  ]
  edit("packages/gui-plugins/src/ssh/remote-cli.ts", [
    ['"$(command -v opencode || true)"', '"$(command -v stackon || true)"'],
    discover,
    ["${quote(options.cache.prefix)}*/opencode; do", "${quote(options.cache.prefix)}*/stackon; do"],
    [
      "return `https://registry.npmjs.org/@opencode/cli-${target}/-/cli-${target}-${requireVersion(version)}.tgz`",
      `return \`${releases}/v\${requireVersion(version)}/stackon-\${target}.tar.gz\``,
    ],
    installer,
    [`\${verifyScript('"$HOME/.opencode/bin/opencode"', version)}`, `\${verifyScript('"$HOME/.stackon/bin/stackon"', version)}`],
    ['${input.directory ?? ".opencode/bin"}/opencode', '${input.directory ?? ".stackon/bin"}/stackon'],
    ['chmod 755 "$stage/package/bin/opencode"', 'chmod 755 "$stage/stackon"'],
    [`\${verifyScript('"$stage/package/bin/opencode"', version)}`, `\${verifyScript('"$stage/stackon"', version)}`],
    ['mv "$stage/package/bin/opencode" "$destination"', 'mv "$stage/stackon" "$destination"'],
  ])
  edit("packages/gui-plugins/src/ssh/bootstrap.ts", [
    ['cache: { directory: ".opencode/desktop-ssh", prefix: "0.0.0-beta-" }', 'cache: { directory: ".stackon/desktop-ssh", prefix: "0.0.0-beta-" }'],
    ["return `$HOME/.opencode/desktop-ssh/${RemoteCli.requireVersion(version)}/opencode`", "return `$HOME/.stackon/desktop-ssh/${RemoteCli.requireVersion(version)}/stackon`"],
    ["directory: `.opencode/desktop-ssh/${version}`", "directory: `.stackon/desktop-ssh/${version}`"],
  ])
  edit("packages/gui-plugins/src/ssh/bootstrap.test.ts", [
    [
      '"https://registry.npmjs.org/@opencode/cli-linux-x64-baseline-musl/-/cli-linux-x64-baseline-musl-2.0.0-beta.1.tgz",',
      `"${releases}/v2.0.0-beta.1/stackon-linux-x64-baseline-musl.tar.gz",`,
    ],
  ])
  edit("packages/gui-plugins/src/wsl/remote-cli.ts", [
    discover,
    installer,
    ['test "$("$HOME/.opencode/bin/opencode" --version', 'test "$("$HOME/.stackon/bin/stackon" --version'],
  ])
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
for (const rel of [
  "packages/core/src/plugin/skill/opencode.md",
  "packages/core/test/tool-execute.test.ts",
  // These assert the `stackon service ...` hints in session/to-session-error.ts.
  "packages/core/test/session-error.test.ts",
  "packages/core/test/session-runner-retry.test.ts",
  "packages/server/test/process.test.ts",
]) {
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

// Linux: the hidden legacy desktop entry must point at the installed binary (/opt/<productName>/<executable>).
edit("packages/desktop/resources/linux/opencode-desktop.desktop", [["Exec=/opt/OpenCode/", "Exec=/opt/Stackon/"]])
edit("packages/desktop/electron-builder.config.test.ts", [["Exec=/opt/OpenCode/ai.stackon", "Exec=/opt/Stackon/ai.stackon"]])
// Skipped by the display pass because the line also holds `export const`.
edit("packages/cli/script/build.ts", [["are not bundled in OpenCode", "are not bundled in Stackon"]])

// ---------------------------------------------------------------- 3. GUI logo, wordmark, favicons
// Pixel "stackon" in the GUI logo's 6-unit grid (234×42 viewBox, letters 24 wide on a 30 pitch, body y 6..36,
// ascenders from y 0). "stack" uses the base icon colour and "on" the strong one, like the TUI logo. Each glyph is a
// stem plus a "weak" counter shadow, in letter-local coordinates using only absolute M/H/V/Z commands.
// Seven letters are centred in the 234-wide box (x 15..219), so the new-session wordmark animation keeps its
// coordinate system; its lodger moves from the last letter of "opencode" (the e at x 210) to the n at x 195.
const GLYPHS = {
  s: { weak: "M0 24H18V30H0Z", stem: "M0 6H24V12H6V18H24V36H0V30H18V24H0V6Z" },
  t: { weak: "M12 18H24V30H12Z", stem: "M6 0H12V6H24V12H12V30H24V36H6V12H0V6H6V0Z" },
  a: { weak: "M6 24H18V30H6Z", stem: "M0 6H24V36H0V18H18V12H0V6ZM18 24H6V30H18V24Z" },
  c: { weak: "M24 30H6V18H24V30Z", stem: "M24 12H6V30H24V36H0V6H24V12Z" },
  k: {
    weak: "M6 24H12V30H18V36H6Z",
    stem: "M0 0H6V36H0ZM18 6H24V12H18ZM12 12H18V18H12ZM6 18H12V24H6ZM12 24H18V30H12ZM18 30H24V36H18Z",
  },
  o: { weak: "M18 30H6V18H18V30Z", stem: "M18 12H6V30H18V12ZM24 36H0V6H24V36Z" },
  n: { weak: "M18 36H6V18H18V36Z", stem: "M18 12H6V36H0V6H18V12ZM24 36H18V12H24V36Z" },
}
const WORD_X = 15
const shiftPath = (d, dx) =>
  d.replace(/([MH])(-?[\d.]+)/g, (_, cmd, x) => `${cmd}${Number(x) + dx}`)
const LETTERS = Array.from("stackon", (ch, i) => ({
  x: WORD_X + 30 * i,
  cx: WORD_X + 30 * i + 12,
  weak: shiftPath(GLYPHS[ch].weak, WORD_X + 30 * i),
  stem: shiftPath(GLYPHS[ch].stem, WORD_X + 30 * i),
  fill: i < 5 ? "var(--icon-base)" : "var(--icon-strong-base)",
}))
const LAST = LETTERS.length - 1
const lodgerDx = LETTERS[LAST].x - 210 // where the lodger's letter moved, relative to upstream's e

// Stackon mark: the brand's isometric layer stack (site/assets/mark.svg), in its own colours on any background.
const markBody = (indent) =>
  fs
    .readFileSync(path.join(root, "site/assets/mark.svg"), "utf8")
    .split("\n")
    .filter((line) => /^\s*<(polygon|path)\b/.test(line))
    .map((line) => indent + line.trim().replace(/"\/>$/, '" />'))
    .join("\n")

fs.writeFileSync(
  path.join(root, "packages/ui/src/components/logo.tsx"),
  `import { type ComponentProps } from "solid-js"

// Generated by script/rebrand-stackon.mjs. Edit the glyphs there, not here.

export const Mark = (props: { class?: string }) => {
  return (
    <svg
      data-component="logo-mark"
      classList={{ [props.class ?? ""]: !!props.class }}
      viewBox="2 0 28 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
${markBody("      ")}
    </svg>
  )
}

export const Splash = (props: Pick<ComponentProps<"svg">, "ref" | "class">) => {
  return (
    <svg
      ref={props.ref}
      data-component="logo-splash"
      classList={{ [props.class ?? ""]: !!props.class }}
      viewBox="2 0 28 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
${markBody("      ")}
    </svg>
  )
}

export const Logo = (props: { class?: string }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 234 42"
      fill="none"
      classList={{ [props.class ?? ""]: !!props.class }}
    >
      <g>
${LETTERS.map((l) => `        <path d="${l.weak}" fill="var(--icon-weak-base)" />\n        <path d="${l.stem}" fill="${l.fill}" />`).join("\n")}
      </g>
    </svg>
  )
}
`,
)

// New-session wordmark: same glyphs, and the lodger re-anchored on the final letter.
{
  const rel = "packages/app/src/new-session/wordmark.tsx"
  const file = path.join(root, rel)
  const src = fs.readFileSync(file, "utf8")
  const letters = `const LETTERS = [\n${LETTERS.map(
    (l) => `  {\n    cx: ${l.cx},\n    weak: "${l.weak}",\n    fill: "${l.fill}",\n    stem: "${l.stem}",\n  },`,
  ).join("\n")}\n] as const`
  const pairs = [
    [/const LETTERS = \[[\s\S]*?\] as const/, letters],
    [/const HOLE = \{ x: [\d.]+, y: 15 \}/, `const HOLE = { x: ${222 + lodgerDx}, y: 15 }`],
    [/const REST = \{ x: [\d.]+, y: 21 \}/, `const REST = { x: ${222 + lodgerDx}, y: 21 }`],
    [/const PIN_SLOT = \{ x: [\d.]+, y: 10\.5 \}/, `const PIN_SLOT = { x: ${226.5 + lodgerDx}, y: 10.5 }`],
    [/const HOME = [\d.]+(?=\r?\n)/, `const HOME = ${246 + lodgerDx}`],
    [/x="[\d.]+"(\s+y="8\.6")/, `x="${224.6 + lodgerDx}"$1`],
    [/\{ x: [\d.]+, y: 8, w: 18, h: 14 \} : \{ x: [\d.]+, y: 18,/, `{ x: ${213 + lodgerDx}, y: 8, w: 18, h: 14 } : { x: ${234 + lodgerDx}, y: 18,`],
    [/lerp\(HOME, [\d.]+,/, `lerp(HOME, ${233 + lodgerDx},`],
    [/lerp\([\d.]+, HOME,/, `lerp(${233 + lodgerDx}, HOME,`],
    [/i\(\) === \d+/, `i() === ${LAST}`],
    [/poses\[\d+\]/g, `poses[${LAST}]`],
    [/\(\d+ - i\) \* 0\.08/, `(${LAST} - i) * 0.08`],
    [/\(i \/ \d+\) \* 0\.48/, `(i / ${LAST}) * 0.48`],
  ]
  const next = pairs.reduce((text, [from, to]) => {
    if (!from.test(text)) { console.error(`MISSING ${rel}: ${from}`); return text }
    from.lastIndex = 0
    return text.replace(from, to)
  }, src)
  fs.writeFileSync(file, next)
}

// Regex edits that must each match once; re-running recomputes the same output.
function editRe(rel, pairs) {
  const file = path.join(root, rel)
  if (!fs.existsSync(file)) { console.error(`GONE ${rel}`); return }
  const next = pairs.reduce((text, [from, to]) => {
    if (!from.test(text)) { console.error(`MISSING ${rel}: ${from}`); return text }
    from.lastIndex = 0
    return text.replace(from, to)
  }, fs.readFileSync(file, "utf8"))
  fs.writeFileSync(file, next)
}
// Scales/translates an absolute M/H/V/Z path.
const mapPath = (d, fx, fy) =>
  d
    .replace(/M(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `M${fx(Number(x))} ${fy(Number(y))}`)
    .replace(/H(-?[\d.]+)/g, (_, x) => `H${fx(Number(x))}`)
    .replace(/V(-?[\d.]+)/g, (_, y) => `V${fy(Number(y))}`)
const round = (n) => Math.round(n * 10000) / 10000

// Large wordmark (server connect screen, desktop splash): stems only, in upstream's 720×129 units per 234×42,
// letters packed from x 0 so the viewBox is the word's own width.
{
  const sx = 720 / 234
  const sy = 129 / 42
  const width = round(((LETTERS.length - 1) * 30 + 24) * sx)
  const paths = Array.from("stackon", (ch, i) =>
    mapPath(GLYPHS[ch].stem, (x) => round((x + 30 * i) * sx), (y) => round(y * sy)),
  )
  editRe("packages/ui/src/typography/wordmark/wordmark.tsx", [
    [
      /(\s*<path\s+pathLength=\{props\.outline \? 1 : undefined\}\s+d="[^"]+"\s*\/>)+/,
      paths.map((d) => `\n            <path\n              pathLength={props.outline ? 1 : undefined}\n              d="${d}"\n            />`).join(""),
    ],
    [/viewBox="0 0 [\d.]+ 129"/, `viewBox="0 0 ${width} 129"`],
    [/width="[\d.]+" height="129"( fill=| \/>|>)/g, `width="${width}" height="129"$1`],
    [/x1="[\d.]+" y1="68" x2="[\d.]+"/, `x1="${round(width / 2)}" y1="68" x2="${round(width / 2)}"`],
  ])
}

// Settings → About: the scrambling wordmark, one <symbol> per letter of "stackon".
{
  const letters = [...new Set("stackon")]
  editRe("packages/app/src/settings/about/animated-wordmark.tsx", [
    [/const target = \[[^\]]*\] as const/, `const target = [${Array.from("stackon", (c) => `"${c}"`).join(", ")}] as const`],
    [/const choices = \[[^\]]*\] as const/, `const choices = [${letters.map((c) => `"${c}"`).join(", ")}] as const`],
    [
      /<defs>[\s\S]*?<\/defs>/,
      `<defs>\n${letters
        .map(
          (c) =>
            `        <symbol id="settings-about-letter-${c}" viewBox="0 0 24 42">\n          <path class="settings-about-letter-shadow" d="${GLYPHS[c].weak}" />\n          <path d="${GLYPHS[c].stem}" />\n        </symbol>`,
        )
        .join("\n")}\n      </defs>`,
    ],
    [/class="settings-about-wordmark" viewBox="0 0 \d+ 42"/, `class="settings-about-wordmark" viewBox="0 0 ${(LETTERS.length - 1) * 30 + 24} 42"`],
  ])
}

// OAuth result page (served by the CLI's local server): inline copy of the logo.
editRe("packages/core/src/oauth/page.ts", [
  [
    /(const WORDMARK = `<svg [^>]*>)[\s\S]*?(\s*<\/svg>`)/,
    (_, open, close) =>
      open +
      LETTERS.map(
        (l) =>
          `\n        <path d="${l.weak}" fill="var(--oc-icon-weak)" />\n        <path d="${l.stem}" fill="${l.fill === "var(--icon-base)" ? "var(--oc-icon-base)" : "var(--oc-icon-strong)"}" />`,
      ).join("") +
      close,
  ],
])

// Favicons, PWA icons and the social card, rendered from the brand by script/stackon-brand/make-assets.mjs.
// social-share-zen.png stays: it advertises OpenCode Zen, a hosted OpenCode service.
{
  const from = path.join(root, "script/stackon-brand/assets")
  for (const [dir, names] of [
    ["packages/ui/src/assets/favicon", fs.readdirSync(path.join(from, "favicon"))],
    ["packages/ui/src/assets/images", fs.readdirSync(path.join(from, "images"))],
  ]) {
    const sub = path.basename(dir)
    for (const name of names) fs.copyFileSync(path.join(from, sub, name), path.join(root, dir, name))
  }
}

console.log(`display name: ${stats.replacements} replacements in ${stats.files} files`)
console.log("rebrand complete")
