#!/bin/bash
# Usage: npm run shot -- /projects          (own seeded stack; see e2e/shot.spec.ts for env options)
#        npm run shot:live -- /projects     (SHOT_LIVE=1: reuse running 8010/5174 servers, no reseed, no lock)
# Ports: E2E_API_PORT / E2E_CLIENT_PORT (see playwright.config.ts).
set -euo pipefail
cd "$(dirname "$0")/.."
CONFIG=playwright.config.ts
[ -n "${SHOT_LIVE:-}" ] && CONFIG=playwright.live.config.ts
SHOT_PATH="${1:?usage: npm run shot -- /route}" npx playwright test --config "$(pwd)/$CONFIG" e2e/shot.spec.ts --reporter=line
