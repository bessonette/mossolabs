import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ActivityList } from '@/components/activity-list'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { ProjectStatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useDeleteProject, useProject, useProjectActivity } from '@/hooks/useProjects'
import { isApiError } from '@/lib/api'
import { fmtDate, fmtRelative } from '@/lib/format'

export const Route = createFileRoute('/projects/$projectId/')({
  component: ProjectDetail,
})

const backLink = (
  <Link to="/projects" className="inline-flex items-center gap-1 hover:text-foreground">
    <ArrowLeft className="size-4" aria-hidden />
    Projects
  </Link>
)

function ProjectDetail() {
  const { projectId } = Route.useParams()
  const { data: project, isPending, error } = useProject(projectId)
  const activity = useProjectActivity(projectId)
  const remove = useDeleteProject()
  const navigate = useNavigate()
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (isPending) {
    return (
      <PageContainer width="wide">
        <PageLoader />
      </PageContainer>
    )
  }
  if (error) {
    const missing = isApiError(error) && (error.status === 404 || error.status === 403)
    return (
      <PageContainer width="wide">
        <PageHeader eyebrow={backLink} title={missing ? 'Project not found' : 'Project'} />
        <ErrorAlert error={error}>{missing ? 'It may have been deleted, or it is not yours to see.' : undefined}</ErrorAlert>
      </PageContainer>
    )
  }

  return (
    <PageContainer width="wide">
      <PageHeader
        eyebrow={backLink}
        title={project.name}
        meta={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <ProjectStatusBadge value={project.status} />
            <span>Owned by {project.owner.name}</span>
            <span aria-hidden>·</span>
            <span title={fmtDate(project.updated_at, { time: true })}>Updated {fmtRelative(project.updated_at)}</span>
          </div>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/projects/$projectId/edit" params={{ projectId }}>
                <Pencil />
                Edit
              </Link>
            </Button>
            <Button variant="outline" onClick={() => setConfirmOpen(true)}>
              <Trash2 />
              Delete
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className={project.description ? 'whitespace-pre-line' : 'text-muted-foreground'}>
              {project.description ?? 'No description.'}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-muted-foreground">
              <dt>Created</dt>
              <dd className="text-foreground">{fmtDate(project.created_at)}</dd>
              <dt>Updated</dt>
              <dd className="text-foreground">{fmtDate(project.updated_at, { time: true })}</dd>
            </dl>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.isPending ? (
              <PageLoader />
            ) : activity.error ? (
              <ErrorAlert error={activity.error} />
            ) : (
              <ActivityList activities={activity.data} />
            )}
          </CardContent>
        </Card>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open)
          if (!open) remove.reset()
        }}
        title="Delete this project?"
        description={`“${project.name}” and its activity will be removed. This can't be undone.`}
        confirmLabel="Delete project"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          remove.mutate(project.id, {
            onSuccess: () => {
              toast.success(`Deleted “${project.name}”`)
              void navigate({ to: '/projects' })
            },
          })
        }
      />
    </PageContainer>
  )
}
