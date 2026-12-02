import { rmSync } from 'node:fs'
import { E2E_LOCK } from './global-setup'

// Releases the run lock taken in global-setup.ts so the next run can reseed.
export default function globalTeardown() {
  rmSync(E2E_LOCK, { recursive: true, force: true })
}
