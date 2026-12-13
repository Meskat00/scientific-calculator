#!/usr/bin/env bash
# Builds the Windows desktop version (a single portable .exe) from the web build.
# Run from the repository root after `npm run build`:  bash desktop/build.sh
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/desktop"
version="$(node -p "require('$root/package.json').version")"
rm -rf web && mkdir web
cp -r "$root/dist/." web/
find web -name '*.map' -delete
# Windows icon and version details, compiled into a resource file.
go run github.com/tc-hib/go-winres@v0.3.3 make --product-version "$version.0" --file-version "$version.0" --arch amd64
mkdir -p "$root/release"
out="$root/release/APhysicistsPerspective-ScientificCalculator-$version-windows-x64.exe"
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-H windowsgui -s -w" -o "$out" .
echo "Built $out"
