import { QueryClient } from '@tanstack/react-query'
import { isApiError } from '@/lib/api'

/**
 * 4xx responses (403/404/422) won't fix themselves, so don't sit on a loader through three
 * retries; 5xx and network errors still retry (up to 3 times).
 */
export const retryUnlessClientError = (failureCount: number, error: unknown): boolean => {
  if (isApiError(error) && error.status >= 400 && error.status < 500) return false
  return failureCount < 3
}

/** The app's QueryClient (main.tsx). Storybook makes its own, with no retries at all. */
export const createQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: { queries: { retry: retryUnlessClientError } },
  })
