import { useEffect, useId, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Hourglass, MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { TaskStatus, WorkspaceTask } from '@/hooks/useTasks'
import { TASK_STATUS_LABELS, TASK_STATUSES, WORK_STAGE_LABELS } from '@/lib/constants'
import { fmtDate, plural } from '@/lib/format'
import { boardColumns, fmtDay, isPast } from '@/lib/projects'
import { cn } from '@/lib/utils'

export interface TaskBoardProps {
  agency: string
  tasks: readonly WorkspaceTask[]
  /** Move a task to another column. */
  onMove: (task: WorkspaceTask, status: TaskStatus) => void
  /** How far back the Done column reaches, for its caption. */
  doneDays: number
  /** Name each card's client (the agency's board, across clients). */
  showClient?: boolean
  disabled?: boolean
  className?: string
}

/**
 * Tasks in columns, To do, In progress, Done: drag a card to another column, or move it from its
 * menu (the way for a keyboard). A click on a card opens its project at that task, where it is
 * assigned and dated.
 */
export function TaskBoard({ agency, tasks, onMove, doneDays, showClient, disabled, className }: TaskBoardProps) {
  const root = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<WorkspaceTask | null>(null)
  const [over, setOver] = useState<TaskStatus | null>(null)
  // After a move from its menu the card is drawn in another column: give its menu button focus back.
  const [refocus, setRefocus] = useState<number | null>(null)
  useEffect(() => {
    if (refocus === null) return
    const button = root.current?.querySelector<HTMLButtonElement>(`[data-task-menu="${refocus}"]`)
    const moved = tasks.find((t) => t.id === refocus)
    if (!button || moved?.status !== button.closest('[data-column]')?.getAttribute('data-column')) return
    // After the menu's own clean-up, which runs a tick after it unmounts with the old card.
    const timer = setTimeout(() => {
      button.focus()
      setRefocus(null)
    })
    return () => clearTimeout(timer)
  }, [refocus, tasks])

  const drop = (status: TaskStatus) => {
    if (dragging && dragging.status !== status) onMove(dragging, status)
    setDragging(null)
    setOver(null)
  }

  return (
    <div ref={root} className={cn('grid gap-4 md:grid-cols-3', className)}>
      {boardColumns(tasks).map((column) => (
        <section
          key={column.status}
          data-column={column.status}
          aria-labelledby={`board-${column.status}`}
          onDragOver={(e) => {
            if (!dragging) return
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            setOver(column.status)
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === column.status ? null : o))
          }}
          onDrop={(e) => {
            e.preventDefault()
            drop(column.status)
          }}
          className={cn('flex min-h-40 flex-col border bg-muted/40 transition-colors', over === column.status && dragging?.status !== column.status && 'border-foreground bg-accent')}
        >
          <header className="flex items-baseline gap-2 border-b px-3 py-2">
            <h2 id={`board-${column.status}`} className="font-mono text-[11px] tracking-wider uppercase">
              {TASK_STATUS_LABELS[column.status]}
            </h2>
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              <span aria-hidden>{column.tasks.length}</span>
              <span className="sr-only">{plural(column.tasks.length, 'task')}</span>
            </span>
            {column.status === 'done' && <span className="ml-auto text-xs text-muted-foreground">{`Last ${doneDays} days`}</span>}
          </header>
          <ul className="flex flex-1 flex-col gap-2 p-2">
            {column.tasks.map((task) => (
              <TaskCard
                key={task.id}
                agency={agency}
                task={task}
                showClient={showClient}
                disabled={disabled}
                dragging={dragging?.id === task.id}
                onDragStart={() => setDragging(task)}
                onDragEnd={() => {
                  setDragging(null)
                  setOver(null)
                }}
                onMove={(status) => {
                  setRefocus(task.id)
                  onMove(task, status)
                }}
              />
            ))}
            {column.tasks.length === 0 && (
              <li className="px-1 py-6 text-center text-xs text-muted-foreground">
                {column.status === 'done' ? `Nothing done in the last ${doneDays} days.` : 'Nothing here.'}
              </li>
            )}
          </ul>
        </section>
      ))}
    </div>
  )
}

interface TaskCardProps {
  agency: string
  task: WorkspaceTask
  showClient?: boolean
  disabled?: boolean
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onMove: (status: TaskStatus) => void
}

function TaskCard({ agency, task, showClient, disabled, dragging, onDragStart, onDragEnd, onMove }: TaskCardProps) {
  const late = !task.done && isPast(task.due_on)
  const titleId = useId()
  return (
    <li
      aria-labelledby={titleId}
      draggable={!disabled}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', task.title)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      className={cn('relative border bg-background p-3 text-sm transition-colors hover:bg-accent', dragging && 'opacity-50')}
    >
      <div className="flex items-start gap-2">
        <p id={titleId} className={cn('min-w-0 flex-1 font-medium', task.done && 'text-muted-foreground line-through')}>
          {/* Opens the project at this task; its ::after covers the card, so a click anywhere opens it and a drag still moves it. */}
          <Link
            to="/a/$agency/w/$workspace/projects/$project"
            params={{ agency, workspace: task.workspace.slug, project: String(task.project.id) }}
            hash={`task-${task.id}`}
            draggable={false}
            className="underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {task.title}
          </Link>
        </p>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" className="relative z-10 -mt-1 -mr-1.5" aria-label={`Move ${task.title}`} data-task-menu={task.id} disabled={disabled}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onCloseAutoFocus={(e) => e.preventDefault()}>
            <DropdownMenuLabel className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">Move to</DropdownMenuLabel>
            {TASK_STATUSES.filter((s) => s !== task.status).map((s) => (
              <DropdownMenuItem key={s} onSelect={() => onMove(s)}>
                {TASK_STATUS_LABELS[s]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        {showClient && <span className="text-foreground">{task.workspace.name} · </span>}
        {task.project.name}
        {task.project.code && <span className="ml-1 font-mono">{task.project.code}</span>}
        <div>{task.deliverable ? task.deliverable.name : 'The project'}</div>
      </div>
      {/* Above the card's link, so their tooltips still show on hover. */}
      {task.blocked_by.length > 0 && <WaitsOn tasks={task.blocked_by} className="relative z-10 mt-2 w-fit" />}
      <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
        {task.stage && <span className="font-mono text-[11px] tracking-wider uppercase">{WORK_STAGE_LABELS[task.stage]}</span>}
        <span className="min-w-0 truncate">{task.assignee?.name ?? 'Unassigned'}</span>
        {task.done_at ? (
          <span className="relative z-10 ml-auto tabular-nums" title={task.done_by ? `Done by ${task.done_by.name}` : undefined}>
            {`Done ${fmtDate(task.done_at)}`}
          </span>
        ) : (
          task.due_on && (
            <span className={cn('relative z-10 ml-auto tabular-nums', late && 'text-destructive')} title={late ? 'Past its due date' : undefined}>
              {fmtDay(task.due_on)}
            </span>
          )
        )}
      </div>
    </li>
  )
}

/** "Waits on Write the copy, +1": the open tasks a task waits on. A flag; nothing stops it moving. */
export function WaitsOn({ tasks, className }: { tasks: readonly { id: number; title: string }[]; className?: string }) {
  const [first, ...rest] = tasks
  return (
    <p className={cn('flex items-start gap-1.5 text-xs', className)} title={tasks.map((t) => t.title).join(', ')}>
      <Hourglass className="mt-px size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0">
        Waits on <span className="font-medium">{first.title}</span>
        {rest.length > 0 && <span className="text-muted-foreground">{`, +${rest.length}`}</span>}
      </span>
    </p>
  )
}
