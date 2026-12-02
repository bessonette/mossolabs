import { execSync } from 'node:child_process'
import { closeSync, mkdirSync, openSync, rmSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { E2E_DB } from '../playwright.config'

// Fresh, seeded database for every run. Uses the same seeders as local dev
// (DatabaseSeeder), so the credentials in e2e/fixtures.ts are the seeded ones.
//
// Runs are serialised with a lock directory: two Playwright invocations at once
// (e.g. `npm run shot` from two terminals or agents) would reseed e2e.sqlite
// under each other and corrupt it ("database disk image is malformed"). The
// lock is held for the whole run and released in global-teardown.ts.
export const E2E_LOCK = `${E2E_DB}.lock`
const STALE_MS = 15 * 60_000
const WAIT_MS = 10 * 60_000

function acquireLock() {
  const deadline = Date.now() + WAIT_MS
  let warned = false
  for (;;) {
    try {
      mkdirSync(E2E_LOCK) // atomic: fails if another run holds it
      return
    } catch {
      let age = 0
      try {
        age = Date.now() - statSync(E2E_LOCK).mtimeMs
      } catch {
        continue // released between our attempts
      }
      if (age > STALE_MS) {
        console.warn(`[e2e] removing stale lock (${Math.round(age / 1000)}s old): ${E2E_LOCK}`)
        rmSync(E2E_LOCK, { recursive: true, force: true })
        continue
      }
      if (Date.now() > deadline) throw new Error(`[e2e] timed out waiting for ${E2E_LOCK}`)
      if (!warned) {
        console.log('[e2e] another run holds the database lock; waiting…')
        warned = true
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000)
    }
  }
}

export default function globalSetup() {
  acquireLock()
  try {
    closeSync(openSync(E2E_DB, 'a')) // touch: sqlite needs the file to exist
    execSync('php artisan migrate:fresh --seed --force --no-interaction', {
      cwd: resolve(__dirname, '../server'),
      stdio: 'inherit',
      env: { ...process.env, DB_DATABASE: E2E_DB, ASSETS_PREFIX: 'e2e-assets' },
    })
  } catch (err) {
    rmSync(E2E_LOCK, { recursive: true, force: true })
    throw err
  }
}
