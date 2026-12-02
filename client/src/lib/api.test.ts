import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiFetch, ApiError } from './api'

const respond = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })))

afterEach(() => vi.unstubAllGlobals())

describe('apiFetch errors', () => {
  it('keeps the 402 message and its code', async () => {
    respond(402, { message: 'This agency has no active plan, so it is read-only.', code: 'read_only' })
    const error = await apiFetch('/agencies/acme/workspaces', { method: 'POST' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 402, code: 'read_only', message: 'This agency has no active plan, so it is read-only.' })
  })

  it('has no code when the body has none', async () => {
    respond(422, { message: 'Invalid.', errors: { plan: ['Too small.'] } })
    const error = (await apiFetch('/x').catch((e: unknown) => e)) as ApiError
    expect(error.code).toBeUndefined()
    expect(error.fieldError('plan')).toBe('Too small.')
  })

  it('falls back to a sentence for a 402 without a message', async () => {
    respond(402, {})
    const error = (await apiFetch('/x').catch((e: unknown) => e)) as ApiError
    expect(error.message).toBe('The agency’s plan does not allow that.')
  })
})
