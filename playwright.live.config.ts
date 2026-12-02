import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// `npm run shot:live -- /path`: screenshot against servers that are ALREADY
// running on the e2e ports (8010 / 5174, or E2E_API_PORT / E2E_CLIENT_PORT), without reseeding e2e.sqlite or
// taking the database lock. Many of these can run at once — the point is to
// let several agents look at pages concurrently while one shared stack serves
// them. Start the stack with `npm run e2e:serve` first (scripts/e2e-serve.sh:
// reseeds e2e.sqlite, then keeps both servers up until Ctrl+C).
export default defineConfig({
  ...base,
  globalSetup: undefined,
  globalTeardown: undefined,
  webServer: undefined,
  // Concurrent runs raced on one artifacts folder (ENOENT on the trace dir), so:
  // nothing is written on failure, and what little Playwright still writes goes
  // to a per-process directory.
  outputDir: `./e2e/.artifacts-live/${process.pid}`,
  use: { ...base.use, trace: 'off', screenshot: 'off', video: 'off' },
})
