#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
(
 cd native/mosaic
 "${NSH_CLI:-nsh}" build --split App.tsx -o "$root/.build/native"
 "$root/node_modules/.bin/tsc" --noEmit -p .
)
mkdir -p dist/mosaic
cp .build/native/Plugin.js dist/mosaic/
node --input-type=module <<'JS'
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const config=JSON.parse(readFileSync("native/mosaic/plugin.json"));
const sha256=createHash("sha256").update(readFileSync("dist/mosaic/Plugin.js")).digest("hex");
writeFileSync("dist/mosaic/manifest.json",JSON.stringify({...config,api:2,sha256})+"\n");
JS
node styles/pack.mjs styles/styles/default.json dist/compact
node styles/pack.mjs styles/styles/pine-large.json dist/pine
