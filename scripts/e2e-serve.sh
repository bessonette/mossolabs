#!/bin/bash
# npm run e2e:serve [-- --no-seed]
#
# Starts the e2e stack in the foreground and leaves it up (Ctrl+C stops it):
#   API     http://127.0.0.1:8010   (DB_DATABASE=server/database/e2e.sqlite)
#   Client  http://127.0.0.1:5174   (VITE_API_URL -> the API above)
#   Turnstile stand-in http://127.0.0.1:8012 (e2e/turnstile-stand-in.mjs; the API's TURNSTILE_URL)
# E2E_API_PORT / E2E_CLIENT_PORT / E2E_TURNSTILE_PORT override the ports (same variables as playwright.config.ts).
# so `npm run shot:live -- /path` (and `npm run e2e`, which reuses running
# servers outside CI) can screenshot it, many at once, in a few seconds.
#
# Reseeds e2e.sqlite first (migrate:fresh --seed) under the same lock directory
# as e2e/global-setup.ts, and releases the lock once seeded. --no-seed skips it.
#
# KEEP THE ENV IN SYNC with the webServer entries in playwright.config.ts.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
API_PORT=${E2E_API_PORT:-8010}
CLIENT_PORT=${E2E_CLIENT_PORT:-5174}
TURNSTILE_PORT=${E2E_TURNSTILE_PORT:-8012}
E2E_DB=$ROOT/server/database/e2e.sqlite
LOCK=$E2E_DB.lock

for port in $API_PORT $CLIENT_PORT $TURNSTILE_PORT; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
    echo "port $port is already in use (an e2e stack already up?) -- npm run shot:live can use it as is" >&2
    exit 1
  fi
done

if [ "${1:-}" != "--no-seed" ]; then
  waited=0
  until mkdir "$LOCK" 2>/dev/null; do
    # Same rule as global-setup.ts: a lock older than 15 minutes is stale.
    if [ -d "$LOCK" ] && [ $(( $(date +%s) - $(stat -c %Y "$LOCK") )) -gt 900 ]; then
      echo "removing stale lock: $LOCK"; rm -rf "$LOCK"; continue
    fi
    [ $waited -eq 0 ] && echo "another e2e run holds the database lock; waiting..."
    waited=$((waited + 1))
    [ $waited -gt 600 ] && { echo "timed out waiting for $LOCK" >&2; exit 1; }
    sleep 1
  done
  trap 'rm -rf "$LOCK"' EXIT
  touch "$E2E_DB"
  (cd server && DB_DATABASE=$E2E_DB ASSETS_PREFIX=e2e-assets php artisan migrate:fresh --seed --force --no-interaction)
  rm -rf "$LOCK"; trap - EXIT
fi

pids=()
cleanup() { kill -TERM "${pids[@]}" 2>/dev/null || true; wait 2>/dev/null || true; }
trap cleanup EXIT INT TERM

E2E_TURNSTILE_PORT=$TURNSTILE_PORT node e2e/turnstile-stand-in.mjs &
pids+=($!)

(cd server && exec env \
  DB_DATABASE="$E2E_DB" \
  ASSETS_PREFIX=e2e-assets \
  DB_BUSY_TIMEOUT=5000 \
  DB_TRANSACTION_MODE=IMMEDIATE \
  APP_URL="http://127.0.0.1:$API_PORT" \
  CORS_ALLOWED_ORIGINS="http://127.0.0.1:$CLIENT_PORT" \
  FRONTEND_URL="http://127.0.0.1:$CLIENT_PORT" \
  CACHE_STORE=array \
  QUEUE_CONNECTION=sync \
  MAIL_MAILER=log \
  TURNSTILE_URL="http://127.0.0.1:$TURNSTILE_PORT/siteverify" \
  php artisan serve --no-reload --host=127.0.0.1 --port=$API_PORT) &
pids+=($!)

(cd client && exec env \
  VITE_API_URL="http://127.0.0.1:$API_PORT/api" \
  VITE_CACHE_DIR=node_modules/.vite-e2e \
  VITE_DEVTOOLS=off \
  npx vite --host 127.0.0.1 --port $CLIENT_PORT --strictPort) &
pids+=($!)

echo "e2e stack: api http://127.0.0.1:$API_PORT  web http://127.0.0.1:$CLIENT_PORT  turnstile stand-in :$TURNSTILE_PORT  (Ctrl+C to stop)"
wait -n "${pids[@]}"
