import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ProjectForm } from '@/components/project-form'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { useProject, useUpdateProject } from '@/hooks/useProjects'

export const Route = createFileRoute('/projects/$projectId/edit')({
  component: EditProject,
})

function EditProject() {
  const { projectId } = Route.useParams()
  const { data: project, isPending, error } = useProject(projectId)
  const update = useUpdateProject(projectId)
  const navigate = useNavigate()
  const toDetail = () => navigate({ to: '/projects/$projectId', params: { projectId } })

  return (
    <PageContainer width="form">
      <PageHeader
        eyebrow={
          <Link to="/projects/$projectId" params={{ projectId }} className="inline-flex items-center gap-1 hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            {project?.name ?? 'Project'}
          </Link>
        }
        title="Edit project"
      />
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : (
        <ProjectForm
          defaultValues={project}
          submitLabel="Save changes"
          error={update.error}
          isPending={update.isPending}
          onCancel={toDetail}
          onSubmit={(body) =>
            update.mutate(body, {
              onSuccess: () => {
                toast.success('Project saved')
                void toDetail()
              },
            })
          }
        />
      )}
    </PageContainer>
  )
}
