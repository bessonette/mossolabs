import { createFileRoute, Link } from '@tanstack/react-router'
import { ListTodo, SearchX } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { WorkspaceTaskTable } from '@/components/projects/workspace-task-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Segmented } from '@/components/segmented'
import { NativeSelect } from '@/components/ui/native-select'
import { useCanWrite } from '@/hooks/useAgencies'
import { usePeople } from '@/hooks/useProjects'
import { useToggleWorkspaceTask, useWorkspaceTasks, type TaskStatusFilter } from '@/hooks/useTasks'
import { toOptions, WORK_STAGE_LABELS, WORK_STAGES } from '@/lib/constants'
import { errorMessage } from '@/lib/errors'
import { plural } from '@/lib/format'

const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
] as const satisfies readonly { value: TaskStatusFilter; label: string }[]

export const Route = createFileRoute('/a/$agency/w/$workspace/tasks')({
  validateSearch: z.object({
    status: z.enum(['open', 'done', 'all']).optional().catch(undefined),
    /** `me`, `none` (unassigned), or a user's id. */
    assignee: z.string().regex(/^(me|none|\d+)$/).optional().catch(undefined),
    stage: z.enum(WORK_STAGES).optional().catch(undefined),
    overdue: z.boolean().optional().catch(undefined),
  }),
  component: WorkspaceTasksPage,
})

function WorkspaceTasksPage() {
  const { agency, workspace } = Route.useParams()
  const { status = 'open', assignee, stage, overdue } = Route.useSearch()
  const navigate = Route.useNavigate()
  const late = overdue === true && status !== 'done'
  const tasks = useWorkspaceTasks(agency, workspace, { status, assignee, stage, overdue: late })
  const people = usePeople(agency, workspace)
  const toggle = useToggleWorkspaceTask(agency, workspace)
  const canWrite = useCanWrite(agency) // read-only agency: the banner above says why

  type Search = ReturnType<typeof Route.useSearch>
  const setSearch = (next: Partial<Search>) => navigate({ search: (s) => ({ ...s, ...next }), replace: true })
  const filtered = assignee !== undefined || stage !== undefined || late
  const noun = status === 'done' ? 'done task' : status === 'all' ? 'task' : 'open task'

  return (
    <>
      <SectionHeader
        title="Tasks"
        description={tasks.data ? plural(tasks.data.length, noun) : 'The work in this client’s active projects, in one list.'}
      />

      <div role="search" aria-label="Filter tasks" className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented label="Show" value={status} options={STATUSES} size="default" onChange={(v) => setSearch({ status: v === 'open' ? undefined : v })} />
        <NativeSelect
          aria-label="Assignee"
          className="w-full sm:w-48"
          placeholder="Everyone"
          value={assignee ?? ''}
          onChange={(e) => setSearch({ assignee: e.target.value || undefined })}
          options={[
            { value: 'me', label: 'Me' },
            { value: 'none', label: 'Unassigned' },
            ...(people.data ?? []).map((p) => ({ value: String(p.id), label: p.name })),
          ]}
        />
        <NativeSelect
          aria-label="Stage"
          className="w-full sm:w-40"
          placeholder="All stages"
          value={stage ?? ''}
          onChange={(e) => setSearch({ stage: (e.target.value || undefined) as Search['stage'] })}
          options={toOptions(WORK_STAGES, WORK_STAGE_LABELS)}
        />
        <label className="flex items-center gap-2 px-1 text-sm">
          <input
            type="checkbox"
            checked={late}
            disabled={status === 'done'}
            onChange={(e) => setSearch({ overdue: e.target.checked || undefined })}
            className="size-4 accent-foreground disabled:cursor-not-allowed"
          />
          Overdue only
        </label>
      </div>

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
            title={status === 'done' ? 'Nothing done yet' : status === 'all' ? 'No tasks yet' : 'No open tasks'}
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
      ) : (
        <WorkspaceTaskTable
          agency={agency}
          workspace={workspace}
          tasks={tasks.data}
          disabled={!canWrite}
          onToggle={(task, done) => toggle.mutate({ task, done }, { onError: (e) => toast.error(errorMessage(e) ?? 'The task was not saved.') })}
          className={tasks.isPlaceholderData ? 'opacity-60' : undefined}
        />
      )}
    </>
  )
}
