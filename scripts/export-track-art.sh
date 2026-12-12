#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
npm --prefix web run build:wasm
swiftc -parse-as-library Sources/TurboMietteCore/*.swift scripts/track-art.swift -o "$temp/guide"
"$temp/guide" > "$temp/routes.json"
node scripts/export-track-art.mjs "$temp/routes.json"
