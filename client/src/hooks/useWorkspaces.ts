import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type {
  StoreWorkspaceBody,
  SyncWorkspaceMembersBody,
  UpdateWorkspaceBody,
  Workspace,
} from '@/lib/api-client/types'
import { agencyKeys } from './useAgencies'

export type { StoreWorkspaceBody, SyncWorkspaceMembersBody, UpdateWorkspaceBody, Workspace }

const base = (agency: string) => `/agencies/${encodeURIComponent(agency)}/workspaces`

/**
 * Query keys, under the agency: `['agencies', slug, 'workspaces', …]`. Mutations invalidate the
 * agency prefix, so its `workspaces_count` refreshes with the list.
 */
export const workspaceKeys = {
  all: (agency: string) => [...agencyKeys.detail(agency), 'workspaces'] as const,
  list: (agency: string) => [...agencyKeys.detail(agency), 'workspaces', 'list'] as const,
  detail: (agency: string, workspace: string) => [...agencyKeys.detail(agency), 'workspaces', 'detail', workspace] as const,
}

/** GET …/workspaces — by name; managers get every workspace, a member the ones they are assigned to. */
export const workspacesQueryOptions = (agency: string) =>
  queryOptions({ queryKey: workspaceKeys.list(agency), queryFn: () => apiFetch<Workspace[]>(base(agency)) })

export const useWorkspaces = (agency: string) => useQuery(workspacesQueryOptions(agency))

/** GET …/workspaces/{slug} — 404 for a workspace of another agency, or one a member isn't assigned to. */
export const useWorkspace = (agency: string, workspace: string) =>
  useQuery({
    queryKey: workspaceKeys.detail(agency, workspace),
    queryFn: () => apiFetch<Workspace>(`${base(agency)}/${encodeURIComponent(workspace)}`),
  })

/** POST …/workspaces {name} — owners and admins. The slug comes from the name. */
export const useCreateWorkspace = (agency: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreWorkspaceBody) => apiFetch<Workspace>(base(agency), { method: 'POST', ...jsonBody(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agencyKeys.detail(agency) }),
  })
}

/** PATCH …/workspaces/{slug} {name} — owners and admins. The slug stays the same. */
export const useUpdateWorkspace = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateWorkspaceBody) =>
      apiFetch<Workspace>(`${base(agency)}/${encodeURIComponent(workspace)}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (ws) => {
      queryClient.setQueryData(workspaceKeys.detail(agency, workspace), ws)
      return queryClient.invalidateQueries({ queryKey: agencyKeys.detail(agency) })
    },
  })
}

/** PUT …/workspaces/{slug}/members {user_ids} — replaces who is assigned (member-role people). */
export const useSyncWorkspaceMembers = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: SyncWorkspaceMembersBody) =>
      apiFetch<Workspace>(`${base(agency)}/${encodeURIComponent(workspace)}/members`, { method: 'PUT', ...jsonBody(body) }),
    onSuccess: (ws) => {
      queryClient.setQueryData(workspaceKeys.detail(agency, workspace), ws)
      return queryClient.invalidateQueries({ queryKey: agencyKeys.detail(agency) })
    },
  })
}

/** DELETE …/workspaces/{slug} — owners and admins. 204. */
export const useDeleteWorkspace = (agency: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (workspace: string) =>
      apiFetch<void>(`${base(agency)}/${encodeURIComponent(workspace)}`, { method: 'DELETE' }),
    onSuccess: (_, workspace) => {
      // Refresh everything of the agency EXCEPT the detail we just deleted. The page showing it is
      // still mounted until the caller navigates away: removing or refetching that query now would
      // 404, swap the page for its error state, and unmount the caller before its own onSuccess
      // (toast + navigate) runs. Left alone, it is garbage-collected once nothing observes it.
      const deleted = JSON.stringify(workspaceKeys.detail(agency, workspace))
      return queryClient.invalidateQueries({
        queryKey: agencyKeys.detail(agency),
        predicate: (query) => JSON.stringify(query.queryKey) !== deleted,
      })
    },
  })
}
