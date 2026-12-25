import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { GoalLink, GoalLinkUpdateBody, GoalUpdate, PublicGoal, StoreGoalLinkBody } from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { GoalLink, GoalLinkUpdateBody, GoalUpdate, PublicGoal, StoreGoalLinkBody }

const base = (agency: string, workspace: string, goal: number) => `${workspacePath(agency, workspace)}/goals/${goal}`

/** `['agencies', agency, 'workspaces', workspace, 'goals', id, 'links' | 'updates']`. */
export const goalLinkKeys = {
  links: (agency: string, workspace: string, goal: number) => [...workspaceKeys.owned(agency, workspace), 'goals', goal, 'links'] as const,
  updates: (agency: string, workspace: string, goal: number) => [...workspaceKeys.owned(agency, workspace), 'goals', goal, 'updates'] as const,
}

/** GET …/goals/{goal}/links: newest first, never with a link's secret. */
export const useGoalLinks = (agency: string, workspace: string, goal: number) =>
  useQuery({ queryKey: goalLinkKeys.links(agency, workspace, goal), queryFn: () => apiFetch<GoalLink[]>(`${base(agency, workspace, goal)}/links`) })

/** POST …/goals/{goal}/links: the answer's `url` is the link, shown this once. Owners and admins. */
export const useCreateGoalLink = (agency: string, workspace: string, goal: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreGoalLinkBody) => apiFetch<GoalLink>(`${base(agency, workspace, goal)}/links`, { method: 'POST', ...jsonBody(body) }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

/** DELETE …/goals/{goal}/links/{id}: the link stops working at once. Owners and admins. */
export const useDeleteGoalLink = (agency: string, workspace: string, goal: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace, goal)}/links/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

/** GET …/goals/{goal}/updates: the last 20 changes, through links or restores. */
export const useGoalUpdates = (agency: string, workspace: string, goal: number) =>
  useQuery({ queryKey: goalLinkKeys.updates(agency, workspace, goal), queryFn: () => apiFetch<GoalUpdate[]>(`${base(agency, workspace, goal)}/updates`) })

/** POST …/updates/{id}/restore: the numbers back to what they were before that change. */
export const useRestoreGoalUpdate = (agency: string, workspace: string, goal: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<GoalUpdate>(`${base(agency, workspace, goal)}/updates/${id}/restore`, { method: 'POST' }),
    // The goal's numbers changed too: refresh the whole client.
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

// ---- The client's page (no account): the secret goes in the Authorization header, in place of
// any session token this browser holds, so it never appears in an address.

const linkHeaders = (secret: string) => ({ headers: { Authorization: `Bearer ${secret}` } })

/** GET /goal-link through the link's secret. */
export const usePublicGoal = (secret: string) =>
  useQuery({
    queryKey: ['goal-link', secret] as const,
    queryFn: () => apiFetch<PublicGoal>('/goal-link', linkHeaders(secret)),
    enabled: secret !== '',
    retry: false,
  })

/** PUT /goal-link: the total and supporter count. */
export const useUpdatePublicGoal = (secret: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: GoalLinkUpdateBody) => apiFetch<PublicGoal>('/goal-link', { method: 'PUT', ...jsonBody(body), ...linkHeaders(secret) }),
    onSuccess: (goal) => queryClient.setQueryData(['goal-link', secret], goal),
  })
}
