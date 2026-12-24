import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody, queryString } from '@/lib/api'
import type { WorkspaceTask, WorkStage } from '@/lib/api-client/types'
import { projectKeys } from './useProjects'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { WorkspaceTask }

export type TaskStatusFilter = 'open' | 'done' | 'all'

/** What the client's task list shows; every key optional, as in the URL. */
export interface TaskFilters {
  status?: TaskStatusFilter
  /** `me`, `none` (unassigned), or a user's id. */
  assignee?: string
  stage?: WorkStage
  overdue?: boolean
}

/**
 * Under the workspace (`['agencies', agency, 'workspaces', workspace, 'tasks', …]`), so any project
 * change (invalidateOwned) refreshes the list too.
 */
export const taskKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'tasks'] as const,
  list: (agency: string, workspace: string, filters: TaskFilters) => [...workspaceKeys.owned(agency, workspace), 'tasks', 'list', filters] as const,
}

/** GET …/workspaces/{slug}/tasks — the tasks of the client's active projects, filtered. */
export const useWorkspaceTasks = (agency: string, workspace: string, filters: TaskFilters) =>
  useQuery({
    queryKey: taskKeys.list(agency, workspace, filters),
    queryFn: () =>
      apiFetch<WorkspaceTask[]>(
        `${workspacePath(agency, workspace)}/tasks${queryString({ status: filters.status, assignee: filters.assignee, stage: filters.stage, overdue: filters.overdue ? 1 : undefined })}`,
      ),
    placeholderData: keepPreviousData,
  })

/**
 * Tick or reopen a task from the client's list: PATCH …/projects/{project}/tasks/{id}. Optimistic
 * in every cached list; the lists and projects refetch once the last tick has saved.
 */
export const useToggleWorkspaceTask = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  const lists = taskKeys.all(agency, workspace)
  const mutationKey = [...lists, 'toggle']
  return useMutation({
    mutationKey,
    mutationFn: ({ task, done }: { task: WorkspaceTask; done: boolean }) =>
      apiFetch(`${workspacePath(agency, workspace)}/projects/${task.project.id}/tasks/${task.id}`, { method: 'PATCH', ...jsonBody({ done }) }),
    onMutate: async ({ task, done }) => {
      await queryClient.cancelQueries({ queryKey: lists })
      const before = queryClient.getQueriesData<WorkspaceTask[]>({ queryKey: lists })
      queryClient.setQueriesData<WorkspaceTask[]>({ queryKey: lists }, (rows) => rows?.map((t) => (t.id === task.id ? { ...t, done } : t)))
      return { before }
    },
    onError: (_e, _v, context) => context?.before.forEach(([key, rows]) => queryClient.setQueryData(key, rows)),
    onSettled: () =>
      queryClient.isMutating({ mutationKey }) === 1
        ? Promise.all([invalidateOwned(queryClient, agency, workspace), queryClient.invalidateQueries({ queryKey: projectKeys.agency(agency) })])
        : undefined,
  })
}
