import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody, queryString } from '@/lib/api'
import type { Doc, DocSummary, StoreDocBody, UpdateDocBody } from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { Doc, DocSummary, StoreDocBody, UpdateDocBody }

const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/docs`

/** A client's knowledge, under the workspace's keys (invalidateOwned refreshes it). */
export const docKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'docs'] as const,
  list: (agency: string, workspace: string, q?: string) => [...workspaceKeys.owned(agency, workspace), 'docs', 'list', q ?? ''] as const,
  detail: (agency: string, workspace: string, id: number) => [...workspaceKeys.owned(agency, workspace), 'docs', 'detail', id] as const,
}

/** GET …/docs?q= — by title, each with its opening words; `q` finds a word in the title or the body. */
export const useDocs = (agency: string, workspace: string, q?: string) =>
  useQuery({
    queryKey: docKeys.list(agency, workspace, q),
    queryFn: () => apiFetch<DocSummary[]>(`${base(agency, workspace)}${queryString({ q })}`),
    // While a new search loads, keep this client's last results; never another client's.
    placeholderData: (previous, previousQuery) =>
      previousQuery && sameScope(previousQuery.queryKey, docKeys.list(agency, workspace, q)) ? previous : undefined,
  })

/** Two list keys of the same client's docs (they differ at most in the search). */
const sameScope = (a: readonly unknown[], b: readonly unknown[]) => JSON.stringify(a.slice(0, -1)) === JSON.stringify(b.slice(0, -1))

/** GET …/docs/{id} — 404 for a doc of another client. */
export const docQueryOptions = (agency: string, workspace: string, id: number) =>
  queryOptions({ queryKey: docKeys.detail(agency, workspace, id), queryFn: () => apiFetch<Doc>(`${base(agency, workspace)}/${id}`) })

export const useDoc = (agency: string, workspace: string, id: number) => useQuery(docQueryOptions(agency, workspace, id))

/** POST …/docs — 201 with the doc. */
export const useCreateDoc = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: StoreDocBody) => apiFetch<Doc>(base(agency, workspace), { method: 'POST', ...jsonBody(body) }),
    onSuccess: (doc) => {
      queryClient.setQueryData(docKeys.detail(agency, workspace, doc.id), doc)
      return invalidateOwned(queryClient, agency, workspace, docKeys.detail(agency, workspace, doc.id))
    },
  })
}

/** PATCH …/docs/{id} — send only what changes, and `updated_at` as the edit began (409 if someone saved since). */
export const useUpdateDoc = (agency: string, workspace: string, id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateDocBody) => apiFetch<Doc>(`${base(agency, workspace)}/${id}`, { method: 'PATCH', ...jsonBody(body) }),
    onSuccess: (doc) => {
      queryClient.setQueryData(docKeys.detail(agency, workspace, id), doc)
      return invalidateOwned(queryClient, agency, workspace, docKeys.detail(agency, workspace, id))
    },
  })
}

/** DELETE …/docs/{id} — 204. Leaves the deleted doc's own query alone (see useDeleteWorkspace). */
export const useDeleteDoc = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => invalidateOwned(queryClient, agency, workspace, docKeys.detail(agency, workspace, id)),
  })
}
