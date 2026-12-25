import { useRef } from 'react'
import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { StoreDeliverableBody } from '@/hooks/useProjects'
import { isApiError } from '@/lib/api'
import { DELIVERABLE_KIND_LABELS, DELIVERABLE_KINDS, toOptions } from '@/lib/constants'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { DELIVERABLE_NAME_MAX, detectKind } from '@/lib/projects'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(DELIVERABLE_NAME_MAX, `Keep the name under ${DELIVERABLE_NAME_MAX} characters.`),
  kind: z.enum(DELIVERABLE_KINDS),
  due_on: z.string(),
  checklist: z.boolean(),
})

export interface AddDeliverableDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (body: StoreDeliverableBody) => void
  error?: unknown
  isPending?: boolean
}

/** One more deliverable: a name (the kind follows it until chosen), a date, and its kind's checklist or none. */
export function AddDeliverableDialog({ open, onOpenChange, ...props }: AddDeliverableDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a deliverable</DialogTitle>
          <DialogDescription>Something the client is owed. It starts planned, with its kind's checklist: each task waits on the stage before it.</DialogDescription>
        </DialogHeader>
        {open && <AddDeliverableForm onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function AddDeliverableForm({ onSubmit, onCancel, error, isPending }: Omit<AddDeliverableDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const kindChosen = useRef(false)
  const form = useAppForm({
    defaultValues: { name: '', kind: 'other' as (typeof DELIVERABLE_KINDS)[number], due_on: '', checklist: true },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) =>
      onSubmit({ name: value.name.trim(), kind: value.kind, due_on: value.due_on || null, checklist: value.checklist }),
  })
  const apiError = isApiError(error) ? error : undefined
  return (
    <form
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && !apiError?.fieldError('name') && <ErrorAlert compact error={error} />}
      <form.AppField
        name="name"
        listeners={{
          onChange: ({ value }) => {
            if (!kindChosen.current) form.setFieldValue('kind', detectKind(value))
          },
        }}
      >
        {(f) => <f.TextField label="Name" placeholder="Thank-you email" autoComplete="off" serverError={apiError?.fieldError('name')} />}
      </form.AppField>
      <div className="grid grid-cols-2 gap-4">
        <form.AppField name="kind" listeners={{ onChange: () => (kindChosen.current = true) }}>
          {(f) => <f.SelectField label="Kind" options={toOptions(DELIVERABLE_KINDS, DELIVERABLE_KIND_LABELS)} />}
        </form.AppField>
        <form.AppField name="due_on">
          {(f) => <f.TextField label="Due" type="date" serverError={apiError?.fieldError('due_on')} />}
        </form.AppField>
      </div>
      <form.Field name="checklist">
        {(f) => (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.state.value}
              onChange={(e) => f.handleChange(e.target.checked)}
              className="size-4 accent-foreground"
            />
            Start with the kind's checklist
          </label>
        )}
      </form.Field>
      <div className="flex flex-wrap gap-2">
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Adding…">
            Add deliverable
          </form.SubmitButton>
        </form.AppForm>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
