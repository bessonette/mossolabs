import { createFileRoute } from '@tanstack/react-router'
import { Columns3, List, ListTodo, SearchX } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { TaskBoard } from '@/components/projects/task-board'
import { TaskFilterBar } from '@/components/projects/task-filter-bar'
import { WorkspaceTaskTable } from '@/components/projects/workspace-task-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { Segmented } from '@/components/segmented'
import { useCanWrite } from '@/hooks/useAgencies'
import { useMembers } from '@/hooks/useMembers'
import { useAgencyProjects } from '@/hooks/useProjects'
import { useAgencyTasks, useMoveTask, type TaskStatus, type WorkspaceTask } from '@/hooks/useTasks'
import { useWorkspaces } from '@/hooks/useWorkspaces'
import { BOARD_DONE_DAYS, WORK_STAGES } from '@/lib/constants'
import { errorMessage } from '@/lib/errors'
import { plural } from '@/lib/format'
import { toggledStatus } from '@/lib/projects'

const VIEWS = [
  { value: 'board', label: 'Board', icon: Columns3 },
  { value: 'list', label: 'List', icon: List },
] as const

export const Route = createFileRoute('/a/$agency/tasks')({
  validateSearch: z.object({
    view: z.enum(['board', 'list']).optional().catch(undefined),
    /** A client's slug. */
    client: z.string().max(120).optional().catch(undefined),
    project: z.number().int().positive().optional().catch(undefined),
    /** `me`, `none` (unassigned), or a user's id. */
    assignee: z.string().regex(/^(me|none|\d+)$/).optional().catch(undefined),
    stage: z.enum(WORK_STAGES).optional().catch(undefined),
    overdue: z.boolean().optional().catch(undefined),
    blocked: z.boolean().optional().catch(undefined),
  }),
  component: AgencyTasksPage,
})

/**
 * Every task of the active projects of the clients you can open, as a board (To do, In progress,
 * Done in the last two weeks) or the open ones as a list.
 */
function AgencyTasksPage() {
  const { agency } = Route.useParams()
  const { view = 'board', client, project, assignee, stage, overdue, blocked } = Route.useSearch()
  const navigate = Route.useNavigate()
  const board = view === 'board'
  const tasks = useAgencyTasks(agency, {
    workspace: client,
    project,
    status: board ? 'all' : 'open',
    doneDays: board ? BOARD_DONE_DAYS : undefined,
    assignee,
    stage,
    overdue,
    blocked,
  })
  const clients = useWorkspaces(agency)
  const projects = useAgencyProjects(agency, 'active')
  const members = useMembers(agency)
  const move = useMoveTask(agency)
  const canWrite = useCanWrite(agency)

  type Search = ReturnType<typeof Route.useSearch>
  const setSearch = (next: Partial<Search>) => navigate({ search: (s) => ({ ...s, ...next }), replace: true })
  const moveTo = (task: WorkspaceTask, to: TaskStatus) =>
    move.mutate({ task, status: to }, { onError: (e) => toast.error(errorMessage(e) ?? 'The task was not saved.') })
  const filtered = client !== undefined || project !== undefined || assignee !== undefined || stage !== undefined || overdue === true || blocked === true
  const open = tasks.data?.filter((t) => !t.done).length ?? 0

  return (
    <PageContainer>
      <PageHeader
        title="Tasks"
        description={
          tasks.data
            ? board
              ? `${plural(open, 'open task')}, and what was done in the last ${BOARD_DONE_DAYS} days.`
              : plural(open, 'open task')
            : 'The work in the active projects of every client you can open.'
        }
      />

      <TaskFilterBar
        value={{ workspace: client, project, assignee, stage, overdue, blocked }}
        onChange={(next) => {
          const { workspace, ...rest } = next
          setSearch('workspace' in next ? { ...rest, client: workspace } : rest)
        }}
        people={members.data ?? []}
        clients={clients.data ?? []}
        projects={projects.data ?? []}
      >
        <Segmented label="View" value={view} options={VIEWS} size="default" onChange={(v) => setSearch({ view: v === 'board' ? undefined : v })} />
      </TaskFilterBar>

      {tasks.isPending ? (
        <PageLoader />
      ) : tasks.error ? (
        <ErrorAlert error={tasks.error} />
      ) : tasks.data.length === 0 ? (
        filtered ? (
          <EmptyState icon={SearchX} title="No tasks match" description="Try another client, person or stage." />
        ) : (
          <EmptyState
            icon={ListTodo}
            title="No open tasks"
            description="Tasks live in each client’s projects: every deliverable’s checklist, and the project’s own work. On-hold and completed projects are left out."
          />
        )
      ) : board ? (
        <TaskBoard
          agency={agency}
          tasks={tasks.data}
          doneDays={BOARD_DONE_DAYS}
          showClient
          disabled={!canWrite}
          onMove={moveTo}
          className={tasks.isPlaceholderData ? 'opacity-60' : undefined}
        />
      ) : (
        <WorkspaceTaskTable
          agency={agency}
          tasks={tasks.data}
          showClient
          disabled={!canWrite}
          onToggle={(task, done) => moveTo(task, toggledStatus(task, done))}
          className={tasks.isPlaceholderData ? 'opacity-60' : undefined}
        />
      )}
    </PageContainer>
  )
}
