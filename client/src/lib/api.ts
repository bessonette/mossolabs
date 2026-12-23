// API base URL, INCLUDING /api. Set VITE_API_URL in client/.env (local) or .env.local; production
// builds get it from deploy/build.sh. The server's CORS_ALLOWED_ORIGINS must list this app's origin.
//
// In dev, a page opened on a Captain Zevo hostname (https://mossolabs.localhost, or another
// checkout's https://<slug>.localhost) talks to that checkout's API at https://api.<host>:
// the http://127.0.0.1 URL in client/.env is not reachable from there.
function devProxyApiUrl(): string | null {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null
  const { protocol, hostname } = window.location
  return protocol === 'https:' && hostname.endsWith('.localhost') ? `https://api.${hostname}/api` : null
}

export const BASE_URL = devProxyApiUrl() ?? (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api')

/** The MCP server an agent talks to with an API token: the API's origin + `/mcp` (not under `/api`). */
export const MCP_URL = `${BASE_URL.replace(/\/+$/, '').replace(/\/api$/, '')}/mcp`

/** Where clients' websites load pop-ups from (server/routes/embed.php): the API's origin + `/e`. */
export const EMBED_URL = `${BASE_URL.replace(/\/+$/, '').replace(/\/api$/, '')}/e`

// ---- Token management -----------------------------------------------------------
// The API issues Sanctum bearer tokens (POST /login → access_token); the SPA is on another
// origin, so no cookies. The token lives in localStorage `auth_token`.
export const AUTH_TOKEN_KEY = 'auth_token'

export const getAuthToken = (): string | null => {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY)
  } catch {
    return null
  }
}

// Subscribers to token changes (login, logout, a 401, or another tab), so the UI can re-render on
// them: `useAuthToken()` in hooks/useAuth.ts reads the token through useSyncExternalStore.
const tokenListeners = new Set<() => void>()
const notifyToken = () => tokenListeners.forEach((l) => l())

export const setAuthToken = (token: string): void => {
  localStorage.setItem(AUTH_TOKEN_KEY, token)
  notifyToken()
}
export const removeAuthToken = (): void => {
  localStorage.removeItem(AUTH_TOKEN_KEY)
  notifyToken()
}
export const isLoggedIn = (): boolean => getAuthToken() !== null

/** Listen for token changes in this tab and others. Returns the unsubscribe function. */
export const subscribeAuthToken = (listener: () => void): (() => void) => {
  tokenListeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === AUTH_TOKEN_KEY || e.key === null) listener()
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  return () => {
    tokenListeners.delete(listener)
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}

/** Where a 401 sends the user (and what `requireAuth` redirects to). */
export const LOGIN_PATH = '/login'

// ---- Errors ---------------------------------------------------------------------
/**
 * Thrown by apiFetch for non-2xx responses. `message` is the server's message
 * when it sent one (Laravel: `message`, or `error`), so UI can show it directly.
 * `errors` holds Laravel 422 field errors: { field: [msg, ...] }. `code` is the machine-readable
 * reason some errors carry, e.g. a 402's `read_only` (the agency has no plan) or `limit_reached`.
 */
export class ApiError extends Error {
  readonly status: number
  readonly errors: Record<string, string[]>
  readonly body: unknown
  readonly code?: string

  constructor(status: number, message: string, body: unknown, errors: Record<string, string[]> = {}, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    this.errors = errors
    this.code = code
  }

  /** First field error, or the message. Handy for a single-line form error. */
  get firstError(): string {
    const first = Object.values(this.errors)[0]?.[0]
    return first ?? this.message
  }

  /** The first error for one field (`fieldError('email')`), for putting under an input. */
  fieldError(field: string): string | undefined {
    return this.errors[field]?.[0]
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError

const fallbackMessage = (status: number) => {
  if (status === 401) return 'Your session has expired. Please log in again.'
  if (status === 403) return "You don't have permission to do that."
  if (status === 402) return 'The agency’s plan does not allow that.'
  if (status === 404) return 'Not found.'
  if (status === 422) return 'Please check the form for errors.'
  if (status === 429) return 'Too many attempts. Please wait a moment.'
  return `API error: ${status}`
}

/**
 * When the API says the token is no longer valid, drop it and send the user to
 * /login?next=<here>. A hard navigation, so this file needn't import the router
 * and every cached query goes with the page.
 */
const handleUnauthorized = (tokenUsed: string | null) => {
  const current = getAuthToken()
  // No token (a guest request, e.g. a wrong password on /login is a 422 anyway), or the token
  // changed since the request went out (someone logged in meanwhile): nothing to do for this one.
  if (!current || current !== tokenUsed) return
  removeAuthToken()
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith(LOGIN_PATH)) {
    const next = encodeURIComponent(window.location.pathname + window.location.search)
    window.location.assign(`${LOGIN_PATH}?next=${next}`)
  }
}

// ---- Fetch ----------------------------------------------------------------------
/**
 * Authenticated JSON fetch against the API: `apiFetch<Workspace[]>('/agencies/acme/workspaces')`.
 *  - adds the Bearer token + JSON headers (a FormData body skips Content-Type so the
 *    browser can set the multipart boundary)
 *  - 204 / empty body resolves to undefined
 *  - non-2xx throws ApiError with the server message and 422 field errors
 *  - 401 clears the token and redirects to /login (unless already there)
 *
 * `T` must come from `@/lib/api-client/types` (generated from the API), never be declared inline.
 */
export const apiFetch = async <T = unknown>(path: string, options: RequestInit = {}): Promise<T> => {
  const { response, token } = await send(path, options)

  if (response.status === 204) return undefined as T
  const body = await readBody(response)
  if (!response.ok) throw toApiError(response, body, token)
  return body as T
}

/**
 * A file from the API (a zip, an export) as a Blob, with the same token, 401 handling and errors
 * as apiFetch: `const { blob, filename } = await apiBlob('/…/assets/zip')`. `filename` comes from
 * Content-Disposition when the browser may read it (CORS exposes it), else null.
 */
export const apiBlob = async (path: string, options: RequestInit = {}): Promise<{ blob: Blob; filename: string | null }> => {
  // Accept stays JSON, so Laravel answers an error as JSON; a success is the file whatever we accept.
  const { response, token } = await send(path, options)
  if (!response.ok) throw toApiError(response, await readBody(response), token)
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1] ?? null
  return { blob: await response.blob(), filename: filename ? decodeURIComponent(filename) : null }
}

async function send(path: string, options: RequestInit): Promise<{ response: Response; token: string | null }> {
  const token = getAuthToken()
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  return { response, token }
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function toApiError(response: Response, body: unknown, token: string | null): ApiError {
  if (response.status === 401) handleUnauthorized(token)
  const b = (body && typeof body === 'object' ? body : {}) as { message?: string; error?: string; errors?: Record<string, string[]>; code?: unknown }
  const message = b.message || b.error || fallbackMessage(response.status)
  return new ApiError(response.status, message, body, b.errors ?? {}, typeof b.code === 'string' ? b.code : undefined)
}

/** JSON body helper: `apiFetch('/agencies/acme/workspaces', { method: 'POST', ...jsonBody(values) })`. */
export const jsonBody = (data: unknown): Pick<RequestInit, 'body'> => ({ body: JSON.stringify(data) })

/** Multipart helper: `apiUpload('/user/avatar', { avatar: file })`. */
export const apiUpload = <T = unknown>(path: string, fields: Record<string, Blob | string>, options: RequestInit = {}) => {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  return apiFetch<T>(path, { method: 'POST', ...options, body: form })
}

/**
 * `?a=1&b=x` from an object, skipping null / undefined / '' (so an empty filter isn't sent):
 * `apiFetch<StaffUser[]>(`/staff/users${queryString({ q })}`)`. Empty → ''.
 */
export const queryString = (params: Record<string, string | number | boolean | null | undefined>): string => {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === '') continue
    sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}
