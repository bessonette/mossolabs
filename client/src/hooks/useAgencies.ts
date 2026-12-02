import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { Activity, Agency, AgencyRole, UpdateAgencyBody } from '@/lib/api-client/types'

export type { Activity, Agency, AgencyRole, UpdateAgencyBody }

/**
 * Query keys. Everything an agency owns lives under `['agencies', slug, …]` (workspaces, members,
 * invites, activity: see useWorkspaces / useMembers / useAgencyInvites), so invalidating
 * `agencyKeys.detail(slug)` refreshes the whole agency, and `agencyKeys.all` every agency.
 * The list of my agencies is the bare `['agencies']`.
 */
export const agencyKeys = {
  all: ['agencies'] as const,
  list: () => ['agencies'] as const,
  detail: (slug: string) => ['agencies', slug] as const,
  activity: (slug: string) => ['agencies', slug, 'activity'] as const,
}

/** GET /agencies — the agencies I belong to, by name, each with my `role`. */
export const agenciesQueryOptions = queryOptions({
  queryKey: agencyKeys.list(),
  queryFn: () => apiFetch<Agency[]>('/agencies'),
  staleTime: 30_000,
})

/** GET /agencies/{slug} — 404 when it doesn't exist OR I am not a member (the API doesn't say which). */
export const agencyQueryOptions = (slug: string) =>
  queryOptions({
    queryKey: [...agencyKeys.detail(slug), 'show'] as const,
    queryFn: () => apiFetch<Agency>(`/agencies/${encodeURIComponent(slug)}`),
    staleTime: 30_000,
  })

export const useAgencies = () => useQuery(agenciesQueryOptions)

/** The agency (loaded by the `/a/$agency` loader, so normally already cached). */
export const useAgency = (slug: string) => useQuery(agencyQueryOptions(slug))

/**
 * Whether the agency can be changed: false once it has no plan (read-only; the API answers 402).
 * True while the agency loads, so nothing flickers off; the API is the enforcer.
 */
export const useCanWrite = (slug: string): boolean => useAgency(slug).data?.billing.can_write ?? true

/** GET /agencies/{slug}/activity — owners and admins; the last 100 changes, newest first. */
export const useAgencyActivity = (slug: string) =>
  useQuery({
    queryKey: agencyKeys.activity(slug),
    queryFn: () => apiFetch<Activity[]>(`/agencies/${encodeURIComponent(slug)}/activity`),
  })

/** PATCH /agencies/{slug} {name} — owners and admins. The slug (and every URL) stays the same. */
export const useUpdateAgency = (slug: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateAgencyBody) =>
      apiFetch<Agency>(`/agencies/${encodeURIComponent(slug)}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (agency) => {
      queryClient.setQueryData(agencyQueryOptions(slug).queryKey, agency)
      return queryClient.invalidateQueries({ queryKey: agencyKeys.all })
    },
  })
}
