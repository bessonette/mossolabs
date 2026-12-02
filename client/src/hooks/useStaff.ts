import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody, queryString } from '@/lib/api'
import type { Invite, InviteStatus, StaffAgency, StaffOverview, StaffUser, StoreInviteBody } from '@/lib/api-client/types'

export type { Invite, InviteStatus, StaffAgency, StaffOverview, StaffUser, StoreInviteBody }

/** Query keys, all under `['staff']`; mutations invalidate the prefix (counts change too). */
export const staffKeys = {
  all: ['staff'] as const,
  overview: () => ['staff', 'overview'] as const,
  users: (q = '') => ['staff', 'users', q] as const,
  agencies: (q = '') => ['staff', 'agencies', q] as const,
  invites: () => ['staff', 'invites'] as const,
}

/** GET /staff/overview — installation-wide counts. */
export const useStaffOverview = () =>
  useQuery({ queryKey: staffKeys.overview(), queryFn: () => apiFetch<StaffOverview>('/staff/overview') })

/** GET /staff/users?q= — newest first; `q` matches name or email. */
export const useStaffUsers = (q = '') => {
  const term = q.trim()
  return useQuery({
    queryKey: staffKeys.users(term),
    queryFn: () => apiFetch<StaffUser[]>(`/staff/users${queryString({ q: term })}`),
    placeholderData: keepPreviousData,
  })
}

/** PATCH /staff/users/{id} {is_staff}. 422 on `is_staff` for self-demotion or the last staff user. */
export const useSetStaff = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, is_staff }: { id: number; is_staff: boolean }) =>
      apiFetch<StaffUser>(`/staff/users/${id}`, { method: 'PATCH', ...jsonBody({ is_staff }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKeys.all }),
  })
}

/** GET /staff/agencies?q= — newest first, with owners and sizes; `q` matches the name. */
export const useStaffAgencies = (q = '') => {
  const term = q.trim()
  return useQuery({
    queryKey: staffKeys.agencies(term),
    queryFn: () => apiFetch<StaffAgency[]>(`/staff/agencies${queryString({ q: term })}`),
    placeholderData: keepPreviousData,
  })
}

/** GET /staff/invites — every staff invite (one founds a new agency), newest first, with its derived `status`. */
export const useStaffInvites = () =>
  useQuery({ queryKey: staffKeys.invites(), queryFn: () => apiFetch<Invite[]>('/staff/invites') })

/** POST /staff/invites {email?, max_uses?, expires_in_days?}: whoever uses it founds a new agency. No email is sent: show the returned `url` so staff can copy it. */
export const useCreateInvite = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreInviteBody) => apiFetch<Invite>('/staff/invites', { method: 'POST', ...jsonBody(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKeys.all }),
  })
}

/** DELETE /staff/invites/{id} — revokes it (the row stays, status `revoked`). */
export const useRevokeInvite = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<Invite>(`/staff/invites/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKeys.all }),
  })
}
