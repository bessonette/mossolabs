import { createFileRoute, Link } from '@tanstack/react-router'
import { FolderKanban, Plus } from 'lucide-react'
import { z } from 'zod'
import { ProjectList } from '@/components/projects/project-list'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { useCanWrite } from '@/hooks/useAgencies'
import { useProjects } from '@/hooks/useProjects'
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, toOptions, type ProjectStatus } from '@/lib/constants'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/w/$workspace/projects')({
  validateSearch: z.object({ status: z.enum(PROJECT_STATUSES).optional().catch(undefined) }),
  component: WorkspaceProjectsPage,
})

function WorkspaceProjectsPage() {
  const { agency, workspace } = Route.useParams()
  const { status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const projects = useProjects(agency, workspace, status)
  const canWrite = useCanWrite(agency)

  const newProject = (
    <Button asChild variant="brand">
      <Link to="/a/$agency/w/$workspace/projects/new" params={{ agency, workspace }}>
        <Plus />
        New project
      </Link>
    </Button>
  )

  return (
    <>
      <SectionHeader
        title="Projects"
        description={projects.data ? plural(projects.data.length, 'project') : 'Jobs for this client: what is owed, and the work.'}
        actions={
          <>
            <NativeSelect
              aria-label="Status"
              className="w-40"
              placeholder="All statuses"
              options={toOptions(PROJECT_STATUSES, PROJECT_STATUS_LABELS)}
              value={status ?? ''}
              onChange={(e) => navigate({ search: { status: (e.target.value || undefined) as ProjectStatus | undefined }, replace: true })}
            />
            {/* A read-only agency creates nothing: the banner above says why. */}
            {canWrite && newProject}
          </>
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
          description={
            status ? 'Try another status.' : 'A project lists what the client is owed (emails, pages, forms) and the work to make it.'
          }
        />
      ) : (
        <ProjectList agency={agency} projects={projects.data} />
      )}
    </>
  )
}
