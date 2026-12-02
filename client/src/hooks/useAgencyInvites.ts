import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { Invite, StoreAgencyInviteBody } from '@/lib/api-client/types'
import { agencyKeys } from './useAgencies'

export type { Invite, StoreAgencyInviteBody }

const base = (agency: string) => `/agencies/${encodeURIComponent(agency)}/invites`

/** Query keys, under the agency: `['agencies', slug, 'invites']`. */
export const agencyInviteKeys = {
  all: (agency: string) => [...agencyKeys.detail(agency), 'invites'] as const,
}

/** GET …/invites — owners and admins. Newest first, with each invite's `status`. */
export const useAgencyInvites = (agency: string) =>
  useQuery({ queryKey: agencyInviteKeys.all(agency), queryFn: () => apiFetch<Invite[]>(base(agency)) })

/**
 * POST …/invites {role, email?, max_uses?, expires_in_days?} — owners and admins. No email is sent:
 * show the returned `url` so they can copy it. An email that is already a member: 422 on `email`.
 */
export const useCreateAgencyInvite = (agency: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreAgencyInviteBody) => apiFetch<Invite>(base(agency), { method: 'POST', ...jsonBody(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agencyKeys.detail(agency) }),
  })
}

/** DELETE …/invites/{id} — revokes it (the row stays, status `revoked`). */
export const useRevokeAgencyInvite = (agency: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<Invite>(`${base(agency)}/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agencyKeys.detail(agency) }),
  })
}
