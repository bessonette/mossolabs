import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { StoreTemplateBody, Template, TemplateSummary, UpdateTemplateBody } from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { StoreTemplateBody, Template, TemplateSummary, UpdateTemplateBody }

const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/templates`

/** `['agencies', agency, 'workspaces', workspace, 'templates', …]`. */
export const templateKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'templates'] as const,
  list: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'templates', 'list'] as const,
  detail: (agency: string, workspace: string, id: number) =>
    [...workspaceKeys.owned(agency, workspace), 'templates', 'detail', id] as const,
}

/** GET …/templates — summaries (no MJML), by name. */
export const useTemplates = (agency: string, workspace: string) =>
  useQuery({
    queryKey: templateKeys.list(agency, workspace),
    queryFn: () => apiFetch<TemplateSummary[]>(base(agency, workspace)),
  })

export const templateQueryOptions = (agency: string, workspace: string, id: number) =>
  queryOptions({
    queryKey: templateKeys.detail(agency, workspace, id),
    queryFn: () => apiFetch<Template>(`${base(agency, workspace)}/${id}`),
  })

/** GET …/templates/{id} — with its MJML. `enabled: false` while there is no id (a style's preview picker). */
export const useTemplate = (agency: string, workspace: string, id: number | null) =>
  useQuery({ ...templateQueryOptions(agency, workspace, id ?? 0), enabled: id !== null })

/** POST …/templates. */
export const useCreateTemplate = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreTemplateBody) =>
      apiFetch<Template>(base(agency, workspace), { method: 'POST', ...jsonBody(body) }),
    onSuccess: (t) => {
      queryClient.setQueryData(templateKeys.detail(agency, workspace, t.id), t)
      return invalidateOwned(queryClient, agency, workspace)
    },
  })
}

/** GET the template (for its MJML), then POST a copy named "… (copy)". */
export const useDuplicateTemplate = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      const t = await queryClient.fetchQuery(templateQueryOptions(agency, workspace, id))
      const body: StoreTemplateBody = {
        name: `${t.name} (copy)`.slice(0, 120),
        subject: t.subject,
        preheader: t.preheader,
        mjml: t.mjml,
        style_id: t.style_id,
        variables: t.variables,
        utm: t.utm,
      }
      return apiFetch<Template>(base(agency, workspace), { method: 'POST', ...jsonBody(body) })
    },
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

/** PATCH …/templates/{id} — send only what changes. */
export const useUpdateTemplate = (agency: string, workspace: string, id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateTemplateBody) =>
      apiFetch<Template>(`${base(agency, workspace)}/${id}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (t) => {
      queryClient.setQueryData(templateKeys.detail(agency, workspace, id), t)
      return invalidateOwned(queryClient, agency, workspace, templateKeys.detail(agency, workspace, id))
    },
  })
}

/** DELETE …/templates/{id} — 204. Leaves the deleted record's own query alone (see useDeleteWorkspace). */
export const useDeleteTemplate = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => invalidateOwned(queryClient, agency, workspace, templateKeys.detail(agency, workspace, id)),
  })
}
