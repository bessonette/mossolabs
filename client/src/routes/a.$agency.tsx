import { createFileRoute, Outlet } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { AgencyHeader } from '@/components/agency/agency-header'
import { BillingBanner } from '@/components/billing/billing-banner'
import { PAGE_GUTTER } from '@/components/page-container'
import { agencyQueryOptions } from '@/hooks/useAgencies'
import { useFullHeight } from '@/hooks/useFullHeight'
import { isOwner } from '@/lib/constants'
import { loadAgency, requireAuth } from '@/lib/route-guards'

// Layout for everything inside one agency (/a/{slug}/…). The loader loads the agency (404 for a
// slug you don't belong to → the not-found state); the band shows its name and sections, then the
// billing notice when there is one (trial ending, payment failed, read-only), and each child page
// renders its own PageContainer + PageHeader below it. Full-height pages (the editors) go without
// the band.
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
  return (
    <>
      {!fullHeight && (
        <>
          <AgencyHeader agency={agency} />
          {/* `empty:hidden`: no gap when there is nothing to say. */}
          <div className={`${PAGE_GUTTER} mt-6 empty:hidden`}>
            <BillingBanner billing={agency.billing} agencySlug={agency.slug} isOwner={isOwner(agency.role)} />
          </div>
        </>
      )}
      <Outlet />
    </>
  )
}
