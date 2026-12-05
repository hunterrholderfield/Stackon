<p align="center">
  <a href="https://stackon.ai">
    <img src=".github/assets/stackon-wordmark.svg" alt="Stackon logo" width="420">
  </a>
</p>
<p align="center">The open coding agent you stack on.</p>
<p align="center">
  <a href="https://stackon.ai"><img alt="Website" src="https://img.shields.io/badge/web-stackon.ai-E07A4F?style=flat-square" /></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-0A0A0A?style=flat-square" /></a>
  <a href="https://github.com/anomalyco/opencode"><img alt="Fork of opencode" src="https://img.shields.io/badge/fork%20of-opencode-52525B?style=flat-square" /></a>
</p>

---

Stackon is an AI coding agent that runs on your machine and works with any model: hosted frontier models, open-weight
models, or local ones. Use it from the terminal (`stackon`), the desktop app, or your own code.

### Installation

```bash
# YOLO
curl -fsSL https://stackon.ai/install | bash
```

> [!NOTE]
> Hosted installers and packages ship with the first Stackon release. Until then, [build from source](#development).

#### Installation Directory

The install script installs Stackon to `$HOME/.opencode/bin` (the directory name is kept for compatibility with
upstream tooling).

### Desktop App (BETA)

Stackon is also available as a desktop application for macOS, Windows and Linux. Downloads will be published at
[stackon.ai/download](https://stackon.ai/download).

| Platform              | Format                         |
| --------------------- | ------------------------------ |
| macOS (Apple Silicon) | `.dmg`                         |
| macOS (Intel)         | `.dmg`                         |
| Windows               | `.exe`                         |
| Linux                 | `.deb`, `.rpm`, or `.AppImage` |

### Agents

Stackon includes two built-in agents you can switch between with `Shift+Tab`.

- **build** - Default, full-access agent for development work
- **plan** - Read-only agent for analysis and code exploration
  - Denies file edits by default
  - Asks permission before running shell commands
  - Ideal for exploring unfamiliar codebases or planning changes

Also included are a **general** subagent for complex searches and multistep tasks, and a read-only **explore**
subagent for quickly finding code. Invoke them with `@general` or `@explore` in messages.

### Configuration

Stackon reads the same configuration as opencode: `opencode.json` in your project or `~/.config/opencode/`, and
`OPENCODE_*` environment variables. Existing opencode setups work unchanged. Until Stackon's own docs are published,
the [opencode docs](https://opencode.ai/docs) describe every option.

### Development

Requires [Bun](https://bun.sh) 1.4.4.

```bash
bun install
bun run dev            # start the terminal UI from source
bun run dev --help     # CLI help
bun run dev:desktop    # desktop app (Electron)
```

Checks: `bun run check` from the root, or `bun typecheck` / `bun test` inside a package directory.

#### Repository layout

| Path               | What it is                                                           |
| ------------------ | -------------------------------------------------------------------- |
| `packages/cli`     | The `stackon` command                                                |
| `packages/tui`     | Terminal UI                                                          |
| `packages/desktop` | Desktop app (Electron)                                               |
| `packages/core`    | Agent runtime: sessions, tools, providers                            |
| `site/`            | The [stackon.ai](https://stackon.ai) landing page (static, no build) |

### Staying in sync with opencode

Stackon tracks upstream [opencode](https://github.com/anomalyco/opencode). The branding is applied by
`script/rebrand-stackon.mjs`, which is idempotent, so pulling upstream changes is a merge plus one command:

```bash
git remote add upstream https://github.com/anomalyco/opencode.git   # once
git fetch upstream
git merge upstream/dev
node script/rebrand-stackon.mjs     # re-apply Stackon branding to anything new
bun install && bun typecheck        # then commit
```

What the script changes, and what it deliberately leaves alone (internal `@opencode/*` package names, `OPENCODE_*`
environment variables, `opencode.json` config files), is documented at the top of the script.

### Contributing

If you're interested in contributing to Stackon, please read the [contributing docs](./CONTRIBUTING.md) before
submitting a pull request.

### License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Stackon is built on opencode, © opencode. OpenCode is a trademark of
Anomaly Innovations, Inc.; Stackon is not built by or affiliated with the OpenCode team.

---

**Website** [stackon.ai](https://stackon.ai)
