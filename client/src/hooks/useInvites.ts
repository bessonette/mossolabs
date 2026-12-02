import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'
import type { InvitePreview } from '@/lib/api-client/types'

export type { InvitePreview }

/**
 * GET /invites/{token} (public): what the sign-up page shows. 404 for an unknown token;
 * `valid: false` once it is expired, revoked or used up.
 */
export const useInvitePreview = (token: string) =>
  useQuery({
    queryKey: ['invites', 'preview', token],
    queryFn: () => apiFetch<InvitePreview>(`/invites/${encodeURIComponent(token)}`),
    enabled: !!token,
  })
