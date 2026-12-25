import { useId, useState } from 'react'
import { Link2, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import type { Person, Task, UpdateTaskBody } from '@/hooks/useProjects'
import { TASK_STATUS_LABELS, TASK_STATUSES, toOptions, WORK_STAGE_LABELS, type TaskStatus } from '@/lib/constants'
import { isPast, waitersOf, type WaitOption } from '@/lib/projects'
import { cn } from '@/lib/utils'
import { DayInput } from './day-input'
import { WaitsOn } from './task-board'

export interface TaskListProps {
  tasks: readonly Task[]
  people: readonly Person[]
  /** Tick (true) or reopen (false). */
  onToggle: (task: Task, done: boolean) => void
  /** Status, assignee, due date or what it waits on changed. */
  onUpdate: (task: Task, body: UpdateTaskBody) => void
  /** Every task of the project (waitOptions): what each task here can wait on. Without it, no menu. */
  waitable?: readonly WaitOption[]
  onDelete: (task: Task) => void
  /** A new task with this title. */
  onAdd: (title: string) => void
  /** What the tasks belong to, for the add field's label: "Add a task to Welcome email". */
  owner: string
  disabled?: boolean
  className?: string
}

/**
 * A checklist: tick, move (To do, In progress, Done), assign, date and delete each task, say what it
 * waits on, and add one by typing its title. Rows keep their height when ticked, so the list never jumps.
 */
export function TaskList({ tasks, people, onToggle, onUpdate, onDelete, onAdd, waitable, owner, disabled, className }: TaskListProps) {
  const [title, setTitle] = useState('')
  const addId = useId()
  const peopleOptions = people.map((p) => ({ value: String(p.id), label: p.name }))
  const statusOptions = toOptions(TASK_STATUSES, TASK_STATUS_LABELS)
  const add = () => {
    const t = title.trim()
    if (!t) return
    onAdd(t.slice(0, 200))
    setTitle('')
  }

  return (
    <div className={className}>
      {tasks.length > 0 && (
        <ul aria-label={`Tasks of ${owner}`} className="divide-y border-y">
          {tasks.map((task) => {
            const late = !task.done && isPast(task.due_on)
            // From the project as cached, so a tick elsewhere shows here at once.
            const open = task.done ? [] : (waitable ?? []).filter((o) => task.waits_on.includes(o.id) && !o.done)
            return (
              <li key={task.id} id={`task-${task.id}`} className="flex scroll-mt-24 flex-wrap items-center gap-x-3 gap-y-1.5 py-1.5 transition-colors duration-700">
                <div className="min-w-48 flex-1">
                  <TaskCheck task={task} disabled={disabled} onToggle={onToggle} />
                  {open.length > 0 && <WaitsOn tasks={open} className="mt-0.5 ml-6.5" />}
                  {task.due_before_blocker && open.length > 0 && (
                    <p className="mt-0.5 ml-6.5 text-xs text-destructive">Due before what it waits on.</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-14 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                    {task.stage ? WORK_STAGE_LABELS[task.stage] : ''}
                  </span>
                  <NativeSelect
                    size="sm"
                    className="w-32"
                    aria-label={`Status of ${task.title}`}
                    options={statusOptions}
                    value={task.status}
                    disabled={disabled}
                    onChange={(e) => onUpdate(task, { status: e.target.value as TaskStatus })}
                  />
                  <NativeSelect
                    size="sm"
                    className="w-40"
                    aria-label={`Assignee of ${task.title}`}
                    placeholder="Unassigned"
                    options={peopleOptions}
                    value={task.assignee ? String(task.assignee.id) : ''}
                    disabled={disabled}
                    onChange={(e) => onUpdate(task, { assignee_id: e.target.value ? Number(e.target.value) : null })}
                  />
                  <DayInput
                    size="sm"
                    aria-label={`Due date of ${task.title}`}
                    value={task.due_on}
                    disabled={disabled}
                    onCommit={(due_on) => onUpdate(task, { due_on })}
                    className={cn(late && 'border-destructive text-destructive')}
                    title={late ? 'Past its due date' : undefined}
                  />
                  {waitable && (
                    <WaitsOnMenu task={task} options={waitable} disabled={disabled} onChange={(waits_on) => onUpdate(task, { waits_on })} />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete task ${task.title}`}
                    disabled={disabled}
                    onClick={() => onDelete(task)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <label htmlFor={addId} className="sr-only">{`Add a task to ${owner}`}</label>
        <Input
          id={addId}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a task…"
          maxLength={200}
          disabled={disabled}
          className="h-8 md:text-sm"
        />
        <Button type="submit" variant="outline" size="sm" disabled={disabled || !title.trim()}>
          <Plus />
          Add task
        </Button>
      </form>
    </div>
  )
}

/**
 * "Waits on": tick the tasks of the project this one waits on. Grouped by what each is for; a task
 * that already waits on this one (however far down) is offered but disabled, since it would be a loop.
 * The menu stays open for several ticks.
 */
function WaitsOnMenu({ task, options, disabled, onChange }: { task: Task; options: readonly WaitOption[]; disabled?: boolean; onChange: (ids: number[]) => void }) {
  const waiters = waitersOf(options, task.id)
  const others = options.filter((o) => o.id !== task.id)
  const groups = [...new Set(others.map((o) => o.group))]
  const count = task.waits_on.length
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="w-12 justify-start gap-1 px-2 text-muted-foreground" aria-label={`What ${task.title} waits on`} disabled={disabled || others.length === 0}>
          <Link2 />
          {count > 0 && <span className="tabular-nums">{count}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-72 overflow-y-auto">
        <DropdownMenuLabel className="font-normal text-muted-foreground">{`${task.title} waits on`}</DropdownMenuLabel>
        {groups.map((group) => (
          <div key={group}>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">{group}</DropdownMenuLabel>
            {others
              .filter((o) => o.group === group)
              .map((o) => {
                const checked = task.waits_on.includes(o.id)
                return (
                  <DropdownMenuCheckboxItem
                    key={o.id}
                    checked={checked}
                    disabled={waiters.has(o.id) && !checked}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(on) => onChange(on ? [...task.waits_on, o.id] : task.waits_on.filter((id) => id !== o.id))}
                  >
                    <span className={cn('min-w-0 truncate', o.done && 'text-muted-foreground line-through')}>{o.title}</span>
                    {waiters.has(o.id) && <span className="ml-auto pl-2 text-xs text-muted-foreground">waits on this</span>}
                  </DropdownMenuCheckboxItem>
                )
              })}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The tick box and title. It shows the click at once, whatever the cache does in between, and
 * goes back to the task's own value whenever a new copy of the task arrives (saved, or rolled back).
 */
export function TaskCheck<T extends Pick<Task, 'title' | 'done'>>({ task, disabled, onToggle }: { task: T; disabled?: boolean; onToggle: (task: T, done: boolean) => void }) {
  const [pending, setPending] = useState<boolean | null>(null)
  const [seen, setSeen] = useState(task)
  if (task !== seen) {
    setSeen(task)
    setPending(null)
  }
  const done = pending ?? task.done
  return (
    <label className="flex min-w-48 flex-1 cursor-pointer items-center gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={done}
        disabled={disabled}
        onChange={(e) => {
          setPending(e.target.checked)
          onToggle(task, e.target.checked)
        }}
        className="size-4 shrink-0 cursor-pointer accent-foreground disabled:cursor-not-allowed"
      />
      <span className={cn('min-w-0', done && 'text-muted-foreground line-through')}>{task.title}</span>
    </label>
  )
}
