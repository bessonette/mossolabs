import { createFileRoute, redirect } from '@tanstack/react-router'
import { Building2 } from 'lucide-react'
import { AgencyList } from '@/components/agency/agency-list'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/query-state'
import { agenciesQueryOptions } from '@/hooks/useAgencies'
import { useSuspenseQuery } from '@tanstack/react-query'
import { requireAuth } from '@/lib/route-guards'

/** HOME_PATH. One agency: straight into it. None: how to get one. Several: pick. */
export const Route = createFileRoute('/agencies')({
  beforeLoad: requireAuth,
  loader: async ({ context }) => {
    // fetchQuery (not ensureQueryData): refetch when stale, e.g. right after joining an agency.
    const agencies = await context.queryClient.fetchQuery(agenciesQueryOptions)
    if (agencies.length === 1) throw redirect({ to: '/a/$agency', params: { agency: agencies[0].slug }, replace: true })
  },
  component: AgenciesPage,
})

function AgenciesPage() {
  const { data: agencies } = useSuspenseQuery(agenciesQueryOptions)
  return (
    <PageContainer width="narrow">
      <PageHeader title="Your agencies" description={agencies.length ? 'Pick the agency to work in.' : undefined} />
      {agencies.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="You're not in an agency yet"
          description="Agencies are joined by invite. Ask someone at your agency for an invite link and open it while you are logged in."
        />
      ) : (
        <AgencyList agencies={agencies} />
      )}
    </PageContainer>
  )
}
