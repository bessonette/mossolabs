import { createFileRoute } from '@tanstack/react-router'
import { FolderKanban } from 'lucide-react'
import { z } from 'zod'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ProjectList } from '@/components/projects/project-list'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { NativeSelect } from '@/components/ui/native-select'
import { useAgencyProjects } from '@/hooks/useProjects'
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, toOptions, type ProjectStatus } from '@/lib/constants'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/projects')({
  validateSearch: z.object({ status: z.enum(PROJECT_STATUSES).optional().catch(undefined) }),
  component: AgencyProjectsPage,
})

/** Every project in the workspaces you can open, under its client. */
function AgencyProjectsPage() {
  const { agency } = Route.useParams()
  const { status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const projects = useAgencyProjects(agency, status)

  return (
    <PageContainer>
      <PageHeader
        title="Projects"
        description={
          projects.data
            ? `${plural(projects.data.length, 'project')}${status ? ` ${PROJECT_STATUS_LABELS[status].toLowerCase()}` : ''}, by client.`
            : 'Every project of the clients you can open.'
        }
        actions={
          <NativeSelect
            aria-label="Status"
            className="w-44"
            placeholder="All statuses"
            options={toOptions(PROJECT_STATUSES, PROJECT_STATUS_LABELS)}
            value={status ?? ''}
            onChange={(e) => navigate({ search: { status: (e.target.value || undefined) as ProjectStatus | undefined }, replace: true })}
          />
        }
      />
      {projects.isPending ? (
        <PageLoader />
      ) : projects.error ? (
        <ErrorAlert error={projects.error} />
      ) : projects.data.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={status ? `No ${PROJECT_STATUS_LABELS[status].toLowerCase()} projects` : 'No projects yet'}
          description={status ? 'Try another status.' : 'Open a client and create one from its Projects page.'}
        />
      ) : (
        <ProjectList agency={agency} projects={projects.data} groupByWorkspace />
      )}
    </PageContainer>
  )
}
