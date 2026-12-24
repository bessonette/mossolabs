import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiBlob, apiFetch, jsonBody } from '@/lib/api'
import type {
  Countdown,
  CountdownAfter,
  CountdownLook,
  CountdownMode,
  Goal,
  GoalFormat,
  GoalImageLook,
  LiveElementUse,
  StoreCountdownBody,
  StoreGoalBody,
  UpdateCountdownBody,
  UpdateGoalBody,
} from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { Countdown, CountdownAfter, CountdownLook, CountdownMode, Goal, GoalFormat, GoalImageLook, LiveElementUse, StoreCountdownBody, StoreGoalBody, UpdateCountdownBody, UpdateGoalBody }

/** Countdowns and goals: a workspace's live elements, shown by its pop-ups. */
type Kind = 'countdowns' | 'goals'

const base = (agency: string, workspace: string, kind: Kind) => `${workspacePath(agency, workspace)}/${kind}`

/** `['agencies', agency, 'workspaces', workspace, 'countdowns' | 'goals', 'list']`. */
export const liveElementKeys = {
  list: (agency: string, workspace: string, kind: Kind) => [...workspaceKeys.owned(agency, workspace), kind, 'list'] as const,
}

/** GET …/countdowns: by name, each with the pop-ups that use it. */
export const useCountdowns = (agency: string, workspace: string) =>
  useQuery({ queryKey: liveElementKeys.list(agency, workspace, 'countdowns'), queryFn: () => apiFetch<Countdown[]>(base(agency, workspace, 'countdowns')) })

/** The body of a countdown image preview: a countdown's timing and look, saved or not (no name). */
export type PreviewCountdownBody = Omit<StoreCountdownBody, 'name' | 'slug'>

/** POST …/countdowns/preview: the email image of a draft, as a GIF. Nothing is counted. */
export const previewCountdownImage = (agency: string, workspace: string, body: PreviewCountdownBody): Promise<Blob> =>
  apiBlob(`${base(agency, workspace, 'countdowns')}/preview`, { method: 'POST', ...jsonBody(body) }).then((r) => r.blob)

/** GET …/goals: by name, each with the pop-ups that use it. */
export const useGoals = (agency: string, workspace: string) =>
  useQuery({ queryKey: liveElementKeys.list(agency, workspace, 'goals'), queryFn: () => apiFetch<Goal[]>(base(agency, workspace, 'goals')) })

function useSave<T, Store, Update>(agency: string, workspace: string, kind: Kind) {
  const queryClient = useQueryClient()
  return useMutation({
    /** No id: POST (create). An id: PATCH, only what changes. */
    mutationFn: ({ id, body }: { id?: number; body: Store | Update }) =>
      apiFetch<T>(id ? `${base(agency, workspace, kind)}/${id}` : base(agency, workspace, kind), { method: id ? 'PATCH' : 'POST', ...jsonBody(body) }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

export const useSaveCountdown = (agency: string, workspace: string) => useSave<Countdown, StoreCountdownBody, UpdateCountdownBody>(agency, workspace, 'countdowns')
export const useSaveGoal = (agency: string, workspace: string) => useSave<Goal, StoreGoalBody, UpdateGoalBody>(agency, workspace, 'goals')

/** The body of a goal image preview: a goal's numbers and look, saved or not (no name). */
export type PreviewGoalBody = Omit<StoreGoalBody, 'name' | 'slug'>

/** POST …/goals/preview: the email image of a draft, as a PNG. Nothing is counted. */
export const previewGoalImage = (agency: string, workspace: string, body: PreviewGoalBody): Promise<Blob> =>
  apiBlob(`${base(agency, workspace, 'goals')}/preview`, { method: 'POST', ...jsonBody(body) }).then((r) => r.blob)

/** DELETE …/countdowns/{id} or …/goals/{id}. */
export const useDeleteLiveElement = (agency: string, workspace: string, kind: Kind) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace, kind)}/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}
