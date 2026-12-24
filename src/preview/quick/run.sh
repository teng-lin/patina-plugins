#!/usr/bin/env bash
# bash quick/run.sh           the shared cases in Node and in NSH's QuickJS
# bash quick/run.sh --prove   also breaks the real SDK and one contributor in a copy: QuickJS must fail each time
# Needs Node 22.18+ and NSH 0.9.0 (NSH_CLI, or nsh on PATH). Runs in a temporary copy, so nothing is written here.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); nsh=$(command -v "${NSH_CLI:-nsh}") || { echo "quick: set NSH_CLI to NSH 0.9.0" >&2; exit 1; }
nsh=$(realpath "$nsh"); work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
copy() { mkdir -p "$1/samples" "$1/quick"; cp -r "$here/../sdk" "$1/"; cp -r "$here"/../samples/fresh-{cinema,guide,watch,widget} "$1/samples/"; cp "$here"/{cases.ts,lifecycle.ts,App.tsx,quick.test.tsx} "$1/quick/"; }
quickjs() { (cd "$1/quick" && timeout 60 "$nsh" test "${@:2}" quick.test.tsx) > "$1/log" 2>&1; }

timeout 60 node --test "$here/cases.test.mjs" > "$work/node.log" 2>&1 || { cat "$work/node.log"; exit 1; }
echo "ok   Node $(node --version), V8"
copy "$work/real"
quickjs "$work/real" || { cat "$work/real/log"; exit 1; }
# The line the app itself printed, so an empty or skipped run can't pass.
grep -F "PREVIEW quickjs cases=14 faults=4 failed=0" "$work/real/log" | head -1 | sed 's/^/ok   /'
copy "$work/release"
quickjs "$work/release" --release || { cat "$work/release/log"; exit 1; }
grep -m1 -F "PREVIEW quickjs cases=14 faults=4 failed=0" "$work/release/log" | sed "s/^/ok   release /"
[ "${1:-}" = --prove ] || exit 0

prove() { # name, file, pattern to replace, replacement, case that must fail
  local d="$work/$1"; copy "$d"
  node -e 'const fs=require("fs"),[f,a,b]=process.argv.slice(1),s=fs.readFileSync(f,"utf8"),r=new RegExp(a,"g");if((s.match(r)??[]).length!==1){console.error("quick: "+f+" changed; update this fault: "+a);process.exit(1)}fs.writeFileSync(f,s.replace(r,()=>b))' "$d/$2" "$3" "$4"
  if quickjs "$d"; then echo "BAD  $1: QuickJS still passed"; exit 1; fi
  grep -qF "FAIL case: $5" "$d/log" || { echo "BAD  $1: failed for another reason"; cat "$d/log"; exit 1; }
  echo "ok   $1: QuickJS failed \"$5\""
}
prove sdk-reuse sdk/index.ts 'spent\.has\(\s*intent\s*\)' 'false' "one press acts once and a new press acts again"
prove sdk-dispose sdk/index.ts 'disposed\s*=\s*true;' '' "closing mid-read ends the page and drops the press"
prove guide-empty samples/fresh-guide/index.ts 'card\.subtitle\s*===\s*undefined' '!card.subtitle' "opening shows each page and causes no effect"
