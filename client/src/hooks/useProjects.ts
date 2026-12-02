import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody, queryString } from '@/lib/api'
import type {
  Activity,
  Project,
  ProjectListQuery,
  ProjectStatus,
  StoreProjectBody,
  UpdateProjectBody,
} from '@/lib/api-client/types'

export type { Activity, Project, ProjectListQuery, ProjectStatus, StoreProjectBody, UpdateProjectBody }

/**
 * Query keys, all under `['projects']`: invalidate that prefix after any mutation and every list,
 * detail and activity query refetches.
 */
export const projectKeys = {
  all: ['projects'] as const,
  list: (filters: ProjectListQuery = {}) => ['projects', 'list', filters] as const,
  detail: (id: number | string) => ['projects', 'detail', String(id)] as const,
  activity: (id: number | string) => ['projects', 'detail', String(id), 'activity'] as const,
}

/** GET /projects?q=&status= — the caller's projects (every project for an admin), newest first. */
export const useProjects = (filters: Pick<ProjectListQuery, 'q' | 'status'> = {}) => {
  const params = { q: filters.q?.trim() || undefined, status: filters.status ?? undefined }
  return useQuery({
    queryKey: projectKeys.list(params),
    queryFn: () => apiFetch<Project[]>(`/projects${queryString(params)}`),
    // Keep the last rows on screen while a new search loads (no flash to a spinner per keystroke).
    placeholderData: keepPreviousData,
  })
}

export const useProject = (id: number | string) =>
  useQuery({
    queryKey: projectKeys.detail(id),
    queryFn: () => apiFetch<Project>(`/projects/${id}`),
  })

/** GET /projects/{id}/activity — newest first. */
export const useProjectActivity = (id: number | string) =>
  useQuery({
    queryKey: projectKeys.activity(id),
    queryFn: () => apiFetch<Activity[]>(`/projects/${id}/activity`),
  })

export const useCreateProject = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreProjectBody) => apiFetch<Project>('/projects', { method: 'POST', ...jsonBody(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
  })
}

export const useUpdateProject = (id: number | string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateProjectBody) => apiFetch<Project>(`/projects/${id}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(id), project)
      return queryClient.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

export const useDeleteProject = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/projects/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      // Don't refetch the detail we just deleted (it would 404): drop it, then refresh the lists.
      queryClient.removeQueries({ queryKey: projectKeys.detail(id) })
      return queryClient.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}
