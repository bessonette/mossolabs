import { redirect } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { userQueryOptions } from '@/hooks/useAuth'
import { LOGIN_PATH, getAuthToken } from './api'

/**
 * `beforeLoad` guards shared by every route, so no route file carries its own token check.
 * They only look at whether a token is stored; the API still checks it on every request (a stale
 * token 401s and apiFetch sends the user to /login).
 *
 *   export const Route = createFileRoute('/projects')({ beforeLoad: requireAuth, component: … })
 *   export const Route = createFileRoute('/login')({ beforeLoad: requireGuest, component: … })
 *
 * A guard that needs the user (`requireStaff`) calls `requireAuth` first, then reads the user
 * through its query (`context.queryClient.ensureQueryData(userQueryOptions)`: cached after login,
 * so usually no request) and `throw redirect(...)`s.
 */
export const requireAuth = ({ location }: { location: { href: string } }) => {
  if (!getAuthToken()) {
    throw redirect({ href: `${LOGIN_PATH}?next=${encodeURIComponent(location.href)}` })
  }
}

/**
 * Where to go after login: the `?next=` the guard (or a 401) added, when it is a safe same-origin
 * path; otherwise null. Never follow `//host` or absolute URLs (open redirect).
 */
export const consumeNextParam = (search: string = typeof window === 'undefined' ? '' : window.location.search): string | null => {
  const next = new URLSearchParams(search).get('next')
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null
  return next
}

/** Inverse: logged-in users don't see /login, sign-up, forgot/reset password; they go to `?next=` or home. */
export const requireGuest = ({ location }: { location: { searchStr: string } }) => {
  if (getAuthToken()) throw redirect({ href: consumeNextParam(location.searchStr) ?? '/' })
}

/**
 * Staff only (`users.is_staff`): guests go to /login?next=…, everyone else to `/`. The API's
 * `staff` middleware is the real check (403 "Staff only."); this only keeps the pages away.
 *
 *   export const Route = createFileRoute('/staff')({ beforeLoad: requireStaff, … })
 */
export const requireStaff = async ({
  context,
  location,
}: {
  context: { queryClient: QueryClient }
  location: { href: string }
}) => {
  requireAuth({ location })
  const user = await context.queryClient.ensureQueryData(userQueryOptions)
  if (!user.is_staff) throw redirect({ to: '/' })
}
