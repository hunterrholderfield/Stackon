#!/usr/bin/env bash
# Prepares a Claude Code cloud session (Ubuntu container) to work on this repository.
#
# It is used in two places and is safe to run any number of times:
#   1. As the cloud environment's "Setup script" (claude.ai/code -> environment -> Setup script ->
#      Choose file). There it runs as root before the session starts and its result is cached,
#      so the toolchain below is already in place when a session opens.
#   2. As a SessionStart hook (.claude/settings.json runs it with --hook). With --hook it does
#      nothing unless CLAUDE_CODE_REMOTE=true, so local sessions are untouched. In a cloud session
#      it runs inside the checkout, installs dependencies and puts the toolchain on PATH for the
#      commands of that session.
#
# What it does:
#   - Node 24 and the exact Bun version pinned in package.json, linked into one bin directory.
#   - Dependencies that Bun fetches from another GitHub repository ("github:owner/repo#sha" in
#     bun.lock). A cloud session's GitHub access covers only this repository, so Bun's download of
#     those gets "403 ... not enabled for this session" and `bun install` fails. A plain git fetch
#     of a public repository still works, so each one is fetched that way and placed in Bun's
#     install cache, where `bun install` finds it and does not try to download it.
#   - `bun install --frozen-lockfile`.
#
# It never edits tracked files, never pushes, and needs no secrets. A failed step prints a
# warning and the script still exits 0, because a failing setup script can stop a cloud session
# from starting; set STACKON_SETUP_STRICT=1 to exit 1 instead.

set -u

if [ "${1:-}" = "--hook" ] && [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

DEFAULT_BUN_VERSION="1.4.4"
NODE_MAJOR="24"
warnings=0

log() { printf 'cloud-setup: %s\n' "$*"; }
warn() {
  printf 'cloud-setup: WARNING: %s\n' "$*" >&2
  warnings=$((warnings + 1))
}

# ---------------------------------------------------------------- where things go
# /opt/stackon when it can be written (the setup script runs as root), otherwise the home directory.
pick_home() {
  local dir
  for dir in "${STACKON_CLOUD_HOME:-}" /opt/stackon "$HOME/.stackon-cloud"; do
    [ -n "$dir" ] || continue
    if mkdir -p "$dir/bin" 2>/dev/null && [ -w "$dir/bin" ]; then
      printf '%s\n' "$dir"
      return 0
    fi
  done
  return 1
}

# The checkout, if this run has one: the hook's project directory, or the directory the script is in.
find_repo() {
  local dir top
  for dir in "${CLAUDE_PROJECT_DIR:-}" "$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." 2>/dev/null && pwd)" "$PWD"; do
    [ -n "$dir" ] || continue
    top="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)" || continue
    if [ -f "$top/bun.lock" ] && [ -f "$top/script/rebrand-stackon.mjs" ]; then
      printf '%s\n' "$top"
      return 0
    fi
  done
  return 1
}

# ---------------------------------------------------------------- Node 24
node_major() { "$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null; }

find_node_dir() {
  local candidate
  if [ -x "/opt/node${NODE_MAJOR}/bin/node" ]; then
    printf '%s\n' "/opt/node${NODE_MAJOR}/bin"
    return 0
  fi
  candidate="$(command -v node 2>/dev/null || true)"
  if [ -n "$candidate" ] && [ "$(node_major "$candidate")" = "$NODE_MAJOR" ]; then
    dirname "$candidate"
    return 0
  fi
  if [ -s /opt/nvm/nvm.sh ] || [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
    # nvm's script is not written for `set -u`.
    set +u
    # shellcheck disable=SC1090,SC1091
    . /opt/nvm/nvm.sh 2>/dev/null || . "${NVM_DIR:-$HOME/.nvm}/nvm.sh" 2>/dev/null
    nvm install "$NODE_MAJOR" >/dev/null 2>&1
    candidate="$(nvm which "$NODE_MAJOR" 2>/dev/null)"
    set -u
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then
      dirname "$candidate"
      return 0
    fi
  fi
  return 1
}

# ---------------------------------------------------------------- Bun, exact version
wanted_bun_version() {
  local version=""
  if [ -n "${REPO:-}" ]; then
    version="$(sed -nE 's/.*"packageManager"[[:space:]]*:[[:space:]]*"bun@([0-9][^"]*)".*/\1/p' "$REPO/package.json" | head -n 1)"
  fi
  printf '%s\n' "${version:-$DEFAULT_BUN_VERSION}"
}

ensure_bun() {
  local version="$1" existing
  if [ -x "$HOME_DIR/bin/bun" ] && [ "$("$HOME_DIR/bin/bun" --version 2>/dev/null)" = "$version" ]; then
    return 0
  fi
  existing="$(command -v bun 2>/dev/null || true)"
  if [ -n "$existing" ] && [ "$("$existing" --version 2>/dev/null)" = "$version" ]; then
    ln -sf "$existing" "$HOME_DIR/bin/bun"
    ln -sf "$existing" "$HOME_DIR/bin/bunx"
    return 0
  fi
  # bun.sh is not on the cloud network allowlist; the npm registry is, and the `bun` package
  # there installs the same binary.
  log "installing bun@$version from the npm registry"
  rm -f "$HOME_DIR/bin/bun" "$HOME_DIR/bin/bunx"
  if ! npm install --global --prefix "$HOME_DIR" --no-audit --no-fund "bun@$version" >/dev/null 2>"$HOME_DIR/bun-install.log"; then
    warn "npm could not install bun@$version (see $HOME_DIR/bun-install.log)"
    return 1
  fi
  [ "$("$HOME_DIR/bin/bun" --version 2>/dev/null)" = "$version" ]
}

# ---------------------------------------------------------------- GitHub dependencies -> Bun's cache
# bun.lock lists each one as
#   "<name>": ["<name>@github:<owner>/<repo>#<short sha>", {...}, "<owner>-<repo>-<short sha>", "sha512-..."],
# and the workspace entries that use it carry the full commit: "github:<owner>/<repo>#<40 hex>".
# Bun 1.4 keeps such a package in its cache as <cache>/@GH@<tag>@@@1 with a .bun-tag file holding
# <tag>, plus the index link <cache>/<name>/<tag>@@@1.
seed_github_dep() {
  local name="$1" owner="$2" repo="$3" short="$4" tag="$5"
  local entry="$CACHE_DIR/@GH@${tag}@@@1" full work
  if [ -f "$entry/package.json" ] && [ "$(cat "$entry/.bun-tag" 2>/dev/null)" = "$tag" ]; then
    return 0
  fi
  full="$(grep -oE "\"github:${owner}/${repo}#${short}[0-9a-f]*\"" "$REPO/bun.lock" | sed -E 's/.*#([0-9a-f]+)"$/\1/' | awk 'length($0) == 40' | head -n 1)"
  work="$(mktemp -d)"
  log "fetching $owner/$repo@${short} with git for Bun's cache"
  if git -C "$work" init -q 2>/dev/null &&
    git -C "$work" remote add origin "https://github.com/${owner}/${repo}.git" &&
    {
      { [ -n "$full" ] && git -C "$work" fetch -q --depth 1 origin "$full" 2>/dev/null && git -C "$work" checkout -q FETCH_HEAD; } ||
        { git -C "$work" fetch -q origin 2>/dev/null && git -C "$work" checkout -q "${full:-$short}" 2>/dev/null; }
    }; then
    rm -rf "$entry" "$entry.tmp"
    mkdir -p "$entry.tmp" "$CACHE_DIR/$name"
    # `git archive` leaves out what a GitHub tarball leaves out (.git, export-ignore paths).
    if git -C "$work" archive --format=tar HEAD | tar -x -C "$entry.tmp" && [ -f "$entry.tmp/package.json" ]; then
      printf '%s' "$tag" >"$entry.tmp/.bun-tag"
      mv "$entry.tmp" "$entry"
      ln -sfn "$entry" "$CACHE_DIR/$name/${tag}@@@1"
      rm -rf "$work"
      return 0
    fi
    rm -rf "$entry.tmp"
  fi
  rm -rf "$work"
  warn "could not fetch $owner/$repo@${short}; \`bun install\` will fail on \"$name\""
  return 1
}

seed_github_deps() {
  local line
  CACHE_DIR="${BUN_INSTALL_CACHE_DIR:-}"
  [ -n "$CACHE_DIR" ] || CACHE_DIR="$(cd "$REPO" && bun pm cache 2>/dev/null | tail -n 1)"
  [ -n "$CACHE_DIR" ] || CACHE_DIR="$HOME/.bun/install/cache"
  if ! mkdir -p "$CACHE_DIR" 2>/dev/null; then
    warn "cannot create Bun's cache directory $CACHE_DIR"
    return 1
  fi
  # Read through process substitution so warnings raised in the loop are counted here.
  while read -r line; do
    # shellcheck disable=SC2086
    seed_github_dep $line </dev/null
  done < <(sed -nE 's/^[[:space:]]*"([^"]+)": \["[^"]+@github:([^\/"]+)\/([^#"]+)#([0-9a-f]+)",.*"([^"]+)", "sha[0-9]+-[^"]*"\],?[[:space:]]*$/\1 \2 \3 \4 \5/p' "$REPO/bun.lock")
  return 0
}

# ---------------------------------------------------------------- run
HOME_DIR="$(pick_home)" || {
  warn "no writable directory for the toolchain"
  HOME_DIR=""
}
REPO="$(find_repo)" || REPO=""

if [ -n "$HOME_DIR" ]; then
  if NODE_DIR="$(find_node_dir)"; then
    for tool in node npm npx corepack; do
      [ -x "$NODE_DIR/$tool" ] && ln -sf "$NODE_DIR/$tool" "$HOME_DIR/bin/$tool"
    done
  else
    warn "Node $NODE_MAJOR not found and could not be installed; using $(command -v node || echo 'no node')"
  fi
  PATH="$HOME_DIR/bin:$PATH"
  export PATH TURBO_TELEMETRY_DISABLED=1
  BUN_VERSION="$(wanted_bun_version)"
  ensure_bun "$BUN_VERSION" || warn "bun $BUN_VERSION is not available; found $(bun --version 2>/dev/null || echo none)"
  log "node $(node --version 2>/dev/null || echo missing), bun $(bun --version 2>/dev/null || echo missing) in $HOME_DIR/bin"

  # Hook runs get a file whose lines are applied to every later command of the session.
  if [ -n "${CLAUDE_ENV_FILE:-}" ] && ! grep -qF "$HOME_DIR/bin" "$CLAUDE_ENV_FILE" 2>/dev/null; then
    {
      printf 'export PATH="%s/bin:$PATH"\n' "$HOME_DIR"
      printf 'export TURBO_TELEMETRY_DISABLED=1\n'
    } >>"$CLAUDE_ENV_FILE"
  fi
fi

if [ -z "$REPO" ]; then
  log "no checkout of this repository here; toolchain only (dependencies install when a session starts)"
elif ! command -v bun >/dev/null 2>&1; then
  warn "skipping dependencies: bun is missing"
else
  seed_github_deps
  log "bun install --frozen-lockfile in $REPO"
  if install_output="$(cd "$REPO" && bun install --frozen-lockfile 2>&1)"; then
    log "dependencies installed: $(printf '%s\n' "$install_output" | grep -E 'packages? installed|no changes' | tail -n 1)"
  else
    printf '%s\n' "$install_output" | grep -v '^+ ' | tail -n 15 >&2
    warn "\`bun install --frozen-lockfile\` failed (output above)"
  fi
fi

if [ "$warnings" -gt 0 ]; then
  log "finished with $warnings warning(s)"
  [ "${STACKON_SETUP_STRICT:-0}" = "1" ] && exit 1
else
  log "ready"
fi
exit 0
