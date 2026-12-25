import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody, queryString } from '@/lib/api'
import type {
  CloneProjectBody,
  Deliverable,
  DeliverableFlag,
  DeliverableKind,
  DeliverableStatus,
  Person,
  Project,
  ProjectProgress,
  ProjectStatus,
  ProjectSummary,
  StageDates,
  StoreDeliverableBody,
  StoreProjectBody,
  StoreTaskBody,
  Task,
  TaskStatus,
  UpdateDeliverableBody,
  UpdateProjectBody,
  UpdateTaskBody,
  WorkStage,
} from '@/lib/api-client/types'
import { movedTask, toggledStatus } from '@/lib/projects'
import { agencyKeys } from './useAgencies'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type {
  CloneProjectBody,
  Deliverable,
  DeliverableFlag,
  DeliverableKind,
  DeliverableStatus,
  Person,
  Project,
  ProjectProgress,
  ProjectStatus,
  ProjectSummary,
  StageDates,
  StoreDeliverableBody,
  StoreProjectBody,
  StoreTaskBody,
  Task,
  TaskStatus,
  UpdateDeliverableBody,
  UpdateProjectBody,
  UpdateTaskBody,
  WorkStage,
}

const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/projects`
const projectPath = (agency: string, workspace: string, id: number) => `${base(agency, workspace)}/${id}`

/**
 * A workspace's projects: `['agencies', agency, 'workspaces', workspace, 'projects', …]`, so
 * invalidateOwned refreshes them with the rest of the workspace. The agency-wide list (every
 * workspace you can open) is `['agencies', agency, 'projects', …]`.
 */
export const projectKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'projects'] as const,
  list: (agency: string, workspace: string, status?: ProjectStatus) =>
    [...workspaceKeys.owned(agency, workspace), 'projects', 'list', status ?? 'all'] as const,
  detail: (agency: string, workspace: string, id: number) => [...workspaceKeys.owned(agency, workspace), 'projects', 'detail', id] as const,
  people: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'people'] as const,
  agency: (agency: string) => [...agencyKeys.detail(agency), 'projects'] as const,
  agencyList: (agency: string, status?: ProjectStatus) => [...agencyKeys.detail(agency), 'projects', 'list', status ?? 'all'] as const,
}

/**
 * After any project change: the workspace's queries (lists, the project), the agency-wide list and
 * the activity log. `except`: a query to leave alone (a record just deleted: see useDeleteWorkspace).
 */
const invalidateProjects = (queryClient: QueryClient, agency: string, workspace: string, except?: readonly unknown[]) =>
  Promise.all([invalidateOwned(queryClient, agency, workspace, except), queryClient.invalidateQueries({ queryKey: projectKeys.agency(agency) })])

/** GET /agencies/{agency}/projects?status= — every project in the workspaces you can open, soonest due first. */
export const useAgencyProjects = (agency: string, status?: ProjectStatus) =>
  useQuery({
    queryKey: projectKeys.agencyList(agency, status),
    queryFn: () => apiFetch<ProjectSummary[]>(`/agencies/${encodeURIComponent(agency)}/projects${queryString({ status })}`),
  })

/** GET …/projects?status= — the workspace's projects, soonest due first. */
export const useProjects = (agency: string, workspace: string, status?: ProjectStatus) =>
  useQuery({
    queryKey: projectKeys.list(agency, workspace, status),
    queryFn: () => apiFetch<ProjectSummary[]>(`${base(agency, workspace)}${queryString({ status })}`),
  })

export const projectQueryOptions = (agency: string, workspace: string, id: number) =>
  queryOptions({
    queryKey: projectKeys.detail(agency, workspace, id),
    queryFn: () => apiFetch<Project>(projectPath(agency, workspace, id)),
  })

/** GET …/projects/{id} — with its deliverables (each with its tasks and flags) and the project's own tasks. */
export const useProject = (agency: string, workspace: string, id: number) => useQuery(projectQueryOptions(agency, workspace, id))

/** GET …/workspaces/{workspace}/people — who a project, deliverable or task can be given to. */
export const usePeople = (agency: string, workspace: string) =>
  useQuery({
    queryKey: projectKeys.people(agency, workspace),
    queryFn: () => apiFetch<Person[]>(`${workspacePath(agency, workspace)}/people`),
    staleTime: 60_000,
  })

/** POST …/projects — with its deliverables (each gets its kind's checklist). */
export const useCreateProject = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreProjectBody) => apiFetch<Project>(base(agency, workspace), { method: 'POST', ...jsonBody(body) }),
    onSuccess: (p) => {
      queryClient.setQueryData(projectKeys.detail(agency, workspace, p.id), p)
      return invalidateProjects(queryClient, agency, workspace, projectKeys.detail(agency, workspace, p.id))
    },
  })
}

/** PATCH …/projects/{id} — send only what changes; `stage_dates` replaces the set. */
export const useUpdateProject = (agency: string, workspace: string, id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateProjectBody) => apiFetch<Project>(projectPath(agency, workspace, id), { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (p) => {
      queryClient.setQueryData(projectKeys.detail(agency, workspace, id), p)
      return invalidateProjects(queryClient, agency, workspace, projectKeys.detail(agency, workspace, id))
    },
  })
}

/** DELETE …/projects/{id} — 204. Leaves the deleted project's own query alone (see useDeleteWorkspace). */
export const useDeleteProject = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(projectPath(agency, workspace, id), { method: 'DELETE' }),
    onSuccess: (_, id) => invalidateProjects(queryClient, agency, workspace, projectKeys.detail(agency, workspace, id)),
  })
}

/** POST …/projects/{id}/clone {name, code?, shift_days?} — a fresh copy: nothing done, dates moved. */
export const useCloneProject = (agency: string, workspace: string, id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CloneProjectBody) =>
      apiFetch<Project>(`${projectPath(agency, workspace, id)}/clone`, { method: 'POST', ...jsonBody(body) }),
    onSuccess: (p) => {
      queryClient.setQueryData(projectKeys.detail(agency, workspace, p.id), p)
      return invalidateProjects(queryClient, agency, workspace, projectKeys.detail(agency, workspace, p.id))
    },
  })
}

// ---- Deliverables and tasks: each change refetches the project (progress and flags are the server's) ----

/** Replace one deliverable in the cached project (its flags and tasks come back with it). */
const putDeliverable = (queryClient: QueryClient, key: readonly unknown[], d: Deliverable) =>
  queryClient.setQueryData<Project>(key, (p) => p && { ...p, deliverables: p.deliverables.map((x) => (x.id === d.id ? d : x)) })

/** POST …/projects/{id}/deliverables — starts `planned`, with its kind's checklist unless `checklist: false`. */
export const useAddDeliverable = (agency: string, workspace: string, projectId: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreDeliverableBody) =>
      apiFetch<Deliverable>(`${projectPath(agency, workspace, projectId)}/deliverables`, { method: 'POST', ...jsonBody(body) }),
    onSuccess: () => invalidateProjects(queryClient, agency, workspace),
  })
}

/**
 * PATCH …/deliverables/{id}. `approved` / `delivered` (and moving back from them) are owners' and
 * admins' only: anyone else gets a 403 whose message the caller shows.
 */
export const useUpdateDeliverable = (agency: string, workspace: string, projectId: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateDeliverableBody & { id: number }) =>
      apiFetch<Deliverable>(`${projectPath(agency, workspace, projectId)}/deliverables/${id}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (d) => {
      putDeliverable(queryClient, projectKeys.detail(agency, workspace, projectId), d)
      return invalidateProjects(queryClient, agency, workspace)
    },
  })
}

/** DELETE …/deliverables/{id} — with its tasks. 204. */
export const useDeleteDeliverable = (agency: string, workspace: string, projectId: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${projectPath(agency, workspace, projectId)}/deliverables/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateProjects(queryClient, agency, workspace),
  })
}

/** POST …/projects/{id}/tasks — to a deliverable (`deliverable_id`) or to the project alone (null). */
export const useAddTask = (agency: string, workspace: string, projectId: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreTaskBody) =>
      apiFetch<Task>(`${projectPath(agency, workspace, projectId)}/tasks`, { method: 'POST', ...jsonBody(body) }),
    onSuccess: () => invalidateProjects(queryClient, agency, workspace),
  })
}

/**
 * Apply `change` to one task wherever it sits in the cached project, and keep `tasks_done` in step.
 * A `status` or `done` in it moves the task as the server will (movedTask, toggledStatus).
 */
export function patchTask(project: Project, id: number, change: Partial<Task>): Project {
  let delta = 0
  const apply = (t: Task): Task => {
    if (t.id !== id) return t
    const status = change.status ?? (change.done !== undefined ? toggledStatus(t, change.done) : undefined)
    const next = { ...(status ? movedTask(t, status) : t), ...change }
    if (next.done !== t.done) delta = next.done ? 1 : -1
    return next
  }
  const deliverables = project.deliverables.map((d) => (d.tasks.some((t) => t.id === id) ? { ...d, tasks: d.tasks.map(apply) } : d))
  const tasks = project.tasks.map(apply)
  return { ...project, deliverables, tasks, progress: { ...project.progress, tasks_done: project.progress.tasks_done + delta } }
}

/**
 * PATCH …/tasks/{id}. Optimistic: the box ticks (and the count moves), and the "Waits on" list
 * changes, at once, and goes back if the save fails. The project is refetched after, for the flags
 * the server works out.
 *
 * Several quick changes (ticks in the "Waits on" menu each send the whole list) go one after another
 * (`scope`), so the server ends with the last; while later ones are on their way, an earlier answer or
 * failure never overwrites what they show, and the refetch after the last puts everything right.
 */
export const useUpdateTask = (agency: string, workspace: string, projectId: number) => {
  const queryClient = useQueryClient()
  const key = projectKeys.detail(agency, workspace, projectId)
  const mutationKey = [...key, 'task-update']
  const othersPending = () => queryClient.isMutating({ mutationKey }) > 1
  return useMutation({
    mutationKey,
    scope: { id: mutationKey.join(':') },
    mutationFn: ({ id, ...body }: UpdateTaskBody & { id: number }) =>
      apiFetch<Task>(`${projectPath(agency, workspace, projectId)}/tasks/${id}`, { method: 'PATCH', ...jsonBody(body) }),
    onMutate: async ({ id, ...body }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<Project>(key)
      const change: Partial<Task> = {
        ...(body.status !== undefined ? { status: body.status } : body.done !== undefined ? { done: body.done } : {}),
        ...(body.waits_on !== undefined ? { waits_on: body.waits_on } : {}),
      }
      if (before && Object.keys(change).length) queryClient.setQueryData<Project>(key, patchTask(before, id, change))
      return { before }
    },
    onError: (_e, _v, context) => {
      if (context?.before && !othersPending()) queryClient.setQueryData(key, context.before)
    },
    onSuccess: (t) => {
      if (!othersPending()) queryClient.setQueryData<Project>(key, (p) => p && patchTask(p, t.id, t))
    },
    // Refetch once, after the last, so an early refetch never undoes a change still on its way.
    onSettled: () => (queryClient.isMutating({ mutationKey }) === 1 ? invalidateProjects(queryClient, agency, workspace) : undefined),
  })
}

/** DELETE …/tasks/{id}. 204. */
export const useDeleteTask = (agency: string, workspace: string, projectId: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${projectPath(agency, workspace, projectId)}/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateProjects(queryClient, agency, workspace),
  })
}
