#!/bin/bash
# Synthetic rendering checks, headless. Never pass --target web here: it makes the CLI run cargo in its own checkout.
set -u
S=$(cd "$(dirname "$0")/.." && pwd); cli=${NSH_CLI:-nsh}; mkdir -p "$S/logs"
one() { # name style width height drawer scores
  local d="$S/build/demo-$1"; mkdir -p "$d"
  cp "$S"/src/{Plugin.tsx,config.ts} "$S"/test/render.test.tsx "$d/"; cp "$S/test/Demo.tsx" "$d/App.tsx"; cp "$S/../legacy/common/native.d.ts" "$d/"
  echo "export const packed: unknown = $(cat "$S/styles/$2.json");" > "$d/style.generated.ts" # our own checked-in styles
  echo "export const size = { w: $3, h: $4, drawer: $5, scores: $6 };" > "$d/size.ts"
  if (cd "$d" && timeout 50 "$cli" test render.test.tsx) > "$S/logs/check-$1.log" 2>&1; then echo "$1 ok"; else echo "$1 FAILED"; tail -12 "$S/logs/check-$1.log" | cut -c1-240; return 1; fi
}
fail=0; pids=()
one desktop-default default 1440 900 false true & pids+=($!)
one phone-large pine-large 390 844 false true & pids+=($!)
one tv-compact plum-compact 1920 1080 false false & pids+=($!)
one drawer default 1280 720 true true & pids+=($!)
for p in "${pids[@]}"; do wait "$p" || fail=1; done
exit $fail
