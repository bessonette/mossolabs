import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { WorkspaceNav } from '@/components/agency/workspace-nav'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { useAgency } from '@/hooks/useAgencies'
import { useWorkspace } from '@/hooks/useWorkspaces'
import { isApiError } from '@/lib/api'
import { canManage } from '@/lib/constants'

// Layout for a workspace's sections (/a/{agency}/w/{workspace}/…): its name as the page's h1, the
// section tabs (Templates, Blocks, Images, Styles, Settings), then the section. The editors
// (`$workspace_.t.$template` etc.) are outside this layout: they take the whole page.
export const Route = createFileRoute('/a/$agency/w/$workspace')({
  component: WorkspaceLayout,
})

function WorkspaceLayout() {
  const { agency, workspace: slug } = Route.useParams()
  const { data: workspace, isPending, error } = useWorkspace(agency, slug)
  const { data: me } = useAgency(agency)

  const backLink = (
    <Link to="/a/$agency" params={{ agency }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Workspaces
    </Link>
  )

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
        <PageHeader eyebrow={backLink} title={missing ? 'Workspace not found' : 'Workspace'} />
        <ErrorAlert error={error}>{missing ? 'It may have been deleted, or you are not assigned to it.' : undefined}</ErrorAlert>
      </PageContainer>
    )
  }

  return (
    <PageContainer width="wide">
      <PageHeader eyebrow={backLink} title={workspace.name} className="mb-4" />
      <WorkspaceNav agency={agency} workspace={slug} manager={canManage(me?.role)} />
      <Outlet />
    </PageContainer>
  )
}
