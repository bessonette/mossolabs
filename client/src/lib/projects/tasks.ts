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
