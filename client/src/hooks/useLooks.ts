import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { Look, LookKind, StoreLookBody, UpdateLookBody } from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { Look, LookKind, StoreLookBody, UpdateLookBody }

/** A client's saved looks: styles copied onto a pop-up's countdown or goal, or onto their email images. */
const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/looks`

export const lookKeys = {
  list: (agency: string, workspace: string, kind: LookKind) => [...workspaceKeys.owned(agency, workspace), 'looks', 'list', kind] as const,
}

/** GET …/looks?kind=: one kind's looks, by name (countdown looks when no kind is given). */
export const useLooks = <K extends LookKind = 'countdown'>(agency: string, workspace: string, kind: K = 'countdown' as K) =>
  useQuery({ queryKey: lookKeys.list(agency, workspace, kind), queryFn: () => apiFetch<Look<K>[]>(`${base(agency, workspace)}?kind=${kind}`) })

/** No id: POST (save a new look). An id: PATCH its name or its settings. */
export const useSaveLook = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: StoreLookBody | UpdateLookBody }) =>
      apiFetch<Look<LookKind>>(id ? `${base(agency, workspace)}/${id}` : base(agency, workspace), { method: id ? 'PATCH' : 'POST', ...jsonBody(body) }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

/** DELETE …/looks/{id}. What was styled with it keeps its copy. */
export const useDeleteLook = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}
