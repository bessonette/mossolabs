import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { UpdatePreviewDataBody,
  StoreWorkspaceBody,
  SyncWorkspaceMembersBody,
  UpdateTurnstileBody,
  UpdateWorkspaceBody,
  Workspace,
} from '@/lib/api-client/types'
import { agencyKeys } from './useAgencies'

export type { StoreWorkspaceBody, SyncWorkspaceMembersBody, UpdateTurnstileBody, UpdateWorkspaceBody, Workspace }

const base = (agency: string) => `/agencies/${encodeURIComponent(agency)}/workspaces`

/**
 * Query keys, under the agency: `['agencies', slug, 'workspaces', …]`. Mutations invalidate the
 * agency prefix, so its `workspaces_count` refreshes with the list.
 */
export const workspaceKeys = {
  all: (agency: string) => [...agencyKeys.detail(agency), 'workspaces'] as const,
  list: (agency: string) => [...agencyKeys.detail(agency), 'workspaces', 'list'] as const,
  detail: (agency: string, workspace: string) => [...agencyKeys.detail(agency), 'workspaces', 'detail', workspace] as const,
  /** Everything the workspace owns (templates, blocks, styles: useTemplates / useBlocks / useStyles). */
  owned: (agency: string, workspace: string) => [...agencyKeys.detail(agency), 'workspaces', workspace] as const,
}

/** `/agencies/{agency}/workspaces/{workspace}`: the base path of what a workspace owns. */
export const workspacePath = (agency: string, workspace: string) => `${base(agency)}/${encodeURIComponent(workspace)}`

/**
 * After a change to something a workspace owns: refresh the workspace's queries and the agency's
 * activity (the change is logged there). Not the whole agency: an editor saves often, and nothing
 * else of the agency changes. `except` is a query key to leave alone (a record just deleted, whose
 * page may still be mounted: see useDeleteWorkspace).
 */
export const invalidateOwned = (
  queryClient: QueryClient,
  agency: string,
  workspace: string,
  except?: readonly unknown[],
) => {
  const skip = except ? JSON.stringify(except) : null
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: workspaceKeys.owned(agency, workspace),
      predicate: (query) => JSON.stringify(query.queryKey) !== skip,
    }),
    queryClient.invalidateQueries({ queryKey: agencyKeys.activity(agency) }),
  ])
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

/**
 * PUT / DELETE …/workspaces/{slug}/turnstile — the client's own Cloudflare Turnstile keys on its
 * sign-up forms (managers). The secret is checked with Cloudflare and never comes back.
 */
export const useSetTurnstile = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateTurnstileBody) =>
      apiFetch<Workspace>(`${base(agency)}/${encodeURIComponent(workspace)}/turnstile`, { method: 'PUT', ...jsonBody(body) }),
    onSuccess: (ws) => queryClient.setQueryData(workspaceKeys.detail(agency, workspace), ws),
  })
}

export const useRemoveTurnstile = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<Workspace>(`${base(agency)}/${encodeURIComponent(workspace)}/turnstile`, { method: 'DELETE' }),
    onSuccess: (ws) => queryClient.setQueryData(workspaceKeys.detail(agency, workspace), ws),
  })
}

/** PUT …/workspaces/{slug}/preview-data — sample values for ESP tags; anyone who builds in the workspace. */
export const useUpdatePreviewData = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (preview_data: UpdatePreviewDataBody['preview_data']) =>
      apiFetch<Workspace>(`${base(agency)}/${encodeURIComponent(workspace)}/preview-data`, { method: 'PUT', ...jsonBody({ preview_data }) }),
    onSuccess: (ws) => queryClient.setQueryData(workspaceKeys.detail(agency, workspace), ws),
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
