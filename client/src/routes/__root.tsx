import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import type { QueryClient } from '@tanstack/react-query'
import { AccountMenu } from '@/components/account-menu'
import { AppNav, AppShell, type NavItem } from '@/components/app-shell'
import { NotFound, RouteError } from '@/components/route-states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Toaster } from '@/components/ui/sonner'
import { useAuthToken, useLogout, useUser } from '@/hooks/useAuth'
import { useFullHeight } from '@/hooks/useFullHeight'
import { SHOW_DEVTOOLS } from '@/lib/app'

/** What every route's `beforeLoad` / `loader` receives as `context` (set in main.tsx). */
export interface RouterContext {
  queryClient: QueryClient
}

/** Top-bar links for signed-in users. Add an entry per top-level page. */
const NAV: NavItem[] = [{ to: '/agencies', label: 'Agencies', alsoActiveOn: ['/a/'] }]
/** Added for staff (`users.is_staff`). */
const STAFF_NAV: NavItem[] = [{ to: '/staff', label: 'Staff' }]

/** The top bar's right side: the account menu, or "Log in" for guests. */
function Account() {
  const token = useAuthToken()
  const { data: user } = useUser()
  const logout = useLogout()
  if (!token) {
    return (
      <Button asChild variant="outline" size="sm">
        <Link to="/login">Log in</Link>
      </Button>
    )
  }
  if (!user) return <Skeleton className="h-9 w-32" aria-label="Loading account" />
  return <AccountMenu user={user} onLogout={() => logout.mutate()} isLoggingOut={logout.isPending} />
}

function RootLayout() {
  const token = useAuthToken()
  const { data: user } = useUser()
  const nav = token ? (user?.is_staff ? [...NAV, ...STAFF_NAV] : NAV) : []
  const fullHeight = useFullHeight()
  return (
    <>
      <AppShell nav={<AppNav items={nav} />} account={<Account />} footer={!fullHeight} fullHeight={fullHeight}>
        <Outlet />
      </AppShell>
      <Toaster position="bottom-right" />
      {SHOW_DEVTOOLS && <TanStackRouterDevtools position="bottom-right" />}
    </>
  )
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  // Unmatched URLs render inside the shell (in the root <Outlet/>).
  notFoundComponent: NotFound,
  errorComponent: RouteError,
})
