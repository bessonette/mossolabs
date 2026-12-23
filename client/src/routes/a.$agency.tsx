import { createFileRoute, Outlet, useParams } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { AgencySidebar } from '@/components/agency/agency-sidebar'
import { BillingBanner } from '@/components/billing/billing-banner'
import { PAGE_GUTTER } from '@/components/page-container'
import { agencyQueryOptions } from '@/hooks/useAgencies'
import { useFullHeight } from '@/hooks/useFullHeight'
import { isOwner } from '@/lib/constants'
import { loadAgency, requireAuth } from '@/lib/route-guards'

// Layout for everything inside one agency (/a/{slug}/…). The loader loads the agency (404 for a
// slug you don't belong to → the not-found state). The sidebar is the one navigation: the agency's
// pages, or the client's sections once you are inside one (`/w/{workspace}`); which agency and
// client is in the top bar (ContextCrumbs, in __root). Beside it: the billing notice when there is
// one (trial ending, payment failed, read-only), then the page with its own PageContainer +
// PageHeader. Full-height pages (the editors) go without the sidebar.
export const Route = createFileRoute('/a/$agency')({
  beforeLoad: requireAuth,
  loader: ({ context, params }) => loadAgency(context.queryClient, params.agency),
  component: AgencyLayout,
})

function AgencyLayout() {
  const { agency: slug } = Route.useParams()
  const { data: agency } = useSuspenseQuery(agencyQueryOptions(slug))
  // The editors take the whole height under the top bar; they link back themselves.
  const fullHeight = useFullHeight()
  // Not `Route.useParams`: the client's slug belongs to a child route.
  const { workspace } = useParams({ strict: false })
  if (fullHeight) return <Outlet />
  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col lg:flex-row">
      <aside className="shrink-0 border-b px-4 pt-3 sm:px-8 lg:sticky lg:top-14 lg:h-[calc(100svh-3.5rem)] lg:w-60 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-0 lg:py-8 lg:pl-5 xl:pl-9">
        <AgencySidebar agency={agency} workspace={workspace} />
      </aside>
      <div className="min-w-0 flex-1">
        {/* `empty:hidden`: no gap when there is nothing to say. */}
        <div className={`${PAGE_GUTTER} mt-6 empty:hidden`}>
          <BillingBanner billing={agency.billing} agencySlug={agency.slug} isOwner={isOwner(agency.role)} />
        </div>
        <Outlet />
      </div>
    </div>
  )
}
