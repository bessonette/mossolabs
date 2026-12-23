import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { CloneProjectBody, Project } from '@/hooks/useProjects'
import { isApiError } from '@/lib/api'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { plural } from '@/lib/format'
import { addDays, DELIVERABLE_NAME_MAX, fmtDay } from '@/lib/projects'

/** CloneProjectRequest: shift_days between -3660 and 3660. */
const MAX_SHIFT = 3660

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(DELIVERABLE_NAME_MAX, `Keep the name under ${DELIVERABLE_NAME_MAX} characters.`),
  code: z.string().trim().max(40, 'Keep the job number under 40 characters.'),
  shift_days: z
    .string()
    .trim()
    .regex(/^-?\d*$/, 'Enter a whole number of days.')
    .refine((v) => Math.abs(Number(v || 0)) <= MAX_SHIFT, `Move the dates by ${MAX_SHIFT} days at most.`),
})

export interface CloneProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: Pick<Project, 'name' | 'code' | 'due_on'>
  onSubmit: (body: CloneProjectBody) => void
  error?: unknown
  isPending?: boolean
}

/**
 * Clone a project for the next round: a new name and job number, every date moved by the same
 * number of days. Its deliverables and tasks come along, with nothing done.
 */
export function CloneProjectDialog({ open, onOpenChange, ...props }: CloneProjectDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Clone this project</DialogTitle>
          <DialogDescription>
            The same deliverables, tasks and people, with nothing done or signed off. The brief and the linked emails stay with this one.
          </DialogDescription>
        </DialogHeader>
        {open && <CloneForm onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function CloneForm({ project, onSubmit, onCancel, error, isPending }: Omit<CloneProjectDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const form = useAppForm({
    defaultValues: { name: `${project.name} (copy)`.slice(0, DELIVERABLE_NAME_MAX), code: '', shift_days: '0' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ name: value.name.trim(), code: value.code.trim() || null, shift_days: Number(value.shift_days || 0) }),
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
      <form.AppField name="name">
        {(f) => <f.TextField label="Name" autoComplete="off" serverError={apiError?.fieldError('name')} />}
      </form.AppField>
      <div className="grid grid-cols-2 gap-4">
        <form.AppField name="code">
          {(f) => <f.TextField label="Job number" autoComplete="off" placeholder={project.code ?? 'Optional'} serverError={apiError?.fieldError('code')} />}
        </form.AppField>
        <form.AppField name="shift_days">
          {(f) => <f.TextField label="Starts later by (days)" type="number" inputMode="numeric" step={1} serverError={apiError?.fieldError('shift_days')} />}
        </form.AppField>
      </div>
      <form.Subscribe selector={(s) => s.values.shift_days}>
        {(shift) => {
          const days = /^-?\d+$/.test(shift.trim()) ? Number(shift) : 0
          return (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {project.due_on
                ? `Due ${fmtDay(addDays(project.due_on, days))}${days ? ` (this one: ${fmtDay(project.due_on)})` : ''}.`
                : 'This project has no due date.'}{' '}
              {days ? `Every date moves ${plural(Math.abs(days), 'day')} ${days > 0 ? 'later' : 'earlier'}.` : 'The dates stay the same.'}
            </p>
          )
        }}
      </form.Subscribe>
      <div className="flex flex-wrap gap-2">
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Cloning…">
            Clone project
          </form.SubmitButton>
        </form.AppForm>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
