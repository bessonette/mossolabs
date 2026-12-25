import { createFileRoute, Link } from '@tanstack/react-router'
import { Columns3, List, ListTodo, SearchX } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { TaskBoard } from '@/components/projects/task-board'
import { TaskFilterBar } from '@/components/projects/task-filter-bar'
import { WorkspaceTaskTable } from '@/components/projects/workspace-task-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Segmented } from '@/components/segmented'
import { useCanWrite } from '@/hooks/useAgencies'
import { usePeople } from '@/hooks/useProjects'
import { useMoveTask, useWorkspaceTasks, type TaskStatus, type WorkspaceTask } from '@/hooks/useTasks'
import { BOARD_DONE_DAYS, WORK_STAGES } from '@/lib/constants'
import { errorMessage } from '@/lib/errors'
import { plural } from '@/lib/format'
import { toggledStatus } from '@/lib/projects'

const VIEWS = [
  { value: 'board', label: 'Board', icon: Columns3 },
  { value: 'list', label: 'List', icon: List },
] as const
const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
] as const

export const Route = createFileRoute('/a/$agency/w/$workspace/tasks')({
  validateSearch: z.object({
    view: z.enum(['board', 'list']).optional().catch(undefined),
    /** The list's: open, done or all. The board shows what is open and what was done lately. */
    status: z.enum(['open', 'done', 'all']).optional().catch(undefined),
    /** `me`, `none` (unassigned), or a user's id. */
    assignee: z.string().regex(/^(me|none|\d+)$/).optional().catch(undefined),
    stage: z.enum(WORK_STAGES).optional().catch(undefined),
    overdue: z.boolean().optional().catch(undefined),
    blocked: z.boolean().optional().catch(undefined),
  }),
  component: WorkspaceTasksPage,
})

function WorkspaceTasksPage() {
  const { agency, workspace } = Route.useParams()
  const { view = 'board', status: listStatus = 'open', assignee, stage, overdue, blocked } = Route.useSearch()
  const navigate = Route.useNavigate()
  const board = view === 'board'
  const status = board ? 'all' : listStatus
  const late = overdue === true && status !== 'done'
  const waiting = blocked === true && status !== 'done'
  const tasks = useWorkspaceTasks(agency, workspace, { status, doneDays: board ? BOARD_DONE_DAYS : undefined, assignee, stage, overdue: late, blocked: waiting })
  const people = usePeople(agency, workspace)
  const move = useMoveTask(agency)
  const canWrite = useCanWrite(agency) // read-only agency: the banner above says why

  type Search = ReturnType<typeof Route.useSearch>
  const setSearch = (next: Partial<Search>) => navigate({ search: (s) => ({ ...s, ...next }), replace: true })
  const moveTo = (task: WorkspaceTask, to: TaskStatus) =>
    move.mutate({ task, status: to }, { onError: (e) => toast.error(errorMessage(e) ?? 'The task was not saved.') })
  const filtered = assignee !== undefined || stage !== undefined || late || waiting
  const noun = board ? 'task' : status === 'done' ? 'done task' : status === 'all' ? 'task' : 'open task'

  return (
    <>
      <SectionHeader
        title="Tasks"
        description={
          tasks.data
            ? board
              ? `${plural(tasks.data.filter((t) => !t.done).length, 'open task')}, and what was done in the last ${BOARD_DONE_DAYS} days.`
              : plural(tasks.data.length, noun)
            : 'The work in this client’s active projects.'
        }
      />

      <TaskFilterBar value={{ assignee, stage, overdue, blocked }} onChange={setSearch} people={people.data ?? []} openOnlyDisabled={status === 'done'}>
        <Segmented label="View" value={view} options={VIEWS} size="default" onChange={(v) => setSearch({ view: v === 'board' ? undefined : v })} />
        {!board && (
          <Segmented label="Show" value={listStatus} options={STATUSES} size="default" onChange={(v) => setSearch({ status: v === 'open' ? undefined : v })} />
        )}
      </TaskFilterBar>

      {tasks.isPending ? (
        <PageLoader />
      ) : tasks.error ? (
        <ErrorAlert error={tasks.error} />
      ) : tasks.data.length === 0 ? (
        filtered ? (
          <EmptyState icon={SearchX} title="No tasks match" description="Try another assignee or stage." />
        ) : (
          <EmptyState
            icon={ListTodo}
            title={board ? 'No open tasks' : status === 'done' ? 'Nothing done yet' : status === 'all' ? 'No tasks yet' : 'No open tasks'}
            description={
              <>
                Tasks live in this client’s{' '}
                <Link to="/a/$agency/w/$workspace/projects" params={{ agency, workspace }} className="underline underline-offset-4">
                  projects
                </Link>
                : each deliverable’s checklist, and the project’s own work. On-hold and completed projects are left out.
              </>
            }
          />
        )
      ) : board ? (
        <TaskBoard
          agency={agency}
          tasks={tasks.data}
          doneDays={BOARD_DONE_DAYS}
          disabled={!canWrite}
          onMove={moveTo}
          className={tasks.isPlaceholderData ? 'opacity-60' : undefined}
        />
      ) : (
        <WorkspaceTaskTable
          agency={agency}
          tasks={tasks.data}
          disabled={!canWrite}
          onToggle={(task, done) => moveTo(task, toggledStatus(task, done))}
          className={tasks.isPlaceholderData ? 'opacity-60' : undefined}
        />
      )}
    </>
  )
}
