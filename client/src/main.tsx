import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { ThemeProvider } from '@/components/theme-provider'
import { NotFound, RouteError } from '@/components/route-states'
import { TooltipProvider } from '@/components/ui/tooltip'
import { createQueryClient } from '@/lib/query-client'
import './index.css'

// The generated route tree (the router plugin writes it on dev/build; gitignored).
import { routeTree } from './routeTree.gen'
import { SHOW_DEVTOOLS } from '@/lib/app'

const queryClient = createQueryClient()

const router = createRouter({
  routeTree,
  // Loaders can `context.queryClient.ensureQueryData(...)` (see routes/__root.tsx).
  context: { queryClient },
  defaultPreload: 'intent',
  // With React Query owning the cache, let it decide freshness on preload.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultNotFoundComponent: NotFound,
  defaultErrorComponent: RouteError,
})

// Register the router instance for type safety (typed <Link to>, useSearch, …).
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
        {SHOW_DEVTOOLS && <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />}
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
