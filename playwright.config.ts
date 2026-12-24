import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'

// E2E runs against ITS OWN sqlite database and its own ports so it never
// touches the dev servers you have running (5173 / 8000) or database.sqlite.
//
//   API     http://127.0.0.1:8010   (php artisan serve, DB_DATABASE=e2e.sqlite)
//   Client  http://127.0.0.1:5174   (vite, VITE_API_URL -> the API above)
//
// e2e/global-setup.ts does migrate:fresh --seed on e2e.sqlite before the run.
// scripts/e2e-serve.sh (`npm run e2e:serve`) starts the same two servers by hand: keep
// its env in sync with the webServer entries below.
//
// Ports: E2E_API_PORT / E2E_CLIENT_PORT override the defaults (8010 / 5174), e.g. when another
// project already serves 5174. Outside CI Playwright REUSES whatever answers on these ports, so a
// foreign server there would silently be tested instead of this app: pick free ports.
//   E2E_API_PORT=8020 E2E_CLIENT_PORT=5184 npm run e2e
const port = (name: string, fallback: number) => {
  const v = Number(process.env[name])
  return Number.isInteger(v) && v > 0 ? v : fallback
}
export const E2E_API_PORT = port('E2E_API_PORT', 8010)
export const E2E_CLIENT_PORT = port('E2E_CLIENT_PORT', 5174)
/** e2e/turnstile-stand-in.mjs: answers for Cloudflare Turnstile, so the suite never calls Cloudflare. */
export const E2E_TURNSTILE_PORT = port('E2E_TURNSTILE_PORT', 8012)
export const E2E_DB = resolve(__dirname, 'server/database/e2e.sqlite')
export const API_URL = `http://127.0.0.1:${E2E_API_PORT}/api`

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.artifacts',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${E2E_CLIENT_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: 'node e2e/turnstile-stand-in.mjs',
      cwd: __dirname,
      url: `http://127.0.0.1:${E2E_TURNSTILE_PORT}/`,
      reuseExistingServer: !process.env.CI,
      env: { E2E_TURNSTILE_PORT: String(E2E_TURNSTILE_PORT) },
      timeout: 10_000,
    },
    {
      command: `php artisan serve --no-reload --host=127.0.0.1 --port=${E2E_API_PORT}`,
      cwd: resolve(__dirname, 'server'),
      url: `http://127.0.0.1:${E2E_API_PORT}/up`,
      reuseExistingServer: !process.env.CI,
      env: {
        DB_DATABASE: E2E_DB,
        // Its own folder for uploaded images too (the seeder empties it): never the dev stack's.
        ASSETS_PREFIX: 'e2e-assets',
        // Parallel workers share one SQLite file: wait for locks (ms) and take the write lock at
        // BEGIN, so concurrent sign-ups/uploads queue instead of failing with "database is locked".
        DB_BUSY_TIMEOUT: '5000',
        DB_TRANSACTION_MODE: 'IMMEDIATE',
        APP_URL: `http://127.0.0.1:${E2E_API_PORT}`,
        // CORS is locked to configured origins; the E2E client is one of them.
        CORS_ALLOWED_ORIGINS: `http://127.0.0.1:${E2E_CLIENT_PORT}`,
        FRONTEND_URL: `http://127.0.0.1:${E2E_CLIENT_PORT}`,
        // Suite logs in many times per minute from one IP; don't trip throttle:auth.
        CACHE_STORE: 'array',
        // Queued jobs run inline, so e2e and `npm run shot` see their effects without a worker.
        QUEUE_CONNECTION: 'sync',
        // Never send real mail from the suite, whatever .env says.
        MAIL_MAILER: 'log',
        // Turnstile checks go to the stand-in, never to Cloudflare.
        TURNSTILE_URL: `http://127.0.0.1:${E2E_TURNSTILE_PORT}/siteverify`,
      },
      timeout: 30_000,
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${E2E_CLIENT_PORT} --strictPort`,
      cwd: resolve(__dirname, 'client'),
      url: `http://127.0.0.1:${E2E_CLIENT_PORT}`,
      reuseExistingServer: !process.env.CI,
      env: { VITE_API_URL: API_URL, VITE_CACHE_DIR: 'node_modules/.vite-e2e', VITE_DEVTOOLS: 'off' },
      timeout: 60_000,
    },
  ],
})
