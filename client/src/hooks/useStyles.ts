import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { StoreStyleBody, Style, StyleSettings, UpdateStyleBody } from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { StoreStyleBody, Style, StyleSettings, UpdateStyleBody }

const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/styles`

/** `['agencies', agency, 'workspaces', workspace, 'styles', …]`. */
export const styleKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'styles'] as const,
  list: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'styles', 'list'] as const,
  detail: (agency: string, workspace: string, id: number) =>
    [...workspaceKeys.owned(agency, workspace), 'styles', 'detail', id] as const,
}

/** GET …/styles — the brand style first (`is_base`, always there), then the overlays by name. */
export const useStyles = (agency: string, workspace: string) =>
  useQuery({
    queryKey: styleKeys.list(agency, workspace),
    queryFn: () => apiFetch<Style[]>(base(agency, workspace)),
  })

/** GET …/styles/{id}. */
export const useStyle = (agency: string, workspace: string, id: number) =>
  useQuery({
    queryKey: styleKeys.detail(agency, workspace, id),
    queryFn: () => apiFetch<Style>(`${base(agency, workspace)}/${id}`),
  })

/** POST …/styles — a new overlay (only what differs from the brand). */
export const useCreateStyle = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreStyleBody) => apiFetch<Style>(base(agency, workspace), { method: 'POST', ...jsonBody(body) }),
    onSuccess: (s) => {
      queryClient.setQueryData(styleKeys.detail(agency, workspace, s.id), s)
      return invalidateOwned(queryClient, agency, workspace)
    },
  })
}

/** PATCH …/styles/{id} — `settings`, when sent, replaces the whole object. */
export const useUpdateStyle = (agency: string, workspace: string, id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateStyleBody) =>
      apiFetch<Style>(`${base(agency, workspace)}/${id}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (s) => {
      queryClient.setQueryData(styleKeys.detail(agency, workspace, id), s)
      return invalidateOwned(queryClient, agency, workspace, styleKeys.detail(agency, workspace, id))
    },
  })
}

/** DELETE …/styles/{id} — overlays only (the brand style is a 422). Its templates fall back to the brand. */
export const useDeleteStyle = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => invalidateOwned(queryClient, agency, workspace, styleKeys.detail(agency, workspace, id)),
  })
}
