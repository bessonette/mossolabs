import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { Block, StoreBlockBody, UpdateBlockBody } from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { Block, StoreBlockBody, UpdateBlockBody }

const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/blocks`

/** `['agencies', agency, 'workspaces', workspace, 'blocks', …]`. */
export const blockKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'blocks'] as const,
  list: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'blocks', 'list'] as const,
  detail: (agency: string, workspace: string, id: number) =>
    [...workspaceKeys.owned(agency, workspace), 'blocks', 'detail', id] as const,
}

/** GET …/blocks — by name, each with its MJML (the editors need all of them to resolve includes). */
export const useBlocks = (agency: string, workspace: string) =>
  useQuery({
    queryKey: blockKeys.list(agency, workspace),
    queryFn: () => apiFetch<Block[]>(base(agency, workspace)),
  })

/** GET …/blocks/{id}. */
export const useBlock = (agency: string, workspace: string, id: number) =>
  useQuery({
    queryKey: blockKeys.detail(agency, workspace, id),
    queryFn: () => apiFetch<Block>(`${base(agency, workspace)}/${id}`),
  })

/** POST …/blocks {name, slug?} — the slug is fixed once created (422 when taken). */
export const useCreateBlock = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreBlockBody) => apiFetch<Block>(base(agency, workspace), { method: 'POST', ...jsonBody(body) }),
    onSuccess: (b) => {
      queryClient.setQueryData(blockKeys.detail(agency, workspace, b.id), b)
      return invalidateOwned(queryClient, agency, workspace)
    },
  })
}

/** PATCH …/blocks/{id} — send only what changes. */
export const useUpdateBlock = (agency: string, workspace: string, id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateBlockBody) =>
      apiFetch<Block>(`${base(agency, workspace)}/${id}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (b) => {
      queryClient.setQueryData(blockKeys.detail(agency, workspace, id), b)
      return invalidateOwned(queryClient, agency, workspace, blockKeys.detail(agency, workspace, id))
    },
  })
}

/** DELETE …/blocks/{id} — 204. Templates that include it then show a warning in the preview. */
export const useDeleteBlock = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => invalidateOwned(queryClient, agency, workspace, blockKeys.detail(agency, workspace, id)),
  })
}
