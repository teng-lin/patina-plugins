#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NSH_CLI="${NSH_CLI:-nsh}"
for layout in src examples/*; do node cli.mjs all "$layout"; done
npm test
node legacy/build.mjs --verify
node --experimental-vm-modules legacy/smoke.mjs
bash tools/native.sh
node --test styles/test/config.test.mjs
bash styles/test/render.sh
python3 -m unittest discover -s tools
