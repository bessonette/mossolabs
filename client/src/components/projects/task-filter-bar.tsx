import type { ReactNode } from 'react'
import { NativeSelect } from '@/components/ui/native-select'
import { toOptions, WORK_STAGE_LABELS, WORK_STAGES, type WorkStage } from '@/lib/constants'

/** The filters a task list or board shares; each unset is "all". */
export interface TaskFilterValue {
  /** A client's slug (the agency's board only). */
  workspace?: string
  project?: number
  /** `me`, `none` (unassigned), or a user's id. */
  assignee?: string
  stage?: WorkStage
  overdue?: boolean
  /** Waiting on a task that is still open. */
  blocked?: boolean
}

export interface TaskFilterBarProps {
  value: TaskFilterValue
  onChange: (next: Partial<TaskFilterValue>) => void
  /** Who tasks can be given to: the assignee choices after Me and Unassigned. */
  people: readonly { id: number; name: string }[]
  /** Offer a client filter (the agency's board). */
  clients?: readonly { slug: string; name: string }[]
  /** Offer a project filter: the active projects, of the chosen client when there is one. */
  projects?: readonly { id: number; name: string; workspace: { slug: string } }[]
  /** Overdue and blocked mean nothing for done tasks. */
  openOnlyDisabled?: boolean
  /** Controls before the filters: the view, the status. */
  children?: ReactNode
}

/** One row of filters above a task list or board, every value kept in the URL by the page. */
export function TaskFilterBar({ value, onChange, people, clients, projects, openOnlyDisabled, children }: TaskFilterBarProps) {
  const shownProjects = projects?.filter((p) => !value.workspace || p.workspace.slug === value.workspace)
  return (
    <div role="search" aria-label="Filter tasks" className="mb-4 flex flex-wrap items-center gap-2">
      {children}
      {clients && (
        <NativeSelect
          aria-label="Client"
          className="w-full sm:w-44"
          placeholder="All clients"
          value={value.workspace ?? ''}
          // Another client's project would show nothing: let the project go with it.
          onChange={(e) => onChange({ workspace: e.target.value || undefined, project: undefined })}
          options={clients.map((c) => ({ value: c.slug, label: c.name }))}
        />
      )}
      {shownProjects && (
        <NativeSelect
          aria-label="Project"
          className="w-full sm:w-52"
          placeholder="All projects"
          value={value.project ? String(value.project) : ''}
          onChange={(e) => onChange({ project: e.target.value ? Number(e.target.value) : undefined })}
          options={shownProjects.map((p) => ({ value: String(p.id), label: p.name }))}
        />
      )}
      <NativeSelect
        aria-label="Assignee"
        className="w-full sm:w-44"
        placeholder="Everyone"
        value={value.assignee ?? ''}
        onChange={(e) => onChange({ assignee: e.target.value || undefined })}
        options={[{ value: 'me', label: 'Me' }, { value: 'none', label: 'Unassigned' }, ...people.map((p) => ({ value: String(p.id), label: p.name }))]}
      />
      <NativeSelect
        aria-label="Stage"
        className="w-full sm:w-36"
        placeholder="All stages"
        value={value.stage ?? ''}
        onChange={(e) => onChange({ stage: (e.target.value || undefined) as WorkStage | undefined })}
        options={toOptions(WORK_STAGES, WORK_STAGE_LABELS)}
      />
      <OpenOnly label="Overdue only" checked={value.overdue === true} disabled={openOnlyDisabled} onChange={(overdue) => onChange({ overdue })} />
      <OpenOnly label="Blocked only" checked={value.blocked === true} disabled={openOnlyDisabled} onChange={(blocked) => onChange({ blocked })} />
    </div>
  )
}

function OpenOnly({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: true | undefined) => void }) {
  return (
    <label className="flex items-center gap-2 px-1 text-sm">
      <input
        type="checkbox"
        checked={checked && !disabled}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked || undefined)}
        className="size-4 accent-foreground disabled:cursor-not-allowed"
      />
      {label}
    </label>
  )
}
