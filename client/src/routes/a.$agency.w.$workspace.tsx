import { createFileRoute, Outlet } from '@tanstack/react-router'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { useWorkspace } from '@/hooks/useWorkspaces'
import { isApiError } from '@/lib/api'

// Layout for a client's sections (/a/{agency}/w/{workspace}/…): its name as the page's h1, then
// the section. The sections themselves are in the agency layout's sidebar. The editors
// (`$workspace_.t.$template` etc.) are outside this layout: they take the whole page. A project and
// the new-project form (`$workspace_.projects.*`) are outside it too: each has its own h1.
export const Route = createFileRoute('/a/$agency/w/$workspace')({
  component: WorkspaceLayout,
})

function WorkspaceLayout() {
  const { agency, workspace: slug } = Route.useParams()
  const { data: workspace, isPending, error } = useWorkspace(agency, slug)
  if (isPending) {
    return (
      <PageContainer width="wide">
        <PageLoader />
      </PageContainer>
    )
  }
  if (error) {
    const missing = isApiError(error) && error.status === 404
    return (
      <PageContainer width="wide">
        <PageHeader title={missing ? 'Client not found' : 'Client'} />
        <ErrorAlert error={error}>{missing ? 'It may have been deleted, or you are not assigned to it.' : undefined}</ErrorAlert>
      </PageContainer>
    )
  }

  return (
    <PageContainer width="wide">
      <PageHeader title={workspace.name} className="mb-6" />
      <Outlet />
    </PageContainer>
  )
}
