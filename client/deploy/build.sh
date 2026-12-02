#!/usr/bin/env bash
# Laravel Cloud build command for the client application (app.mossolabs.example):
#
#   bash deploy/build.sh
#
# The client is its own Cloud application (Node runtime, root directory `client/`);
# the API is a second one (root directory `server/`). The start command is
# `node deploy/serve.mjs`, which serves what this leaves in dist/.
#
# VITE_API_URL is required and has no default: it is baked into the bundle, and a
# default is the value that quietly ships a build calling the wrong API. It must be
# the API's base INCLUDING /api (e.g. https://api.mossolabs.example/api), because
# src/lib/api.ts appends paths to it. Cloud hands build commands their variables in
# a .env file, so it is read from there when it is not already in the environment.
# The committed client/.env (127.0.0.1, for local dev) is rejected on purpose.
#
# Node 22 (package.json engines): Cloud defaults new environments to a newer
# Node, so select 22 under the environment's Runtime settings.
set -euo pipefail
cd "$(dirname "$0")/.."

read_env() {
  [ -f .env ] && sed -n "s/^$1=//p" .env | tail -n1 | sed 's/^"\(.*\)"$/\1/'
}

export VITE_API_URL="${VITE_API_URL:-$(read_env VITE_API_URL || true)}"

case "$VITE_API_URL" in
  https://localhost* | https://127.0.0.1* ) bad="points at this machine" ;;
  https://*/api) bad="" ;;
  "") bad="is not set" ;;
  *) bad="must be https:// and end in /api" ;;
esac
if [ -n "$bad" ]; then
  echo "VITE_API_URL ${bad} (got '${VITE_API_URL}')." >&2
  echo "Set it on the Cloud environment to the API base, e.g. https://api.mossolabs.example/api" >&2
  echo "Looked in the environment and in $(pwd)/.env ($([ -f .env ] && echo present || echo absent))." >&2
  exit 1
fi

echo "Building the client against VITE_API_URL=${VITE_API_URL}"

# --include=dev: Cloud sets NODE_ENV=production, which would make npm skip the
# devDependencies the build needs (vite, typescript, tailwind…). An exported
# VITE_API_URL also outranks every .env file Vite would otherwise read.
npm ci --include=dev --audit false --fund false
npm run build

# Read by deploy/serve.mjs for the Content-Security-Policy (connect-src).
node -e 'require("fs").writeFileSync("dist/.mossolabs-build.json", JSON.stringify({ api_url: process.argv[1] }) + "\n")' "$VITE_API_URL"

echo "dist/ is ready:"
ls dist
