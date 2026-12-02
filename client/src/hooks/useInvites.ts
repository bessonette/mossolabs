import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { AcceptInviteBody, Agency, InvitePreview } from '@/lib/api-client/types'
import { agencyKeys } from './useAgencies'

export type { AcceptInviteBody, InvitePreview }

/**
 * GET /invites/{token} (public): what the invite page shows. 404 for an unknown token;
 * `valid: false` once it is expired, revoked or used up. `agency: null` = a staff invite (the
 * person founds a new agency and must name it); otherwise it joins `agency` as `role`.
 */
export const useInvitePreview = (token: string) =>
  useQuery({
    queryKey: ['invites', 'preview', token],
    queryFn: () => apiFetch<InvitePreview>(`/invites/${encodeURIComponent(token)}`),
    enabled: !!token,
  })

/**
 * POST /invites/{token}/accept — a signed-in user uses an invite (`agency_name` only for a staff
 * invite). Returns the agency joined or founded. 422 on `invite_token` (no longer usable, or
 * already a member) or `email` (the invite names another address).
 */
export const useAcceptInvite = (token: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: AcceptInviteBody) =>
      apiFetch<Agency>(`/invites/${encodeURIComponent(token)}/accept`, { method: 'POST', ...jsonBody(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agencyKeys.all }),
  })
}
