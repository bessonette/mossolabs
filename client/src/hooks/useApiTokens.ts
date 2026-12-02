import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { ApiToken, StoreApiTokenBody } from '@/lib/api-client/types'

export type { ApiToken, StoreApiTokenBody }

/** My API tokens live under the user (`['user']` is `GET /user`), so logout's `clear()` drops them too. */
export const apiTokenKeys = {
  list: () => ['user', 'tokens'] as const,
}

/** GET /user/tokens — my API tokens for agents, newest first. `token` (the secret) is always null here. */
export const useApiTokens = () =>
  useQuery({
    queryKey: apiTokenKeys.list(),
    queryFn: () => apiFetch<ApiToken[]>('/user/tokens'),
  })

/**
 * POST /user/tokens {name, agency, expires_in_days} → the token WITH its secret, the only time
 * the API returns it. Keep it in component state until the user is done; it never goes into the
 * list's cache (the list is refetched instead), and `gcTime: 0` drops the finished mutation.
 * 422s land on `name`, `agency` (not one of yours) and `expires_in_days`.
 */
export const useCreateApiToken = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreApiTokenBody) => apiFetch<ApiToken>('/user/tokens', { method: 'POST', ...jsonBody(body) }),
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apiTokenKeys.list() }),
  })
}

/** DELETE /user/tokens/{id} — it stops working at once. */
export const useRevokeApiToken = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/user/tokens/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apiTokenKeys.list() }),
  })
}
