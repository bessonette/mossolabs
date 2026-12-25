import type { TaskStatus } from '@/lib/api-client/types'
import { TASK_STATUSES } from '@/lib/constants'

/** What a task's column says about it: the fields Task::setStatus keeps in step. */
interface TaskState {
  status: TaskStatus
  done: boolean
  done_at: string | null
  done_by: { id: number; name: string } | null
}

/**
 * A task as the server will leave it once moved to `status`, for an optimistic update: into Done it
 * is stamped now (a task already done keeps its stamp), out of Done the stamp goes.
 */
export function movedTask<T extends TaskState>(task: T, status: TaskStatus, by: TaskState['done_by'] = null, now = new Date()): T {
  if (status === task.status && (status === 'done') === task.done) return task
  const done = status === 'done'
  return {
    ...task,
    status,
    done,
    done_at: done ? (task.done_at ?? now.toISOString()) : null,
    done_by: done ? (task.done_at ? task.done_by : by) : null,
  }
}

/**
 * Ticking (true) or reopening (false) a task's box: the older `done` field, as the server reads it.
 * Ticked, it is Done; reopened, it goes back to To do, and a task that was not done stays put.
 */
export const toggledStatus = (task: Pick<TaskState, 'status'>, done: boolean): TaskStatus =>
  done ? 'done' : task.status === 'done' ? 'todo' : task.status

/**
 * The board's columns, in order. Open columns keep the server's order (soonest due first); Done is
 * the latest first.
 */
export function boardColumns<T extends Pick<TaskState, 'status' | 'done_at'>>(tasks: readonly T[]): { status: TaskStatus; tasks: T[] }[] {
  const columns = TASK_STATUSES.map((status) => ({ status, tasks: [] as T[] }))
  for (const t of tasks) columns[TASK_STATUSES.indexOf(t.status)].tasks.push(t)
  columns[2].tasks.sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  return columns
}

/** A task of the project another can wait on: what it is for (`group`), and what it waits on itself. */
export interface WaitOption {
  id: number
  title: string
  /** The deliverable's name, or "The project". */
  group: string
  done: boolean
  waits_on: readonly number[]
}

type ProjectTasks = {
  deliverables: readonly { name: string; tasks: readonly { id: number; title: string; done: boolean; waits_on: readonly number[] }[] }[]
  tasks: readonly { id: number; title: string; done: boolean; waits_on: readonly number[] }[]
}

/** Every task of the project, by deliverable and then the project's own, for the "Waits on" menu. */
export function waitOptions(project: ProjectTasks): WaitOption[] {
  const option = (group: string) => (t: ProjectTasks['tasks'][number]): WaitOption => ({ id: t.id, title: t.title, group, done: t.done, waits_on: t.waits_on })
  return [...project.deliverables.flatMap((d) => d.tasks.map(option(d.name))), ...project.tasks.map(option('The project'))]
}

/** The tasks that wait on `id`, however far down: `id` waiting on one of them would be a loop. */
export function waitersOf(options: readonly Pick<WaitOption, 'id' | 'waits_on'>[], id: number): Set<number> {
  const found = new Set<number>()
  const stack = [id]
  while (stack.length) {
    const current = stack.pop()!
    for (const o of options) {
      if (o.waits_on.includes(current) && !found.has(o.id)) {
        found.add(o.id)
        stack.push(o.id)
      }
    }
  }
  return found
}
