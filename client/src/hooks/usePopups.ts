import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { Popup, PopupKind, PopupRules, PopupStats, PopupStatus, PopupSummary, StorePopupBody, UpdatePopupBody } from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { Popup, PopupKind, PopupRules, PopupStats, PopupStatus, PopupSummary, StorePopupBody, UpdatePopupBody }

const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/popups`

/** `['agencies', agency, 'workspaces', workspace, 'popups', …]`. */
export const popupKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'popups'] as const,
  list: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'popups', 'list'] as const,
  detail: (agency: string, workspace: string, id: number) => [...workspaceKeys.owned(agency, workspace), 'popups', 'detail', id] as const,
  stats: (agency: string, workspace: string, id: number, days: number) => [...workspaceKeys.owned(agency, workspace), 'popups', 'stats', id, days] as const,
}

/** GET …/popups: summaries (no document), most recently edited first. */
export const usePopups = (agency: string, workspace: string) =>
  useQuery({ queryKey: popupKeys.list(agency, workspace), queryFn: () => apiFetch<PopupSummary[]>(base(agency, workspace)) })

export const popupQueryOptions = (agency: string, workspace: string, id: number) =>
  queryOptions({ queryKey: popupKeys.detail(agency, workspace, id), queryFn: () => apiFetch<Popup>(`${base(agency, workspace)}/${id}`) })

/** GET …/popups/{id}: with its document. */
export const usePopup = (agency: string, workspace: string, id: number) => useQuery(popupQueryOptions(agency, workspace, id))

/** GET …/popups/{id}/stats?days=: views, clicks and closes per UTC day. Only fetched while shown. */
export const usePopupStats = (agency: string, workspace: string, id: number, days: number, enabled = true) =>
  useQuery({
    queryKey: popupKeys.stats(agency, workspace, id, days),
    queryFn: () => apiFetch<PopupStats>(`${base(agency, workspace)}/${id}/stats?days=${days}`),
    enabled,
    // Visitors' numbers move on their own: fetch again when the panel opens, not more.
    staleTime: 0,
  })

/** POST …/popups. */
export const useCreatePopup = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StorePopupBody) => apiFetch<Popup>(base(agency, workspace), { method: 'POST', ...jsonBody(body) }),
    onSuccess: (p) => {
      queryClient.setQueryData(popupKeys.detail(agency, workspace, p.id), p)
      return invalidateOwned(queryClient, agency, workspace)
    },
  })
}

/** PATCH …/popups/{id}: send only what changes; `data` replaces the whole document. */
export const useUpdatePopup = (agency: string, workspace: string, id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdatePopupBody) => apiFetch<Popup>(`${base(agency, workspace)}/${id}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (p) => {
      queryClient.setQueryData(popupKeys.detail(agency, workspace, id), p)
      return invalidateOwned(queryClient, agency, workspace, popupKeys.detail(agency, workspace, id))
    },
  })
}

/**
 * POST …/popups/{id}/publish (owners and admins) or …/pause: the saved draft goes on the client's
 * site, or comes off it. 402 `not_on_trial` / `read_only`, 422 when the client has no website listed.
 */
export const usePopupAction = (agency: string, workspace: string, id: number, action: 'publish' | 'pause') => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<Popup>(`${base(agency, workspace)}/${id}/${action}`, { method: 'POST' }),
    onSuccess: (p) => {
      queryClient.setQueryData(popupKeys.detail(agency, workspace, id), p)
      return invalidateOwned(queryClient, agency, workspace, popupKeys.detail(agency, workspace, id))
    },
  })
}

/** DELETE …/popups/{id}: 204. Leaves the deleted record's own query alone (see useDeleteWorkspace). */
export const useDeletePopup = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => invalidateOwned(queryClient, agency, workspace, popupKeys.detail(agency, workspace, id)),
  })
}
