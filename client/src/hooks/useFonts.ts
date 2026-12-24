import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiUpload } from '@/lib/api'
import type { Font } from '@/lib/api-client/types'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { Font }

/** A client's own fonts: for its pop-ups (loaded on its site) and its email images. */
const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/fonts`

export const fontKeys = {
  list: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'fonts', 'list'] as const,
}

/** GET …/fonts: by name, then weight. */
export const useFonts = (agency: string, workspace: string) =>
  useQuery({ queryKey: fontKeys.list(agency, workspace), queryFn: () => apiFetch<Font[]>(base(agency, workspace)) })

export interface UploadFontBody {
  file: File
  name: string
  weight: number
  /** The agency holds a licence for the client's website and emails. */
  licence: boolean
}

/** POST …/fonts (multipart), owners and admins: a font file that is not one is a 422 on `file`. */
export const useUploadFont = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ file, name, weight, licence }: UploadFontBody) =>
      apiUpload<Font>(base(agency, workspace), { file, name, weight: String(weight), ...(licence ? { licence: '1' } : {}) }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

/** DELETE …/fonts/{id}, owners and admins. Pop-ups and images that use it fall back to their other fonts. */
export const useDeleteFont = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}
