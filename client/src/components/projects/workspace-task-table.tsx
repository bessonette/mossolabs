import { Link } from '@tanstack/react-router'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { WorkspaceTask } from '@/hooks/useTasks'
import { WORK_STAGE_LABELS } from '@/lib/constants'
import { EMPTY } from '@/lib/format'
import { fmtDay, isPast } from '@/lib/projects'
import { cn } from '@/lib/utils'
import { WaitsOn } from './task-board'
import { TaskCheck } from './task-list'

export interface WorkspaceTaskTableProps {
  agency: string
  tasks: readonly WorkspaceTask[]
  /** Name each task's client (the agency's list, across clients). */
  showClient?: boolean
  /** Tick (true) or reopen (false). */
  onToggle: (task: WorkspaceTask, done: boolean) => void
  disabled?: boolean
  className?: string
}

/**
 * Tasks across projects (a client's, or the agency's): tick each one here, and follow it to the
 * project (and the deliverable) it is for, where it is assigned, dated and deleted.
 */
export function WorkspaceTaskTable({ agency, tasks, showClient, onToggle, disabled, className }: WorkspaceTaskTableProps) {
  return (
    <div className={cn('border', className)}>
      <Table className="xl:table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Task</TableHead>
            <TableHead className="hidden md:table-cell xl:w-72">For</TableHead>
            <TableHead className="hidden sm:table-cell xl:w-24">Stage</TableHead>
            <TableHead className="hidden lg:table-cell xl:w-40">Assignee</TableHead>
            <TableHead className="pr-4 xl:w-32">Due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((t) => {
            const late = !t.done && isPast(t.due_on)
            return (
              <TableRow key={t.id}>
                <TableCell className="pl-4 whitespace-normal">
                  <TaskCheck task={t} disabled={disabled} onToggle={onToggle} />
                  {t.status === 'in_progress' && (
                    <span className="mt-0.5 ml-6.5 block font-mono text-[11px] tracking-wider text-muted-foreground uppercase">In progress</span>
                  )}
                  {t.blocked_by.length > 0 && <WaitsOn tasks={t.blocked_by} className="mt-1 ml-6.5" />}
                </TableCell>
                <TableCell className="hidden whitespace-normal md:table-cell">
                  <Link
                    to="/a/$agency/w/$workspace/projects/$project"
                    params={{ agency, workspace: t.workspace.slug, project: String(t.project.id) }}
                    className="underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                  >
                    {showClient ? `${t.workspace.name} · ${t.project.name}` : t.project.name}
                  </Link>
                  {t.project.code && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{t.project.code}</span>}
                  <div className="text-xs text-muted-foreground">{t.deliverable ? t.deliverable.name : 'The project'}</div>
                </TableCell>
                <TableCell className="hidden font-mono text-[11px] tracking-wider text-muted-foreground uppercase sm:table-cell">
                  {t.stage ? WORK_STAGE_LABELS[t.stage] : EMPTY}
                </TableCell>
                <TableCell className="hidden truncate text-muted-foreground lg:table-cell">{t.assignee?.name ?? 'Unassigned'}</TableCell>
                <TableCell className={cn('pr-4 tabular-nums', late ? 'text-destructive' : 'text-muted-foreground')} title={late ? 'Past its due date' : undefined}>
                  {fmtDay(t.due_on)}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
