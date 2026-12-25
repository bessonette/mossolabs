import { useEffect, useState } from 'react'
import { createFileRoute, Link, useLocation, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Copy, PackagePlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { AddDeliverableDialog } from '@/components/projects/add-deliverable-dialog'
import { BriefSection } from '@/components/projects/brief-section'
import { CloneProjectDialog } from '@/components/projects/clone-project-dialog'
import { DeliverableCard } from '@/components/projects/deliverable-card'
import { ProgressMeter } from '@/components/projects/progress-meter'
import { ProjectFacts } from '@/components/projects/project-facts'
import { StageDates } from '@/components/projects/stage-dates'
import { TaskList } from '@/components/projects/task-list'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useCanWrite } from '@/hooks/useAgencies'
import {
  useAddDeliverable,
  useAddTask,
  useCloneProject,
  useDeleteDeliverable,
  useDeleteProject,
  useDeleteTask,
  useProject,
  usePeople,
  useUpdateDeliverable,
  useUpdateProject,
  useUpdateTask,
  type Deliverable,
  type Person,
  type Project,
  type Task,
  type UpdateTaskBody,
} from '@/hooks/useProjects'
import { useTemplates } from '@/hooks/useTemplates'
import { isApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { waitOptions } from '@/lib/projects'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/w/$workspace_/projects/$project')({
  component: ProjectPage,
})

function ProjectPage() {
  const { agency, workspace, project: id } = Route.useParams()
  const project = useProject(agency, workspace, Number(id))
  const people = usePeople(agency, workspace)

  const back = (name?: string) => (
    <Link to="/a/$agency/w/$workspace/projects" params={{ agency, workspace }} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      {name ? `${name} projects` : 'Projects'}
    </Link>
  )

  if (project.isPending || people.isPending) {
    return (
      <PageContainer width="wide">
        <PageLoader />
      </PageContainer>
    )
  }
  const error = project.error ?? people.error
  if (error || !project.data || !people.data) {
    const missing = isApiError(error) && error.status === 404
    return (
      <PageContainer width="wide">
        <PageHeader eyebrow={back()} title={missing ? 'Project not found' : 'Project'} />
        <ErrorAlert error={error}>{missing ? 'It may have been deleted, or you cannot open its client.' : undefined}</ErrorAlert>
      </PageContainer>
    )
  }
  return <ProjectView agency={agency} workspace={workspace} project={project.data} people={people.data} back={back(project.data.workspace.name)} />
}

/** Toast the API's message (a 403 on a sign-off says who can). */
const toastError = (e: unknown) => toast.error(errorMessage(e) ?? 'That did not save. Try again.')

function ProjectView({
  agency,
  workspace,
  project,
  people,
  back,
}: {
  agency: string
  workspace: string
  project: Project
  people: Person[]
  back: React.ReactNode
}) {
  const navigate = useNavigate()
  const canWrite = useCanWrite(agency)
  const disabled = !canWrite
  const templates = useTemplates(agency, workspace)

  const update = useUpdateProject(agency, workspace, project.id)
  const remove = useDeleteProject(agency, workspace)
  const clone = useCloneProject(agency, workspace, project.id)
  const addDeliverable = useAddDeliverable(agency, workspace, project.id)
  const updateDeliverable = useUpdateDeliverable(agency, workspace, project.id)
  const deleteDeliverable = useDeleteDeliverable(agency, workspace, project.id)
  const addTask = useAddTask(agency, workspace, project.id)
  const updateTask = useUpdateTask(agency, workspace, project.id)
  const deleteTask = useDeleteTask(agency, workspace, project.id)

  const [cloning, setCloning] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [adding, setAdding] = useState(false)
  const [removingDeliverable, setRemovingDeliverable] = useState<Deliverable | null>(null)

  const taskHandlers = (deliverableId: number | null) => ({
    onToggle: (task: Task, done: boolean) => updateTask.mutate({ id: task.id, done }, { onError: toastError }),
    onUpdate: (task: Task, body: UpdateTaskBody) => updateTask.mutate({ id: task.id, ...body }, { onError: toastError }),
    onDelete: (task: Task) =>
      deleteTask.mutate(task.id, { onSuccess: () => toast.success(`Deleted “${task.title}”`), onError: toastError }),
    onAdd: (title: string) => addTask.mutate({ title, deliverable_id: deliverableId }, { onError: toastError }),
  })
  const projectTasks = taskHandlers(null)

  // Opened from a task board (`#task-{id}`): bring that task into view, mark it a moment, and give its
  // tick box the focus. Here, not by the router: the project loads after the navigation.
  const { hash } = useLocation()
  useEffect(() => {
    const row = hash.startsWith('task-') ? document.getElementById(hash) : null
    if (!row) return
    row.scrollIntoView({ block: 'center' })
    row.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus({ preventScroll: true })
    row.classList.add('bg-accent')
    const timer = setTimeout(() => row.classList.remove('bg-accent'), 1500)
    return () => clearTimeout(timer)
  }, [hash])
  const waitable = waitOptions(project)

  return (
    <PageContainer width="wide">
      <PageHeader
        eyebrow={back}
        title={
          <>
            {project.name}
            {project.code && <span className="ml-3 align-middle font-mono text-base text-muted-foreground">{project.code}</span>}
          </>
        }
        actions={
          <>
            <Button variant="outline" disabled={disabled} onClick={() => setCloning(true)}>
              <Copy />
              Clone
            </Button>
            <Button variant="outline" disabled={disabled} onClick={() => setDeleting(true)}>
              <Trash2 />
              Delete
            </Button>
          </>
        }
      />

      <div className="mb-10 flex flex-col gap-6">
        <ProjectFacts project={project} people={people} disabled={disabled} onUpdate={(body) => update.mutate(body, { onError: toastError })} />
        <div className="border p-4">
          <ProgressMeter progress={project.progress} />
        </div>
      </div>

      <section className="mb-10" aria-labelledby="stage-dates">
        <SectionHeader title={<span id="stage-dates">Stage dates</span>} description="New checklist tasks take these dates. Tasks already made keep theirs." />
        <StageDates
          value={project.stage_dates}
          disabled={disabled}
          onChange={(stage_dates) => update.mutate({ stage_dates }, { onError: toastError })}
        />
      </section>

      <section className="mb-10" aria-labelledby="deliverables">
        <SectionHeader
          title={<span id="deliverables">Deliverables</span>}
          description={
            project.deliverables.length
              ? `${project.progress.deliverables_done} of ${plural(project.deliverables.length, 'deliverable')} signed off. Finishing the tasks does not sign one off.`
              : 'What the client is owed.'
          }
          actions={
            <Button variant="brand" disabled={disabled} onClick={() => setAdding(true)}>
              <PackagePlus />
              Add deliverable
            </Button>
          }
        />
        {project.deliverables.length === 0 ? (
          <EmptyState title="No deliverables yet" description="Add the emails, pages and forms this project owes the client." />
        ) : (
          <div className="flex flex-col gap-4">
            {project.deliverables.map((d) => {
              const tasks = taskHandlers(d.id)
              return (
                <DeliverableCard
                  key={d.id}
                  agency={agency}
                  workspace={workspace}
                  deliverable={d}
                  people={people}
                  templates={templates.data}
                  disabled={disabled}
                  onUpdate={(body) => updateDeliverable.mutate({ id: d.id, ...body }, { onError: toastError })}
                  onDelete={() => setRemovingDeliverable(d)}
                  onToggleTask={tasks.onToggle}
                  onUpdateTask={tasks.onUpdate}
                  onDeleteTask={tasks.onDelete}
                  onAddTask={tasks.onAdd}
                  waitable={waitable}
                />
              )
            })}
          </div>
        )}
      </section>

      <section className="mb-10" aria-labelledby="project-tasks">
        <SectionHeader title={<span id="project-tasks">Project tasks</span>} description="Work that belongs to no single deliverable." />
        <TaskList
          tasks={project.tasks}
          people={people}
          owner="the project"
          disabled={disabled}
          onToggle={projectTasks.onToggle}
          onUpdate={projectTasks.onUpdate}
          onDelete={projectTasks.onDelete}
          onAdd={projectTasks.onAdd}
          waitable={waitable}
        />
      </section>

      <BriefSection
        brief={project.brief}
        disabled={disabled}
        isSaving={update.isPending}
        onSave={(brief) => update.mutate({ brief }, { onSuccess: () => toast.success('Brief saved'), onError: toastError })}
      />

      <AddDeliverableDialog
        open={adding}
        onOpenChange={(open) => {
          setAdding(open)
          if (!open) addDeliverable.reset()
        }}
        error={addDeliverable.error}
        isPending={addDeliverable.isPending}
        onSubmit={(body) =>
          addDeliverable.mutate(body, {
            onSuccess: (d) => {
              toast.success(`Added “${d.name}”`)
              setAdding(false)
            },
          })
        }
      />
      <CloneProjectDialog
        open={cloning}
        onOpenChange={(open) => {
          setCloning(open)
          if (!open) clone.reset()
        }}
        project={project}
        error={clone.error}
        isPending={clone.isPending}
        onSubmit={(body) =>
          clone.mutate(body, {
            onSuccess: (p) => {
              toast.success(`Cloned as “${p.name}”`)
              setCloning(false)
              void navigate({ to: '/a/$agency/w/$workspace/projects/$project', params: { agency, workspace, project: String(p.id) } })
            },
          })
        }
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(false)
            remove.reset()
          }
        }}
        title="Delete this project?"
        description={`“${project.name}” goes with its ${plural(project.deliverables.length, 'deliverable')} and ${plural(project.progress.tasks, 'task')}. Linked emails stay. This can't be undone.`}
        confirmLabel="Delete project"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          remove.mutate(project.id, {
            onSuccess: () => {
              toast.success(`Deleted “${project.name}”`)
              void navigate({ to: '/a/$agency/w/$workspace/projects', params: { agency, workspace } })
            },
          })
        }
      />
      <ConfirmDialog
        open={!!removingDeliverable}
        onOpenChange={(open) => {
          if (!open) {
            setRemovingDeliverable(null)
            deleteDeliverable.reset()
          }
        }}
        title="Delete this deliverable?"
        description={
          removingDeliverable
            ? `“${removingDeliverable.name}” goes with its ${plural(removingDeliverable.tasks.length, 'task')}. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete deliverable"
        variant="destructive"
        isPending={deleteDeliverable.isPending}
        error={deleteDeliverable.error}
        onConfirm={() =>
          removingDeliverable &&
          deleteDeliverable.mutate(removingDeliverable.id, {
            onSuccess: () => {
              toast.success(`Deleted “${removingDeliverable.name}”`)
              setRemovingDeliverable(null)
            },
          })
        }
      />
    </PageContainer>
  )
}
