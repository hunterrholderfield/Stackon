#!/usr/bin/env bash
# Prepares a Claude Code cloud session (Ubuntu container) to work on this repository.
#
# It is used in two places and is safe to run any number of times:
#   1. As a SessionStart hook (.claude/settings.json runs it with --hook). With --hook it does
#      nothing unless CLAUDE_CODE_REMOTE=true, so local sessions are untouched. In a cloud session
#      it runs inside the checkout, installs dependencies and puts the toolchain on PATH for the
#      commands of that session. This is the part that matters: only the hook can change PATH
#      for a session, and it only runs once .claude/settings.json is on the branch the session
#      starts from. A cold run takes a few seconds, so nothing else is needed.
#   2. Optionally as the cloud environment's "Setup script" (claude.ai/code -> environment ->
#      Setup script), which runs as root before the session starts and whose result is cached.
#      That only saves the hook those few seconds; without the hook the session still starts on
#      the container's own Node and Bun. The environment's variables are not applied yet at that
#      point, so a STACKON_* setting for that run has to be written into the script text.
#
# What it does:
#   - Node 24 and the exact Bun version pinned in package.json, linked into one bin directory.
#   - Dependencies that Bun fetches from another GitHub repository ("github:owner/repo#sha" in
#     bun.lock). A cloud session's GitHub access covers only this repository, so Bun's download of
#     those gets "403 ... not enabled for this session" and `bun install` fails. A plain git fetch
#     of a public repository still works, so each one is fetched that way, at the exact commit in
#     bun.lock, and placed in Bun's install cache, where `bun install` finds it and does not try
#     to download it. This relies on a cloud session being able to git-fetch a public repository.
#   - `bun install --frozen-lockfile`, which also lets husky point git at .husky/ (core.hooksPath),
#     so the pre-push checks run.
#
# It never edits tracked files, never pushes, and needs no secrets. Everything it prints goes to
# standard output, because that is what a session sees from a hook. A failed step prints a
# WARNING and the script still exits 0, because a failing setup script can stop a cloud session
# from starting; set STACKON_SETUP_STRICT=1 to make a setup-script run exit 1 instead.

set -u

MODE="setup"
[ "${1:-}" = "--hook" ] && MODE="hook"
if [ "$MODE" = "hook" ] && [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

DEFAULT_BUN_VERSION="1.4.4"
NODE_MAJOR="24"
# A hook is cancelled after 600 seconds and its output discarded, and a setup script is only
# cached when it finishes in about five minutes, so the slow steps are bounded below those.
INSTALL_TIMEOUT_SECONDS="180"
[ "$MODE" = "hook" ] && INSTALL_TIMEOUT_SECONDS="420"
FETCH_TIMEOUT_SECONDS="90"
warnings=0
export GIT_TERMINAL_PROMPT=0

log() { printf 'cloud-setup: %s\n' "$*"; }
# bounded <seconds> <command...>: runs the command, stopping it after the limit where `timeout` exists.
bounded() {
  local limit="$1"
  shift
  if command -v timeout >/dev/null 2>&1; then
    timeout -k 10 "$limit" "$@"
  else
    "$@"
  fi
}
warn() {
  printf 'cloud-setup: WARNING: %s\n' "$*"
  warnings=$((warnings + 1))
}

if [ -z "${HOME:-}" ]; then
  HOME="$(getent passwd "$(id -u)" 2>/dev/null | cut -d: -f6)"
  HOME="${HOME:-/root}"
  export HOME
fi

# ---------------------------------------------------------------- the checkout, if this run has one
# The hook's project directory, the directory the script is in, the current directory or a
# directory directly inside it (a setup script starts in the parent of the checkout), and where
# cloud sessions have been seen to put checkouts. git is asked for the top of the checkout, but a
# refusal (a checkout owned by another user) does not hide it.
find_repo() {
  local dir top
  for dir in "${CLAUDE_PROJECT_DIR:-}" "$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." 2>/dev/null && pwd)" "$PWD" "$PWD"/*/ /home/user/*/; do
    [ -n "$dir" ] && [ -d "$dir" ] || continue
    top="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)" || top="${dir%/}"
    if [ -f "$top/bun.lock" ] && [ -f "$top/script/rebrand-stackon.mjs" ]; then
      printf '%s\n' "$top"
      return 0
    fi
  done
  return 1
}

wanted_bun_version() {
  local version=""
  if [ -n "$REPO" ]; then
    version="$(sed -nE 's/.*"packageManager"[[:space:]]*:[[:space:]]*"bun@([0-9][0-9A-Za-z.+-]*)".*/\1/p' "$REPO/package.json" | head -n 1)"
  fi
  printf '%s\n' "${version:-$DEFAULT_BUN_VERSION}"
}

# ---------------------------------------------------------------- toolchain directory
node_ok() { [ -x "$1/node" ] && [ "$("$1/node" -p 'process.versions.node.split(".")[0]' 2>/dev/null)" = "$NODE_MAJOR" ]; }
bun_ok() { [ -x "$1/bun" ] && [ "$("$1/bun" --version 2>/dev/null)" = "$BUN_VERSION" ]; }

# A directory that already holds the right Node and Bun is used as it is, even when this user
# cannot write to it (the setup script prepared it as root). Otherwise the first writable one:
# /opt/stackon for root, the home directory for anyone else.
pick_tool_dir() {
  local dir
  for dir in "${STACKON_CLOUD_HOME:-}" /opt/stackon "$HOME/.stackon-cloud"; do
    [ -n "$dir" ] || continue
    if node_ok "$dir/bin" && bun_ok "$dir/bin"; then
      printf '%s\n' "$dir"
      return 0
    fi
  done
  for dir in "${STACKON_CLOUD_HOME:-}" /opt/stackon "$HOME/.stackon-cloud"; do
    [ -n "$dir" ] || continue
    if mkdir -p "$dir/bin" 2>/dev/null && [ -w "$dir/bin" ]; then
      printf '%s\n' "$dir"
      return 0
    fi
  done
  return 1
}

# ---------------------------------------------------------------- Node 24
# Prints the directory of a real Node 24, never the toolchain directory's own links.
find_node_dir() {
  local candidate dir
  if node_ok "/opt/node${NODE_MAJOR}/bin"; then
    printf '%s\n' "/opt/node${NODE_MAJOR}/bin"
    return 0
  fi
  candidate="$(command -v node 2>/dev/null || true)"
  if [ -n "$candidate" ]; then
    dir="$(dirname "$candidate")"
    if [ "$dir" != "$TOOL_DIR/bin" ] && node_ok "$dir"; then
      printf '%s\n' "$dir"
      return 0
    fi
  fi
  if [ -s /opt/nvm/nvm.sh ] || [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
    # nvm's script is not written for `set -u`.
    set +u
    # shellcheck disable=SC1090,SC1091
    . /opt/nvm/nvm.sh 2>/dev/null || . "${NVM_DIR:-$HOME/.nvm}/nvm.sh" 2>/dev/null
    candidate="$(nvm which "$NODE_MAJOR" 2>/dev/null)"
    if [ -z "$candidate" ] || [ ! -x "$candidate" ]; then
      nvm install "$NODE_MAJOR" >/dev/null 2>&1
      candidate="$(nvm which "$NODE_MAJOR" 2>/dev/null)"
    fi
    set -u
    if [ -n "$candidate" ] && node_ok "$(dirname "$candidate")"; then
      dirname "$candidate"
      return 0
    fi
  fi
  return 1
}

# ---------------------------------------------------------------- Bun, exact version
ensure_bun() {
  local existing
  bun_ok "$TOOL_DIR/bin" && return 0
  existing="$(command -v bun 2>/dev/null || true)"
  if [ -n "$existing" ] && [ "$(dirname "$existing")" != "$TOOL_DIR/bin" ] && bun_ok "$(dirname "$existing")"; then
    ln -sf "$existing" "$TOOL_DIR/bin/bun"
    ln -sf "$existing" "$TOOL_DIR/bin/bunx"
    return 0
  fi
  # bun.sh is not on the cloud network allowlist; the npm registry is, and the `bun` package
  # there installs the same binary.
  log "installing bun@$BUN_VERSION from the npm registry"
  rm -f "$TOOL_DIR/bin/bun" "$TOOL_DIR/bin/bunx"
  if ! npm install --global --prefix "$TOOL_DIR" --no-audit --no-fund "bun@$BUN_VERSION" >"$TOOL_DIR/bun-install.log" 2>&1; then
    warn "npm could not install bun@$BUN_VERSION: $(tail -n 3 "$TOOL_DIR/bun-install.log" | tr '\n' ' ')"
    return 1
  fi
  bun_ok "$TOOL_DIR/bin" && return 0
  # The package's postinstall puts the binary in place. npm warns that it may stop running
  # install scripts it was not told to allow, so run that step directly if it did not happen.
  if [ -f "$TOOL_DIR/lib/node_modules/bun/install.js" ]; then
    (cd "$TOOL_DIR/lib/node_modules/bun" && node install.js) >>"$TOOL_DIR/bun-install.log" 2>&1
  fi
  bun_ok "$TOOL_DIR/bin"
}

# ---------------------------------------------------------------- GitHub dependencies -> Bun's cache
# bun.lock lists each one as
#   "<name>": ["<name>@github:<owner>/<repo>#<short sha>", {...}, "<owner>-<repo>-<short sha>", "sha512-..."],
# and the workspace entries that use it carry the full commit: "github:<owner>/<repo>#<40 hex>".
# Bun 1.4 keeps such a package in its cache as <cache>/@GH@<tag>@@@1 with a .bun-tag file holding
# <tag>, plus the index link <cache>/<name>/<tag>@@@1.
GITHUB_DEP_PATTERN='^[[:space:]]*"((@[A-Za-z0-9._~-]+\/)?[A-Za-z0-9._~-]+)": \["[^"]+@github:([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)#([0-9a-f]+)",.*"([A-Za-z0-9._-]+)", "sha[0-9]+-[^"]*"\],?[[:space:]]*$'

seed_github_dep() {
  local name="$1" owner="$2" repo="$3" short="$4" tag="$5"
  local entry="$CACHE_DIR/@GH@${tag}@@@1" full work
  if [ -f "$entry/package.json" ] && [ "$(cat "$entry/.bun-tag" 2>/dev/null)" = "$tag" ]; then
    return 0
  fi
  # Only the full commit is fetched: a short one could also name a branch or tag.
  full="$(grep -oE "\"github:${owner}/${repo}#${short}[0-9a-f]*\"" "$REPO/bun.lock" | sed -E 's/.*#([0-9a-f]+)"$/\1/' | awk 'length($0) == 40' | sort -u)"
  if [ "$(printf '%s\n' "$full" | grep -c .)" != "1" ]; then
    warn "bun.lock does not give exactly one full commit for $owner/$repo#$short; \`bun install\` will fail on \"$name\""
    return 1
  fi
  if ! work="$(mktemp -d)" || [ -z "$work" ]; then
    warn "cannot create a temporary directory; \`bun install\` will fail on \"$name\""
    return 1
  fi
  log "fetching $owner/$repo@$short with git for Bun's cache"
  if git -C "$work" init -q 2>/dev/null &&
    git -C "$work" remote add origin "https://github.com/${owner}/${repo}.git" &&
    { bounded "$FETCH_TIMEOUT_SECONDS" git -C "$work" fetch -q --depth 1 origin "$full" 2>/dev/null ||
      bounded "$FETCH_TIMEOUT_SECONDS" git -C "$work" fetch -q origin 2>/dev/null; } &&
    git -C "$work" -c advice.detachedHead=false checkout -q --detach "$full" 2>/dev/null &&
    [ "$(git -C "$work" rev-parse HEAD 2>/dev/null)" = "$full" ]; then
    rm -rf "$entry" "$entry.tmp"
    # `git archive` leaves out what a GitHub tarball leaves out (.git, export-ignore paths).
    if mkdir -p "$entry.tmp" "$CACHE_DIR/$name" &&
      git -C "$work" archive --format=tar HEAD | tar -x -C "$entry.tmp" &&
      [ -f "$entry.tmp/package.json" ]; then
      printf '%s' "$tag" >"$entry.tmp/.bun-tag"
      mv "$entry.tmp" "$entry"
      ln -sfn "$entry" "$CACHE_DIR/$name/${tag}@@@1"
      rm -rf "$work"
      return 0
    fi
    rm -rf "$entry.tmp"
  fi
  rm -rf "$work"
  warn "could not fetch $owner/$repo@$short with git; \`bun install\` will fail on \"$name\""
  return 1
}

seed_github_deps() {
  local line listed parsed=0
  CACHE_DIR="${BUN_INSTALL_CACHE_DIR:-}"
  [ -n "$CACHE_DIR" ] || CACHE_DIR="$(cd "$REPO" && bun pm cache 2>/dev/null | tail -n 1)"
  case "$CACHE_DIR" in
    /*) ;;
    *) CACHE_DIR="$HOME/.bun/install/cache" ;;
  esac
  if ! mkdir -p "$CACHE_DIR" 2>/dev/null || [ ! -w "$CACHE_DIR" ]; then
    warn "cannot write to Bun's cache directory $CACHE_DIR"
    return 1
  fi
  # Read through process substitution so warnings raised in the loop are counted here.
  while read -r line; do
    parsed=$((parsed + 1))
    # shellcheck disable=SC2086
    seed_github_dep $line </dev/null
  done < <(sed -nE "s/$GITHUB_DEP_PATTERN/\\1 \\3 \\4 \\5 \\6/p" "$REPO/bun.lock")
  listed="$(grep -cE '^[[:space:]]*"[^"]+": \["[^"]+@github:' "$REPO/bun.lock")"
  if [ "$listed" != "$parsed" ]; then
    warn "bun.lock lists $listed GitHub dependencies but only $parsed could be read; \`bun install\` may fail on the rest"
  fi
  return 0
}

run_install() {
  (cd "$REPO" && bounded "$INSTALL_TIMEOUT_SECONDS" bun install --frozen-lockfile 2>&1)
}

# ---------------------------------------------------------------- run
REPO="$(find_repo)" || REPO=""
BUN_VERSION="$(wanted_bun_version)"

if TOOL_DIR="$(pick_tool_dir)"; then
  if ! node_ok "$TOOL_DIR/bin"; then
    if NODE_DIR="$(find_node_dir)"; then
      for tool in node npm npx corepack; do
        [ -x "$NODE_DIR/$tool" ] && ln -sf "$NODE_DIR/$tool" "$TOOL_DIR/bin/$tool"
      done
    else
      warn "Node $NODE_MAJOR not found and could not be installed; using $(command -v node || echo 'no node')"
    fi
  fi
  # The real Node directory goes on PATH after the links, so tools installed with `npm -g` are found.
  NODE_REAL_DIR="$(dirname "$(readlink -f "$TOOL_DIR/bin/node" 2>/dev/null)" 2>/dev/null)"
  case "$NODE_REAL_DIR" in
    /*) [ "$NODE_REAL_DIR" != "$TOOL_DIR/bin" ] || NODE_REAL_DIR="" ;;
    *) NODE_REAL_DIR="" ;;
  esac
  PATH_LINE="export PATH=\"$TOOL_DIR/bin${NODE_REAL_DIR:+:$NODE_REAL_DIR}:\$PATH\""
  PATH="$TOOL_DIR/bin${NODE_REAL_DIR:+:$NODE_REAL_DIR}:$PATH"
  export PATH TURBO_TELEMETRY_DISABLED=1
  ensure_bun || warn "bun $BUN_VERSION is not available; found $(bun --version 2>/dev/null || echo none)"
  log "node $(node --version 2>/dev/null || echo missing), bun $(bun --version 2>/dev/null || echo missing) in $TOOL_DIR/bin"

  if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
    # Hook runs get a file whose lines are applied to every later command of the session.
    if ! grep -qF "$TOOL_DIR/bin" "$CLAUDE_ENV_FILE" 2>/dev/null; then
      {
        printf '%s\n' "$PATH_LINE"
        printf 'export TURBO_TELEMETRY_DISABLED=1\n'
      } >>"$CLAUDE_ENV_FILE"
    fi
  else
    log "this run cannot change PATH for later commands; start them with: $PATH_LINE"
  fi
else
  TOOL_DIR=""
  warn "no writable directory for the toolchain (tried /opt/stackon and $HOME/.stackon-cloud)"
fi

if [ -z "$REPO" ]; then
  if [ "$MODE" = "hook" ]; then
    warn "could not find the checkout (CLAUDE_PROJECT_DIR=${CLAUDE_PROJECT_DIR:-unset}); dependencies were not installed"
  else
    log "no checkout of this repository here; toolchain only (dependencies install when a session starts)"
  fi
elif ! command -v bun >/dev/null 2>&1; then
  warn "skipping dependencies: bun is missing"
else
  seed_github_deps
  log "bun install --frozen-lockfile in $REPO"
  if install_output="$(run_install)"; then
    log "dependencies installed: $(printf '%s\n' "$install_output" | grep -E 'packages? installed|no changes' | tail -n 1)"
    if [ -f "$REPO/.husky/pre-push" ] && [ -z "$(git -C "$REPO" config --get core.hooksPath 2>/dev/null)" ]; then
      warn "git is not using .husky/ (core.hooksPath is unset), so pushes run no checks; run \`bun run check\` by hand before pushing"
    fi
  else
    # Each error with its indented detail line first, then the end of the rest without warnings.
    printf '%s\n' "$install_output" | awk '/^error/ { print; detail = 1; next } detail && /^[ \t]/ { print; next } { detail = 0 }' | head -n 12
    printf '%s\n' "$install_output" | awk '/^error/ { detail = 1; next } detail && /^[ \t]/ { next } { detail = 0 } /^\+ |^warn:|^$/ { next } { print }' | tail -n 8
    warn "\`bun install --frozen-lockfile\` failed or timed out (output above); the pre-push checks will not work until it succeeds"
  fi
fi

if [ "$warnings" -gt 0 ]; then
  log "finished with $warnings warning(s); the environment is NOT fully set up"
  [ "${STACKON_SETUP_STRICT:-0}" = "1" ] && [ "$MODE" != "hook" ] && exit 1
else
  log "ready"
fi
exit 0
