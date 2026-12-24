import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiBlob, apiFetch, queryString } from '@/lib/api'
import type { FormSubmission, Paginated, SubmissionField, SubmissionsDeleted, SubmissionsOverview } from '@/lib/api-client/types'
import { downloadFile } from '@/lib/builder/files'
import { workspaceKeys, workspacePath } from './useWorkspaces'

export type { FormSubmission, SubmissionField, SubmissionsOverview }

const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/submissions`

/** What the list is filtered by: a pop-up's id and a search of the email addresses. */
export interface SubmissionFilters {
  popup?: number
  q?: string
}

export const SUBMISSIONS_PER_PAGE = 50

/** `['agencies', agency, 'workspaces', workspace, 'submissions', …]`. */
export const submissionKeys = {
  all: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'submissions'] as const,
  list: (agency: string, workspace: string, f: SubmissionFilters, page: number) => [...submissionKeys.all(agency, workspace), 'list', f.popup ?? null, f.q ?? '', page] as const,
  overview: (agency: string, workspace: string, f: SubmissionFilters) => [...submissionKeys.all(agency, workspace), 'overview', f.popup ?? null, f.q ?? ''] as const,
}

const filters = (f: SubmissionFilters) => ({ popup: f.popup, q: f.q || undefined })

/** GET …/submissions?per_page=&page=: newest first, only what the plan shows. */
export const useSubmissions = (agency: string, workspace: string, f: SubmissionFilters, page: number) =>
  useQuery({
    queryKey: submissionKeys.list(agency, workspace, f, page),
    queryFn: () => apiFetch<Paginated<FormSubmission>>(`${base(agency, workspace)}${queryString({ ...filters(f), per_page: SUBMISSIONS_PER_PAGE, page })}`),
    placeholderData: keepPreviousData,
  })

/** GET …/submissions/overview: shown, held back by the plan, and the agency's month against its limit. */
export const useSubmissionsOverview = (agency: string, workspace: string, f: SubmissionFilters) =>
  useQuery({
    queryKey: submissionKeys.overview(agency, workspace, f),
    queryFn: () => apiFetch<SubmissionsOverview>(`${base(agency, workspace)}/overview${queryString(filters(f))}`),
  })

/** GET …/submissions/export: a CSV of what the list shows (managers). */
export const useExportSubmissions = (agency: string, workspace: string) =>
  useMutation({
    mutationFn: async (f: SubmissionFilters) => {
      const { blob, filename } = await apiBlob(`${base(agency, workspace)}/export${queryString(filters(f))}`)
      // The server's name, when CORS lets us read it; the same name otherwise.
      downloadFile(filename ?? `${workspace}-sign-ups-${new Date().toISOString().slice(0, 10)}.csv`, blob)
    },
  })

/** DELETE …/submissions/{id} (managers). */
export const useDeleteSubmission = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: submissionKeys.all(agency, workspace) }),
  })
}

/** DELETE …/submissions?email=: everything one person sent, held back ones too (managers). */
export const useDeleteSubmissionsByEmail = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (email: string) => apiFetch<SubmissionsDeleted>(`${base(agency, workspace)}${queryString({ email })}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: submissionKeys.all(agency, workspace) }),
  })
}
