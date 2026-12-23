#!/usr/bin/env bash

# exit when any command fails
set -e

mode=${1:-production}
if [[ "$mode" != "production" && "$mode" != "development" ]]; then
  echo "Unknown build mode: $mode" >&2
  exit 1
fi

echo "Building shared packages"
pnpm run build:packages
echo "Building Rust layer"
pnpm run build:app:rs
echo "Building Typescript layer"
pnpm run build:app:compile
echo "Building web"
pnpm run build:web:bundle --mode "$mode"
echo "Building modules"
scripts/build-modules.sh "$mode"
