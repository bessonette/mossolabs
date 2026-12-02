import { MutationCache, QueryClient, type Query } from '@tanstack/react-query'
import { isApiError } from '@/lib/api'

/**
 * 4xx responses (403/404/422) won't fix themselves, so don't sit on a loader through three
 * retries; 5xx and network errors still retry (up to 3 times).
 */
export const retryUnlessClientError = (failureCount: number, error: unknown): boolean => {
  if (isApiError(error) && error.status >= 400 && error.status < 500) return false
  return failureCount < 3
}

/**
 * The agency queries that carry its billing: my agencies (`['agencies']`), one agency
 * (`['agencies', slug, 'show']`) and its billing page (`['agencies', slug, 'billing']`).
 * See useAgencies / useBilling.
 */
const isBillingQuery = ({ queryKey: k }: Query) =>
  k[0] === 'agencies' && (k.length === 1 || k[2] === 'show' || k[2] === 'billing')

/**
 * The app's QueryClient (main.tsx). Storybook makes its own, with no retries at all.
 * A 402 from any mutation means the agency's plan changed under us (it lapsed, or filled up):
 * refetch its billing so the banner and the disabled buttons catch up. The mutation's own
 * onError still shows the server's message.
 */
export const createQueryClient = (): QueryClient => {
  const client: QueryClient = new QueryClient({
    defaultOptions: { queries: { retry: retryUnlessClientError } },
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isApiError(error) && error.status === 402) void client.invalidateQueries({ predicate: isBillingQuery })
      },
    }),
  })
  return client
}
