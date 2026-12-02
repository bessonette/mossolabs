import { createFileRoute, Outlet } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { AgencyHeader } from '@/components/agency/agency-header'
import { agencyQueryOptions } from '@/hooks/useAgencies'
import { loadAgency, requireAuth } from '@/lib/route-guards'

// Layout for everything inside one agency (/a/{slug}/…). The loader loads the agency (404 for a
// slug you don't belong to → the not-found state); the band shows its name and sections, and each
// child page renders its own PageContainer + PageHeader below it.
export const Route = createFileRoute('/a/$agency')({
  beforeLoad: requireAuth,
  loader: ({ context, params }) => loadAgency(context.queryClient, params.agency),
  component: AgencyLayout,
})

function AgencyLayout() {
  const { agency: slug } = Route.useParams()
  const { data: agency } = useSuspenseQuery(agencyQueryOptions(slug))
  return (
    <>
      <AgencyHeader agency={agency} />
      <Outlet />
    </>
  )
}
