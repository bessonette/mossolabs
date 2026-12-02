import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ProjectForm } from '@/components/project-form'
import { useCreateProject } from '@/hooks/useProjects'

export const Route = createFileRoute('/projects/new')({
  component: NewProject,
})

function NewProject() {
  const create = useCreateProject()
  const navigate = useNavigate()
  return (
    <PageContainer width="form">
      <PageHeader
        eyebrow={
          <Link to="/projects" className="inline-flex items-center gap-1 hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            Projects
          </Link>
        }
        title="New project"
      />
      <ProjectForm
        submitLabel="Create project"
        error={create.error}
        isPending={create.isPending}
        onCancel={() => navigate({ to: '/projects' })}
        onSubmit={(body) =>
          create.mutate(body, {
            onSuccess: (project) => {
              toast.success(`Created “${project.name}”`)
              void navigate({ to: '/projects/$projectId', params: { projectId: String(project.id) } })
            },
          })
        }
      />
    </PageContainer>
  )
}
