import { NativeSelect } from '@/components/ui/native-select'
import type { Person, Project, UpdateProjectBody } from '@/hooks/useProjects'
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, toOptions, type ProjectStatus } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { DayInput } from './day-input'

export interface ProjectFactsProps {
  project: Pick<Project, 'status' | 'due_on' | 'owner'>
  people: readonly Person[]
  onUpdate: (body: UpdateProjectBody) => void
  disabled?: boolean
  className?: string
}

const LABEL = 'font-mono text-[11px] tracking-wider text-muted-foreground uppercase'

/** A project's status, due date and owner, each saved as it changes. */
export function ProjectFacts({ project, people, onUpdate, disabled, className }: ProjectFactsProps) {
  return (
    <div className={cn('flex flex-wrap items-end gap-4', className)}>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Status</span>
        <NativeSelect
          size="sm"
          className="w-36"
          aria-label="Project status"
          options={toOptions(PROJECT_STATUSES, PROJECT_STATUS_LABELS)}
          value={project.status}
          disabled={disabled}
          onChange={(e) => onUpdate({ status: e.target.value as ProjectStatus })}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Due</span>
        <DayInput size="sm" aria-label="Project due date" value={project.due_on} disabled={disabled} onCommit={(due_on) => onUpdate({ due_on })} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Owner</span>
        <NativeSelect
          size="sm"
          className="w-44"
          aria-label="Project owner"
          placeholder="No owner"
          options={people.map((p) => ({ value: String(p.id), label: p.name }))}
          value={project.owner ? String(project.owner.id) : ''}
          disabled={disabled}
          onChange={(e) => onUpdate({ owner_id: e.target.value ? Number(e.target.value) : null })}
        />
      </label>
    </div>
  )
}
