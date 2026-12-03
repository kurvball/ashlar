#!/usr/bin/env bash
# Shared steps for each example's prove.sh. Sourced, never run on its own.
set -euo pipefail

ASHLAR_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
if [ ! -d "$ASHLAR_ROOT/node_modules" ]; then
  echo "Run pnpm install in $ASHLAR_ROOT first: the proof packs Ashlar and validates with its tools." >&2
  exit 1
fi
WORK=${WORK:-$(mktemp -d "${TMPDIR:-/tmp}/ashlar-proof-XXXXXX")}
OUT="$WORK/out"
mkdir -p "$OUT"

say() { printf '\n== %s\n' "$*"; }

# Packs Ashlar (or takes TARBALL) and installs it into $WORK/tools, apart from the clone.
install_ashlar() {
  if [ -z "${TARBALL:-}" ]; then
    say "Packing Ashlar from $ASHLAR_ROOT"
    rm -f "$WORK"/kurvball-ashlar-*.tgz
    (cd "$ASHLAR_ROOT" && pnpm pack --pack-destination "$WORK" >/dev/null)
    TARBALL=$(ls "$WORK"/kurvball-ashlar-*.tgz | head -1)
  else
    TARBALL=$(cd "$(dirname "$TARBALL")" && pwd)/$(basename "$TARBALL")
  fi
  say "Installing $(basename "$TARBALL") into $WORK/tools"
  mkdir -p "$WORK/tools"
  (cd "$WORK/tools" && printf '{"name":"tools","private":true}\n' > package.json &&
    npm install --no-audit --no-fund --no-package-lock "$TARBALL" >/dev/null)
  ASHLAR_BIN="$WORK/tools/node_modules/@kurvball/ashlar/dist/cli.js"
}

# Clones $1 at commit $2 into $3 and makes sure nothing can be pushed from it.
clone_at() {
  local repo=$1 commit=$2 into=$3
  if [ -e "$into" ]; then
    echo "$into is already there: give WORK a fresh folder." >&2
    exit 1
  fi
  say "Cloning $repo at ${commit:0:10} into $into"
  if [ -d "$repo" ]; then
    git clone --quiet --no-checkout "$repo" "$into"
  else
    git clone --quiet --filter=blob:none --no-checkout "$repo" "$into"
  fi
  git -C "$into" checkout --quiet "$commit"
  git -C "$into" remote set-url --push origin "no-push: a proof clone is never pushed"
}

# Links the installed package into the clone, so its ashlar.config.ts can import it,
# without running the clone's own install.
link_ashlar() {
  local clone=$1
  mkdir -p "$clone/node_modules/.bin"
  rm -rf "$clone/node_modules/@kurvball/ashlar" "$clone/node_modules/.bin/ashlar"
  mkdir -p "$clone/node_modules/@kurvball"
  ln -s "$WORK/tools/node_modules/@kurvball/ashlar" "$clone/node_modules/@kurvball/ashlar"
  ln -s "$WORK/tools/node_modules/.bin/ashlar" "$clone/node_modules/.bin/ashlar"
}

# Runs ashlar in the clone, keeps its JSON in $OUT/<name>.json, and returns its exit code.
ashlar_json() {
  local clone=$1 name=$2
  shift 2
  local code=0
  (cd "$clone" && node "$ASHLAR_BIN" "$@" --json) >"$OUT/$name.json" || code=$?
  printf '%s: exit %s, %s bytes in %s\n' "ashlar $*" "$code" "$(wc -c <"$OUT/$name.json")" "$OUT/$name.json"
  return "$code"
}

ashlar_text() {
  local clone=$1
  shift
  (cd "$clone" && node "$ASHLAR_BIN" "$@")
}
