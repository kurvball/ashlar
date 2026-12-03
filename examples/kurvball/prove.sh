#!/usr/bin/env bash
# Proves Ashlar on a scratch clone of Kurvball, beside Kurvball's own architecture gate.
# Never pushes, never touches your own checkout.
# Usage: examples/kurvball/prove.sh   (WORK=<folder> to choose where, REPO=<url or path> to clone another copy, REHEARSE="node <rehearse>/src/cli.ts" to run Rehearse's own list --affected)
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
source "$HERE/../lib.sh"

REPO=${REPO:-git@github.com:kurvball/kurvball-app.git}
COMMIT=${COMMIT:-b4a57d57dad51eb5e6569e46f08911482991e7ee}
CLONE="$WORK/kurvball"

install_ashlar
clone_at "$REPO" "$COMMIT" "$CLONE"

say "Adding Ashlar's config and two reach scripts"
cp "$HERE/ashlar.config.ts" "$CLONE/ashlar.config.ts"
for feature in "$HERE"/reach/*/; do
  name=$(basename "$feature")
  cp "$feature/reach.ts" "$CLONE/apps/desktop/src/features/$name/reach.ts"
done
link_ashlar "$CLONE"

say "ashlar check, before a baseline: every break counts"
ashlar_json "$CLONE" check-first check || true
say "ashlar check --shrink takes the baseline, then ashlar check holds it"
ashlar_json "$CLONE" check-shrink check --shrink
ashlar_json "$CLONE" check check
say "ashlar affected, for a desktop feature's file and an API file"
ashlar_json "$CLONE" affected affected apps/desktop/src/features/ideas/ideas-copy.ts apps/api/src/routes/v1/ideas.ts
say "ashlar map"
ashlar_json "$CLONE" map map
ashlar_text "$CLONE" map >"$OUT/map.txt"
head -12 "$OUT/map.txt"

say "ashlar onboard writes the guide, then --check finds it current"
ashlar_json "$CLONE" onboard onboard
ashlar_json "$CLONE" onboard-check onboard --check
head -24 "$CLONE/docs/onboarding/questions.md"
say "ashlar brief, for a file an agent will change, and ashlar snapshot"
ashlar_json "$CLONE" brief brief apps/api/src/routes/v1/ideas.ts
ashlar_json "$CLONE" snapshot snapshot
git -C "$CLONE" status --short -- docs/onboarding | head -3

say "The Rehearse adapter: the blocks Ashlar fills, and dependents for rehearse list --affected"
ashlar_json "$CLONE" rehearse rehearse
ashlar_json "$CLONE" dependents dependents apps/desktop/src/features/ideas/ideas-copy.ts
node "$ASHLAR_ROOT/examples/validate.mjs" test/fixtures/rehearse/v1 manifest "$OUT/rehearse.json"
node "$ASHLAR_ROOT/examples/validate.mjs" test/fixtures/rehearse/v1 flow "$OUT/rehearse.json"
node "$ASHLAR_ROOT/examples/validate.mjs" test/fixtures/rehearse/v1 dependents "$OUT/dependents.json"
say "Each answer, against Ashlar's own schemas"
for name in check affected map onboard brief snapshot; do
  node "$ASHLAR_ROOT/examples/validate.mjs" schema "$name" "$OUT/$name.json"
done
node "$ASHLAR_ROOT/examples/validate.mjs" schema check "$OUT/check-first.json"
node "$ASHLAR_ROOT/examples/validate.mjs" schema check "$OUT/check-shrink.json"
node "$ASHLAR_ROOT/examples/validate.mjs" schema onboard "$OUT/onboard-check.json"

if [ -n "${REHEARSE:-}" ]; then
  say "Rehearse's own list --affected, reading Ashlar's answer"
  (cd "$CLONE" && node "$ASHLAR_BIN" rehearse >rehearse.yaml && printf 'base: main\n' >>rehearse.yaml)
  (cd "$CLONE" && $REHEARSE list --affected apps/desktop/src/features/ideas/ideas-copy.ts --json) >"$OUT/rehearse-list.json"
  node -e 'const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); if (r.by !== "graph") { console.error("Rehearse did not use Ashlar: " + r.said); process.exit(1); } const why = r.refused[0] ? " (" + r.refused[0].says + ")" : ""; console.log("rehearse list --affected read Ashlar’s " + r.graph.split(" ").at(-1) + ", by " + r.by + "; flows refused: " + r.refused.length + why + ".");' "$OUT/rehearse-list.json"
fi

printf '\nKurvball ran on Ashlar. The clone is %s, its answers in %s.\n' "$CLONE" "$OUT"
