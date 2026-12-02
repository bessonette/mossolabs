import { createFileRoute, Link } from '@tanstack/react-router'
import { FolderPlus, Plus, SearchX } from 'lucide-react'
import { z } from 'zod'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ProjectFilters } from '@/components/project-filters'
import { ProjectTable } from '@/components/project-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useProjects } from '@/hooks/useProjects'
import { PROJECT_STATUSES } from '@/lib/constants'
import { plural } from '@/lib/format'

/**
 * List state lives in the URL, so every filtered view is a link: `/projects?q=report&status=draft`.
 * Invalid values fall back to "no filter" instead of erroring.
 */
const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(PROJECT_STATUSES).optional().catch(undefined),
})

export const Route = createFileRoute('/projects/')({
  validateSearch: searchSchema,
  component: ProjectsPage,
})

function ProjectsPage() {
  const { q = '', status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const debouncedQ = useDebouncedValue(q, 250)
  const { data: projects, isPending, error, isPlaceholderData } = useProjects({ q: debouncedQ, status })
  const filtered = !!(q || status)

  // `replace`: typing in the search box shouldn't add a history entry per keystroke.
  const setFilters = (next: { q?: string; status?: typeof status }) =>
    navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })

  return (
    <PageContainer>
      <PageHeader
        title="Projects"
        description={projects ? plural(projects.length, 'project') + (filtered ? ' match' : '') : 'Everything you are working on.'}
        actions={
          <Button asChild>
            <Link to="/projects/new">
              <Plus />
              New project
            </Link>
          </Button>
        }
      />
      <ProjectFilters
        className="mb-4"
        q={q}
        status={status}
        onQChange={(value) => setFilters({ q: value || undefined })}
        onStatusChange={(value) => setFilters({ status: value })}
      />
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : projects.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={SearchX}
            title="No projects match"
            description="Try another search or status."
            action={
              <Button variant="outline" onClick={() => navigate({ search: {}, replace: true })}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={FolderPlus}
            title="No projects yet"
            description="Create your first project to get started."
            action={
              <Button asChild>
                <Link to="/projects/new">New project</Link>
              </Button>
            }
          />
        )
      ) : (
        <ProjectTable projects={projects} stale={isPlaceholderData || q !== debouncedQ} />
      )}
    </PageContainer>
  )
}
