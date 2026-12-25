import { useRef } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody, queryString } from '@/lib/api'
import type { TaskStatus, WorkspaceTask, WorkStage } from '@/lib/api-client/types'
import { movedTask } from '@/lib/projects'
import { useUser } from './useAuth'
import { projectKeys } from './useProjects'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { TaskStatus, WorkspaceTask }

/** `open` and `done` are the two groups; `todo` and `in_progress` one column each. */
export type TaskStatusFilter = 'open' | 'done' | 'all' | TaskStatus

/** What a task list or board shows; every key optional, as in the URL. */
export interface TaskFilters {
  status?: TaskStatusFilter
  /** With `all`: only tasks done in the last N days (the board's Done column). */
  doneDays?: number
  /** `me`, `none` (unassigned), or a user's id. */
  assignee?: string
  stage?: WorkStage
  overdue?: boolean
  /** Open and waiting on a task that is still open. */
  blocked?: boolean
  /** One project, whatever its status. */
  project?: number
}

/** The agency's board also narrows to one client, by slug. */
export interface AgencyTaskFilters extends TaskFilters {
  workspace?: string
}

const params = (f: AgencyTaskFilters) =>
  queryString({
    workspace: f.workspace,
    project: f.project,
    status: f.status,
    done_days: f.doneDays,
    assignee: f.assignee,
    stage: f.stage,
    overdue: f.overdue ? 1 : undefined,
    blocked: f.blocked ? 1 : undefined,
  })

/**
 * A client's tasks sit under the workspace (`['agencies', agency, 'workspaces', workspace, 'tasks', …]`),
 * so any project change (invalidateOwned) refreshes them. The agency's board sits under the
 * agency-wide projects (`['agencies', agency, 'projects', 'tasks', …]`), which every project and task
 * change already invalidates.
 */
export const taskKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'tasks'] as const,
  list: (agency: string, workspace: string, filters: TaskFilters) => [...workspaceKeys.owned(agency, workspace), 'tasks', 'list', filters] as const,
  agency: (agency: string) => [...projectKeys.agency(agency), 'tasks'] as const,
  agencyList: (agency: string, filters: AgencyTaskFilters) => [...projectKeys.agency(agency), 'tasks', filters] as const,
}

/** GET …/workspaces/{slug}/tasks — the tasks of the client's active projects, filtered. */
export const useWorkspaceTasks = (agency: string, workspace: string, filters: TaskFilters) =>
  useQuery({
    queryKey: taskKeys.list(agency, workspace, filters),
    queryFn: () => apiFetch<WorkspaceTask[]>(`${workspacePath(agency, workspace)}/tasks${params(filters)}`),
    placeholderData: keepPreviousData,
  })

/** GET /agencies/{agency}/tasks — the tasks of the active projects of every client you can open. */
export const useAgencyTasks = (agency: string, filters: AgencyTaskFilters) =>
  useQuery({
    queryKey: taskKeys.agencyList(agency, filters),
    queryFn: () => apiFetch<WorkspaceTask[]>(`/agencies/${encodeURIComponent(agency)}/tasks${params(filters)}`),
    placeholderData: keepPreviousData,
  })

/**
 * Move a task to a column (or tick it: `done`), from a client's list or board or the agency's:
 * PATCH …/projects/{project}/tasks/{id} `{status}`. Optimistic in every cached list that can hold it;
 * the lists and projects refetch once the last move has saved.
 */
export const useMoveTask = (agency: string) => {
  const queryClient = useQueryClient()
  const user = useUser()
  const mutationKey = [...taskKeys.agency(agency), 'move']
  // Every client moved from since the last refetch: a quick run of moves may span several.
  const touched = useRef(new Set<string>())
  const lists = (task: WorkspaceTask) => [taskKeys.agency(agency), taskKeys.all(agency, task.workspace.slug)]
  return useMutation({
    mutationKey,
    // One move after another, so the server ends where the last move put the card.
    scope: { id: mutationKey.join(':') },
    mutationFn: ({ task, status }: { task: WorkspaceTask; status: TaskStatus }) =>
      apiFetch(`${workspacePath(agency, task.workspace.slug)}/projects/${task.project.id}/tasks/${task.id}`, { method: 'PATCH', ...jsonBody({ status }) }),
    onMutate: async ({ task, status }) => {
      touched.current.add(task.workspace.slug)
      const by = user.data ? { id: user.data.id, name: user.data.name } : null
      const before = []
      for (const queryKey of lists(task)) {
        await queryClient.cancelQueries({ queryKey })
        before.push(...queryClient.getQueriesData<WorkspaceTask[]>({ queryKey }))
        queryClient.setQueriesData<WorkspaceTask[]>({ queryKey }, (rows) => rows?.map((t) => (t.id === task.id ? movedTask(t, status, by) : t)))
      }
      return { before }
    },
    // With later moves on their way, keep what they show: the refetch after the last puts it right.
    onError: (_e, _v, context) => {
      if (queryClient.isMutating({ mutationKey }) === 1) context?.before.forEach(([key, rows]) => queryClient.setQueryData(key, rows))
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey }) !== 1) return
      const slugs = [...touched.current]
      touched.current.clear()
      return Promise.all([
        ...slugs.map((slug) => invalidateOwned(queryClient, agency, slug)),
        queryClient.invalidateQueries({ queryKey: projectKeys.agency(agency) }),
      ])
    },
  })
}
