import { createFileRoute } from '@tanstack/react-router'
import { ActivityList } from '@/components/activity-list'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { Card, CardContent } from '@/components/ui/card'
import { useAgencyActivity } from '@/hooks/useAgencies'
import { useWorkspaces } from '@/hooks/useWorkspaces'
import { requireManager } from '@/lib/route-guards'

export const Route = createFileRoute('/a/$agency/activity')({
  loader: ({ context, params }) => requireManager(context.queryClient, params.agency),
  component: AgencyActivityPage,
})

function AgencyActivityPage() {
  const { agency } = Route.useParams()
  const { data: activities, isPending, error } = useAgencyActivity(agency)
  // Names the workspace of template / block / style entries (they record its id).
  const { data: workspaces } = useWorkspaces(agency)
  return (
    <PageContainer width="wide">
      <PageHeader title="Activity" description="The last 100 changes to the agency, its members, invites and workspaces, and their templates, blocks and styles." />
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : (
        <Card>
          <CardContent>
            <ActivityList activities={activities} workspaces={workspaces} />
          </CardContent>
        </Card>
      )}
    </PageContainer>
  )
}
