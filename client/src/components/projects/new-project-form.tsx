import { useState } from 'react'
import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { FieldDescription } from '@/components/ui/field'
import type { Person, StageDates as StageDatesValue, StoreProjectBody } from '@/hooks/useProjects'
import { isApiError } from '@/lib/api'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { DELIVERABLE_NAME_MAX, MAX_DELIVERABLES, parseDeliverables, toDrafts, type DeliverableDraft } from '@/lib/projects'
import { cn } from '@/lib/utils'
import { BRIEF_MAX } from './brief-section'
import { DeliverableQuickEntry } from './deliverable-quick-entry'
import { StageDates } from './stage-dates'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(DELIVERABLE_NAME_MAX, `Keep the name under ${DELIVERABLE_NAME_MAX} characters.`),
  code: z.string().trim().max(40, 'Keep the job number under 40 characters.'),
  due_on: z.string(),
  owner_id: z.string(),
  brief: z.string().max(BRIEF_MAX, 'Keep the brief under 100,000 characters.'),
})

const NO_DATES: StageDatesValue = { copy: null, design: null, build: null, review: null }

export interface NewProjectFormProps {
  /** Who can own it (the workspace's people). */
  people: readonly Person[]
  onSubmit: (body: StoreProjectBody) => void
  onCancel?: () => void
  error?: unknown
  isPending?: boolean
  /** Rows to start with (stories). */
  initialRows?: DeliverableDraft[]
  className?: string
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t pt-6 first:border-t-0 first:pt-0">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

/**
 * A new project in one go: its name, job number, dates and owner, the deliverables (typed fast,
 * checked as rows), and the brief as pasted. Each deliverable gets its kind's checklist on the server.
 */
export function NewProjectForm({ people, onSubmit, onCancel, error, isPending, initialRows = [], className }: NewProjectFormProps) {
  const [stageDates, setStageDates] = useState<StageDatesValue>(NO_DATES)
  const [quickText, setQuickText] = useState('')
  const [rows, setRows] = useState<DeliverableDraft[]>(initialRows)
  const [rowsError, setRowsError] = useState<string>()

  const form = useAppForm({
    defaultValues: { name: '', code: '', due_on: '', owner_id: '', brief: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => {
      // Lines still in the box count too: nobody should lose them by not pressing "Add".
      const all = [...rows, ...toDrafts(parseDeliverables(quickText))].slice(0, MAX_DELIVERABLES)
      if (all.some((r) => !r.name.trim())) {
        setRows(all)
        setQuickText('')
        setRowsError('Give every deliverable a name, or remove the row.')
        return
      }
      setRowsError(undefined)
      onSubmit({
        name: value.name.trim(),
        code: value.code.trim() || null,
        due_on: value.due_on || null,
        owner_id: value.owner_id ? Number(value.owner_id) : null,
        brief: value.brief.trim() ? value.brief : null,
        stage_dates: stageDates,
        deliverables: all.map((r) => ({ name: r.name.trim(), kind: r.kind, due_on: r.due_on || null })),
      })
    },
  })
  const apiError = isApiError(error) ? error : undefined
  const deliverablesError = apiError && Object.entries(apiError.errors).find(([k]) => k.startsWith('deliverables'))?.[1][0]

  return (
    <form
      noValidate
      aria-busy={isPending}
      className={cn('flex flex-col gap-8', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && <ErrorAlert error={error} />}

      <Section title="Project">
        <form.AppField name="name">
          {(f) => <f.TextField label="Name" autoComplete="off" placeholder="Winter appeal" serverError={apiError?.fieldError('name')} />}
        </form.AppField>
        <div className="grid gap-4 sm:grid-cols-3">
          <form.AppField name="code">
            {(f) => <f.TextField label="Job number" autoComplete="off" placeholder="AUR-0142" serverError={apiError?.fieldError('code')} />}
          </form.AppField>
          <form.AppField name="due_on">
            {(f) => <f.TextField label="Due" type="date" serverError={apiError?.fieldError('due_on')} />}
          </form.AppField>
          <form.AppField name="owner_id">
            {(f) => (
              <f.SelectField
                label="Owner"
                placeholder="No owner"
                options={people.map((p) => ({ value: String(p.id), label: p.name }))}
                serverError={apiError?.fieldError('owner_id')}
              />
            )}
          </form.AppField>
        </div>
      </Section>

      <Section title="Stage dates" description="Each deliverable's checklist tasks take the date of their stage, and wait on the stage before.">
        <StageDates value={stageDates} onChange={setStageDates} />
      </Section>

      <Section title="Deliverables" description="What the client is owed. Each one is signed off on its own, apart from its tasks.">
        <DeliverableQuickEntry text={quickText} onTextChange={setQuickText} rows={rows} onRowsChange={setRows} error={rowsError ?? deliverablesError} />
      </Section>

      <Section title="Brief">
        <form.AppField name="brief">
          {(f) => (
            <f.TextareaField
              label="The brief, as the client sent it"
              rows={10}
              className="max-h-[50vh] min-h-48 font-mono text-sm md:text-sm"
              placeholder="Paste it here. It is kept as plain text."
              serverError={apiError?.fieldError('brief')}
            />
          )}
        </form.AppField>
        <FieldDescription>Optional. You can paste or change it later on the project's page.</FieldDescription>
      </Section>

      <div className="flex flex-wrap gap-2 border-t pt-6">
        <form.AppForm>
          <form.SubmitButton variant="brand" isPending={isPending} pendingLabel="Creating…">
            Create project
          </form.SubmitButton>
        </form.AppForm>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
