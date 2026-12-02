import { notFound, redirect } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { agencyQueryOptions } from '@/hooks/useAgencies'
import { userQueryOptions } from '@/hooks/useAuth'
import type { Agency } from '@/lib/api-client/types'
import { canManage, isOwner } from '@/lib/constants'
import { LOGIN_PATH, getAuthToken, isApiError } from './api'

/**
 * `beforeLoad` guards shared by every route, so no route file carries its own token check.
 * They only look at whether a token is stored; the API still checks it on every request (a stale
 * token 401s and apiFetch sends the user to /login).
 *
 *   export const Route = createFileRoute('/agencies')({ beforeLoad: requireAuth, component: … })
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

/**
 * The agency for a `/a/$agency/*` loader, through its query (shared with `useAgency`). The API
 * answers 404 both for an unknown slug and for an agency you don't belong to; either way the
 * route renders the not-found state.
 */
export const loadAgency = async (queryClient: QueryClient, slug: string): Promise<Agency> => {
  try {
    return await queryClient.ensureQueryData(agencyQueryOptions(slug))
  } catch (e) {
    if (isApiError(e) && e.status === 404) throw notFound()
    throw e
  }
}

/**
 * Owners and admins only (invites, activity, settings): members go to the agency's workspaces.
 * The API's policies are the real check (403); this keeps members off pages they can't use.
 *
 *   loader: ({ context, params }) => requireManager(context.queryClient, params.agency)
 */
export const requireManager = async (queryClient: QueryClient, slug: string) => {
  const agency = await loadAgency(queryClient, slug)
  if (!canManage(agency.role)) throw redirect({ to: '/a/$agency', params: { agency: slug } })
  return agency
}

/**
 * Owners only (billing): everyone else goes to the agency's workspaces. The API's policy is the
 * real check (403 for an admin or member).
 *
 *   loader: ({ context, params }) => requireOwner(context.queryClient, params.agency)
 */
export const requireOwner = async (queryClient: QueryClient, slug: string) => {
  const agency = await loadAgency(queryClient, slug)
  if (!isOwner(agency.role)) throw redirect({ to: '/a/$agency', params: { agency: slug } })
  return agency
}
