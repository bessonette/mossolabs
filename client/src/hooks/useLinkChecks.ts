import { useMutation } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { CheckLinksBody, LinkCheck } from '@/lib/api-client/types'
import { workspacePath } from './useWorkspaces'

export type { LinkCheck }

/** As the API takes them in one request. */
const BATCH = 40

/**
 * POST …/link-checks — ask the server whether each address answers (the browser cannot ask
 * another origin). Nothing is stored, so there is nothing to invalidate. More than a batch
 * goes in several requests, one after the other.
 */
export const useCheckLinks = (agency: string, workspace: string) =>
  useMutation({
    mutationFn: async (urls: string[]) => {
      const results: LinkCheck[] = []
      for (let i = 0; i < urls.length; i += BATCH) {
        const body: CheckLinksBody = { urls: urls.slice(i, i + BATCH) }
        results.push(...(await apiFetch<LinkCheck[]>(`${workspacePath(agency, workspace)}/link-checks`, { method: 'POST', ...jsonBody(body) })))
      }
      return results
    },
  })
