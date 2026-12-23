import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody, queryString } from '@/lib/api'
import type { Grant, Invite, InviteStatus, StaffAgency, StaffOverview, StaffUser, StoreGrantBody, StoreInviteBody, UsageInvoice, UsageInvoiceStatus } from '@/lib/api-client/types'
import { agencyKeys } from './useAgencies'

export type { Grant, Invite, InviteStatus, StaffAgency, StaffOverview, StaffUser, StoreGrantBody, StoreInviteBody, UsageInvoice, UsageInvoiceStatus }

/** Query keys, all under `['staff']`; mutations invalidate the prefix (counts change too). */
export const staffKeys = {
  all: ['staff'] as const,
  overview: () => ['staff', 'overview'] as const,
  users: (q = '') => ['staff', 'users', q] as const,
  agencies: (q = '') => ['staff', 'agencies', q] as const,
  invites: () => ['staff', 'invites'] as const,
  grants: (agency: string) => ['staff', 'grants', agency] as const,
  usage: (status?: UsageInvoiceStatus) => ['staff', 'usage', status ?? 'open'] as const,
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

const grantsPath = (agency: string) => `/staff/agencies/${encodeURIComponent(agency)}/grants`

/** GET /staff/agencies/{slug}/grants — every grant the agency has had, newest first (ended and revoked too). */
export const useStaffGrants = (agency: string | null) =>
  useQuery({
    queryKey: staffKeys.grants(agency ?? ''),
    queryFn: () => apiFetch<Grant[]>(grantsPath(agency!)),
    enabled: !!agency,
  })

/**
 * After a grant changes: the staff lists (the agency's status), and the agency itself in case this
 * staff user is also one of its members.
 */
const useInvalidateGrants = (agency: string) => {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: staffKeys.all }),
      queryClient.invalidateQueries({ queryKey: agencyKeys.detail(agency) }),
    ])
}

/** POST /staff/agencies/{slug}/grants {plan?, limits?, note, ends_at?} — replaces the agency's current grant. */
export const useCreateGrant = (agency: string) => {
  const invalidate = useInvalidateGrants(agency)
  return useMutation({
    mutationFn: (body: StoreGrantBody) => apiFetch<Grant>(grantsPath(agency), { method: 'POST', ...jsonBody(body) }),
    onSuccess: invalidate,
  })
}

/** DELETE /staff/agencies/{slug}/grants/{id} — stops it at once; the agency falls back to its subscription, trial or read-only. */
export const useRevokeGrant = (agency: string) => {
  const invalidate = useInvalidateGrants(agency)
  return useMutation({
    mutationFn: (id: number) => apiFetch<Grant>(`${grantsPath(agency)}/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

/** GET /staff/usage-invoices[?status=] — months over their allowance; by default the held and failed ones. */
export const useStaffUsageInvoices = (status?: UsageInvoiceStatus) =>
  useQuery({
    queryKey: staffKeys.usage(status),
    queryFn: () => apiFetch<UsageInvoice[]>(`/staff/usage-invoices${queryString({ status })}`),
    placeholderData: keepPreviousData,
  })

/** POST /staff/usage-invoices/{id}/release, or …/waive {note}: invoice it, or not. */
export const useDecideUsageInvoice = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, action, note }: { id: number; action: 'release' | 'waive'; note?: string }) =>
      apiFetch<UsageInvoice>(`/staff/usage-invoices/${id}/${action}`, { method: 'POST', ...jsonBody(action === 'waive' ? { note } : {}) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['staff', 'usage'] }),
  })
}
