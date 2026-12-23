import { Link, Outlet, createRootRouteWithContext, useParams } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import type { QueryClient } from '@tanstack/react-query'
import { AccountMenu } from '@/components/account-menu'
import { AppNav, AppShell, type NavItem } from '@/components/app-shell'
import { ContextCrumbs } from '@/components/context-crumbs'
import { NotFound, RouteError } from '@/components/route-states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Toaster } from '@/components/ui/sonner'
import { useAgencies } from '@/hooks/useAgencies'
import { useAuthToken, useLogout, useUser } from '@/hooks/useAuth'
import { useFullHeight } from '@/hooks/useFullHeight'
import { useWorkspaces } from '@/hooks/useWorkspaces'
import { SHOW_DEVTOOLS } from '@/lib/app'

/** What every route's `beforeLoad` / `loader` receives as `context` (set in main.tsx). */
export interface RouterContext {
  queryClient: QueryClient
}

/** Top-bar links for signed-in users outside an agency. Inside one, ContextCrumbs takes their place. */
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

/**
 * Inside an agency the top bar says where you are (agency / client) instead of linking to the list
 * of agencies: each part switches to another at its level. Until the lists arrive, the slugs stand in.
 */
function Crumbs({ agency, workspace }: { agency: string; workspace?: string }) {
  const { data: agencies = [] } = useAgencies()
  const { data: workspaces = [] } = useWorkspaces(agency)
  return (
    <ContextCrumbs
      agency={agencies.find((a) => a.slug === agency) ?? { slug: agency, name: agency }}
      agencies={agencies}
      workspace={workspace ? (workspaces.find((w) => w.slug === workspace) ?? { slug: workspace, name: workspace }) : undefined}
      workspaces={workspaces}
    />
  )
}

function RootLayout() {
  const token = useAuthToken()
  const { data: user } = useUser()
  const { agency, workspace } = useParams({ strict: false })
  const inAgency = Boolean(token && agency)
  const links = token ? [...(inAgency ? [] : NAV), ...(user?.is_staff ? STAFF_NAV : [])] : []
  const nav = (
    <div className="flex min-w-0 items-center gap-2">
      {inAgency && <Crumbs agency={agency!} workspace={workspace} />}
      <AppNav items={links} />
    </div>
  )
  const fullHeight = useFullHeight()
  return (
    <>
      <AppShell nav={nav} account={<Account />} footer={!fullHeight} fullHeight={fullHeight}>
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
