#!/bin/bash
# postCreateCommand: install everything and give the app a seeded SQLite database.
# Every step is safe to re-run (bash .devcontainer/post-create.sh).
set -euo pipefail
cd "$(dirname "$0")/.."

# Repo-root tooling (Playwright, Bruno); its postinstall installs client/ deps.
npm install --no-audit --no-fund

(
  cd server
  composer install --no-interaction
  [ -f .env ] || cp .env.example .env
  grep -q '^APP_KEY=base64:' .env || php artisan key:generate --no-interaction
  if [ -f database/database.sqlite ]; then
    php artisan migrate --force --no-interaction
  else
    touch database/database.sqlite
    php artisan migrate --seed --force --no-interaction
  fi
)

# Chromium for Playwright (its system libraries are in the image).
npx playwright install chromium
