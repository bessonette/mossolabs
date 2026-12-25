import { useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ExternalLink, Pencil, Send, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import type { Deliverable, Person, Task, UpdateDeliverableBody, UpdateTaskBody } from '@/hooks/useProjects'
import type { TemplateSummary } from '@/hooks/useTemplates'
import {
  DELIVERABLE_KIND_LABELS,
  DELIVERABLE_KINDS,
  DELIVERABLE_STATUS_LABELS,
  DELIVERABLE_STATUSES,
  toOptions,
  type DeliverableKind,
} from '@/lib/constants'
import { fmtDate } from '@/lib/format'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { DELIVERABLE_NAME_MAX, type WaitOption } from '@/lib/projects'
import { cn } from '@/lib/utils'
import { DayInput } from './day-input'
import { DeliverableFlags } from './deliverable-flags'
import { TaskList } from './task-list'

export interface DeliverableCardProps {
  /** Slugs, for the linked template's editor link. */
  agency: string
  workspace: string
  deliverable: Deliverable
  people: readonly Person[]
  /** The workspace's templates, to link an email to (undefined while they load). */
  templates?: readonly TemplateSummary[]
  /** Any change: status, date, owner, template, name, kind, description. */
  onUpdate: (body: UpdateDeliverableBody) => void
  onDelete: () => void
  onToggleTask: (task: Task, done: boolean) => void
  onUpdateTask: (task: Task, body: UpdateTaskBody) => void
  onDeleteTask: (task: Task) => void
  onAddTask: (title: string) => void
  /** Every task of the project, for each task's "Waits on" menu (waitOptions). */
  waitable?: readonly WaitOption[]
  disabled?: boolean
  className?: string
}

const LABEL = 'font-mono text-[11px] tracking-wider text-muted-foreground uppercase'

/**
 * One deliverable: what it is, its own status (moved by people, never by its tasks), when it is
 * due, who owns it, what the server flags, the template it is (emails), and its checklist.
 */
export function DeliverableCard({
  agency,
  workspace,
  deliverable: d,
  people,
  templates,
  onUpdate,
  onDelete,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onAddTask,
  waitable,
  disabled,
  className,
}: DeliverableCardProps) {
  const headingId = useId()
  const [editing, setEditing] = useState(false)
  const peopleOptions = people.map((p) => ({ value: String(p.id), label: p.name }))
  const templateOptions = [
    ...(templates ?? []).map((t) => ({ value: String(t.id), label: t.name })),
    ...(d.template && !templates?.some((t) => t.id === d.template?.id) ? [{ value: String(d.template.id), label: d.template.name }] : []),
  ]
  const readyForReview = d.flags.includes('ready_for_review')

  return (
    <section aria-labelledby={headingId} className={cn('border bg-card text-card-foreground', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4 pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={headingId} className="text-base font-semibold">
              {d.name}
            </h3>
            <StatusBadge kind="kind" value={d.kind} />
          </div>
          {d.approved_by && d.approved_at && (
            <p className="mt-1 text-xs text-muted-foreground">
              Signed off by {d.approved_by.name} on {fmtDate(d.approved_at)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {readyForReview && (
            <Button size="sm" variant="outline" disabled={disabled} onClick={() => onUpdate({ status: 'in_review' })}>
              <Send />
              Put in review
            </Button>
          )}
          {d.status === 'in_review' && (
            <Button size="sm" disabled={disabled} onClick={() => onUpdate({ status: 'approved' })}>
              <Check />
              Approve
            </Button>
          )}
          <NativeSelect
            size="sm"
            className="w-36"
            aria-label={`Status of ${d.name}`}
            options={toOptions(DELIVERABLE_STATUSES, DELIVERABLE_STATUS_LABELS)}
            value={d.status}
            disabled={disabled}
            onChange={(e) => onUpdate({ status: e.target.value as Deliverable['status'] })}
          />
          <Button size="icon-sm" variant="ghost" aria-label={`Edit ${d.name}`} disabled={disabled} onClick={() => setEditing((v) => !v)}>
            <Pencil />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label={`Delete ${d.name}`} disabled={disabled} onClick={onDelete}>
            <Trash2 />
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-4 px-4 pb-4">
        <DeliverableFlags flags={d.flags} />

        {editing ? (
          <EditDeliverableForm
            deliverable={d}
            onCancel={() => setEditing(false)}
            onSubmit={(body) => {
              onUpdate(body)
              setEditing(false)
            }}
          />
        ) : (
          d.description && <p className="text-sm whitespace-pre-wrap text-muted-foreground">{d.description}</p>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className={LABEL}>Due</span>
            <DayInput size="sm" className="w-full" value={d.due_on} disabled={disabled} onCommit={(due_on) => onUpdate({ due_on })} aria-label={`Due date of ${d.name}`} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL}>Owner</span>
            <NativeSelect
              size="sm"
              aria-label={`Owner of ${d.name}`}
              placeholder="No owner"
              options={peopleOptions}
              value={d.owner ? String(d.owner.id) : ''}
              disabled={disabled}
              onChange={(e) => onUpdate({ owner_id: e.target.value ? Number(e.target.value) : null })}
            />
          </label>
          {d.kind === 'email' && (
            <div className="flex flex-col gap-1">
              <span className={LABEL}>Linked email</span>
              <div className="flex items-center gap-2">
                <NativeSelect
                  size="sm"
                  className="min-w-0 flex-1"
                  aria-label={`Linked email of ${d.name}`}
                  placeholder="None linked"
                  options={templateOptions}
                  value={d.template ? String(d.template.id) : ''}
                  disabled={disabled || !templates}
                  onChange={(e) => onUpdate({ template_id: e.target.value ? Number(e.target.value) : null })}
                />
                {d.template && (
                  <Button asChild size="sm" variant="outline">
                    <Link to="/a/$agency/w/$workspace/t/$template" params={{ agency, workspace, template: String(d.template.id) }}>
                      <ExternalLink />
                      Open
                      <span className="sr-only"> {d.template.name}</span>
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        <TaskList
          tasks={d.tasks}
          people={people}
          owner={d.name}
          disabled={disabled}
          onToggle={onToggleTask}
          onUpdate={onUpdateTask}
          onDelete={onDeleteTask}
          onAdd={onAddTask}
          waitable={waitable}
        />
      </div>
    </section>
  )
}

const editSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(DELIVERABLE_NAME_MAX, `Keep the name under ${DELIVERABLE_NAME_MAX} characters.`),
  kind: z.enum(DELIVERABLE_KINDS),
  description: z.string().max(5000, 'Keep the description under 5,000 characters.'),
})

/** Name, kind and description of a deliverable, edited in place. */
function EditDeliverableForm({
  deliverable,
  onSubmit,
  onCancel,
}: {
  deliverable: Deliverable
  onSubmit: (body: UpdateDeliverableBody) => void
  onCancel: () => void
}) {
  const form = useAppForm({
    defaultValues: { name: deliverable.name, kind: deliverable.kind as DeliverableKind, description: deliverable.description ?? '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: editSchema },
    onSubmit: ({ value }) =>
      onSubmit({ name: value.name.trim(), kind: value.kind, description: value.description.trim() || null }),
  })
  return (
    <form
      noValidate
      aria-label={`Edit ${deliverable.name}`}
      className="flex flex-col gap-4 border p-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <form.AppField name="name">
          {(f) => <f.TextField label="Name" autoComplete="off" />}
        </form.AppField>
        <form.AppField name="kind">
          {(f) => <f.SelectField label="Kind" options={toOptions(DELIVERABLE_KINDS, DELIVERABLE_KIND_LABELS)} />}
        </form.AppField>
      </div>
      <form.AppField name="description">
        {(f) => <f.TextareaField label="Description" rows={3} />}
      </form.AppField>
      <div className="flex gap-2">
        <form.AppForm>
          <form.SubmitButton size="sm">Save deliverable</form.SubmitButton>
        </form.AppForm>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
