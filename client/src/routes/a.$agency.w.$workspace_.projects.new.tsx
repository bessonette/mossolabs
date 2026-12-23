import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { NewProjectForm } from '@/components/projects/new-project-form'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { useCreateProject, usePeople } from '@/hooks/useProjects'
import { useWorkspace } from '@/hooks/useWorkspaces'

export const Route = createFileRoute('/a/$agency/w/$workspace_/projects/new')({
  component: NewProjectPage,
})

function NewProjectPage() {
  const { agency, workspace } = Route.useParams()
  const navigate = useNavigate()
  const ws = useWorkspace(agency, workspace)
  const people = usePeople(agency, workspace)
  const create = useCreateProject(agency, workspace)
  const toList = () => navigate({ to: '/a/$agency/w/$workspace/projects', params: { agency, workspace } })

  return (
    <PageContainer width="narrow">
      <PageHeader
        eyebrow={
          <Link to="/a/$agency/w/$workspace/projects" params={{ agency, workspace }} className="inline-flex items-center gap-1 hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            {ws.data ? `${ws.data.name} projects` : 'Projects'}
          </Link>
        }
        title="New project"
        description="Name the job, list what the client is owed, and paste the brief."
      />
      {people.isPending ? (
        <PageLoader />
      ) : people.error ? (
        <ErrorAlert error={people.error} />
      ) : (
        <NewProjectForm
          people={people.data}
          error={create.error}
          isPending={create.isPending}
          onCancel={toList}
          onSubmit={(body) =>
            create.mutate(body, {
              onSuccess: (p) => {
                toast.success(`Created “${p.name}”`)
                void navigate({ to: '/a/$agency/w/$workspace/projects/$project', params: { agency, workspace, project: String(p.id) } })
              },
            })
          }
        />
      )}
    </PageContainer>
  )
}
