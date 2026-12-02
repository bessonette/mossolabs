import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { AgencyRole, Member, UpdateMemberBody } from '@/lib/api-client/types'
import { agencyKeys } from './useAgencies'

export type { AgencyRole, Member, UpdateMemberBody }

const base = (agency: string) => `/agencies/${encodeURIComponent(agency)}/members`

/** Query keys, under the agency: `['agencies', slug, 'members']`. */
export const memberKeys = {
  all: (agency: string) => [...agencyKeys.detail(agency), 'members'] as const,
}

/** GET …/members — any member can see who is in the agency. Owners, then admins, then members, by name. */
export const useMembers = (agency: string) =>
  useQuery({ queryKey: memberKeys.all(agency), queryFn: () => apiFetch<Member[]>(base(agency)) })

/**
 * PATCH …/members/{userId} {role} — owners and admins. Only an owner changes who the owners are
 * (403); the last owner can't be demoted (422 on `role`). Show those messages; don't pre-empt them.
 */
export const useUpdateMemberRole = (agency: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, role }: { userId: number } & UpdateMemberBody) =>
      apiFetch<Member>(`${base(agency)}/${userId}`, { method: 'PATCH', ...jsonBody({ role }) }),
    // The role also decides workspace visibility: refresh the whole agency.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agencyKeys.all }),
  })
}

/**
 * DELETE …/members/{userId} — managers remove others; anyone removes themselves (leave). Removing an
 * owner takes an owner (403); the last owner can't go (422 on `role`). 204.
 */
export const useRemoveMember = (agency: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: number) => apiFetch<void>(`${base(agency)}/${userId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agencyKeys.all }),
  })
}
