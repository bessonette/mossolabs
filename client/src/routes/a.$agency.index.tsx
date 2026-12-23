import { createFileRoute, Link } from '@tanstack/react-router'
import { FolderPlus, Plus } from 'lucide-react'
import { WorkspaceTable } from '@/components/agency/workspace-table'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { useAgency } from '@/hooks/useAgencies'
import { useWorkspaces } from '@/hooks/useWorkspaces'
import { canManage } from '@/lib/constants'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/')({
  component: WorkspacesPage,
})

function WorkspacesPage() {
  const { agency: slug } = Route.useParams()
  const { data: agency } = useAgency(slug)
  const { data: workspaces, isPending, error } = useWorkspaces(slug)
  const manager = canManage(agency?.role)

  // A read-only agency (no plan) can't add one: the banner above says why.
  const newLink = (variant: 'brand' | 'default') =>
    agency?.billing.can_write === false ? (
      <Button variant={variant} disabled>
        <Plus />
        New client
      </Button>
    ) : (
      <Button asChild variant={variant}>
        <Link to="/a/$agency/workspaces/new" params={{ agency: slug }}>
          <Plus />
          New client
        </Link>
      </Button>
    )

  return (
    <PageContainer>
      <PageHeader
        title="Clients"
        description={
          workspaces
            ? `${plural(workspaces.length, 'client')}${manager ? '' : ' assigned to you'}`
            : 'One per client.'
        }
        actions={manager ? newLink('brand') : undefined}
      />
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : workspaces.length === 0 ? (
        manager ? (
          <EmptyState icon={FolderPlus} title="No clients yet" description="Add one for each client you build email for." />
        ) : (
          <EmptyState
            icon={FolderPlus}
            title="No clients assigned to you"
            description="An owner or admin of the agency can assign you to a client."
          />
        )
      ) : (
        <WorkspaceTable agency={slug} workspaces={workspaces} />
      )}
    </PageContainer>
  )
}
