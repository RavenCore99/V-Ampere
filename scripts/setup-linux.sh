#!/usr/bin/env bash
# For mounts where npm's executables lose the executable bit.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -e node_modules && ! -L node_modules ]]; then
  echo "Existing node_modules directory found. Use npm ci on a native Linux filesystem." >&2
  exit 1
fi
cache="${XDG_CACHE_HOME:-$HOME/.cache}/v-ampere"
mkdir -p "$cache"
deps=$(mktemp -d "$cache/deps.XXXXXXXX")
cp package.json package-lock.json "$deps/"
npm ci --prefix "$deps"
node "$deps/node_modules/electron/install.js"
ln -sfnT "$deps/node_modules" node_modules
