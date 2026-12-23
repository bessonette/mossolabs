import type { ProjectProgress, ProjectSummary } from '@/lib/api-client/types'
import { DELIVERABLE_FLAGS, type DeliverableFlag } from '@/lib/constants'

/** 0–100, rounded down so a project is only "100%" when it is. 0 when there is nothing to count. */
export const percent = (done: number, total: number): number => (total > 0 ? Math.floor((done / total) * 100) : 0)

/** The project's two numbers, kept apart: deliverables signed off, and tasks done. */
export function progressParts(progress: ProjectProgress) {
  return {
    deliverables: { done: progress.deliverables_done, total: progress.deliverables, percent: percent(progress.deliverables_done, progress.deliverables) },
    tasks: { done: progress.tasks_done, total: progress.tasks, percent: percent(progress.tasks_done, progress.tasks) },
  }
}

/** How many of a project's deliverables carry each flag, in the flags' order; flags no one has are left out. */
export function flagCounts(project: Pick<ProjectSummary, 'deliverables'>): [DeliverableFlag, number][] {
  return DELIVERABLE_FLAGS.map((f): [DeliverableFlag, number] => [f, project.deliverables.filter((d) => d.flags.includes(f)).length]).filter(
    ([, n]) => n > 0,
  )
}
