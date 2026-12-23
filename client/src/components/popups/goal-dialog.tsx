import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { isApiError } from '@/lib/api'
import type { Goal, GoalFormat, StoreGoalBody } from '@/lib/api-client/types'
import { toOptions } from '@/lib/constants'
import { nameSchema, revalidateLogic, useAppForm } from '@/lib/form'
import { GOAL_FORMAT_LABELS } from '@/lib/live-elements'

const FORMATS = ['number', 'currency'] as const satisfies readonly GoalFormat[]
const MAX = 1_000_000_000_000

/** A whole number from the field (commas allowed: "12,400"). */
const whole = (v: string): number => Number(v.replace(/[,\s]/g, ''))

const amount = (min: number, message: string) => z.string().refine((v) => Number.isInteger(whole(v)) && whole(v) >= min && whole(v) <= MAX, message)

const schema = z
  .object({
    name: nameSchema(),
    current: amount(0, 'Enter a whole number, 0 or more.'),
    target: amount(1, 'Enter a whole number above 0.'),
    format: z.enum(FORMATS),
    currency: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.format === 'currency' && !/^[A-Za-z]{3}$/.test(v.currency.trim())) {
      ctx.addIssue({ code: 'custom', path: ['currency'], message: 'Enter a three-letter currency code, like USD.' })
    }
  })

export interface GoalDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The goal to edit; none to make a new one. */
  goal?: Goal | null
  onSubmit: (body: StoreGoalBody) => void
  error?: unknown
  isPending?: boolean
}

/** Make or edit a goal: where it is now, where it is going, and how to write the numbers. */
export function GoalDialog({ open, onOpenChange, goal, ...props }: GoalDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{goal ? 'Edit goal' : 'New goal'}</DialogTitle>
          <DialogDescription>Add it to a pop-up with the Goal element. Update the number here and live pop-ups show it within a minute.</DialogDescription>
        </DialogHeader>
        {open && <GoalForm key={goal?.id ?? 'new'} goal={goal} onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function GoalForm({ goal, onSubmit, onCancel, error, isPending }: Omit<GoalDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const form = useAppForm({
    defaultValues: {
      name: goal?.name ?? '',
      current: String(goal?.current ?? 0),
      target: goal ? String(goal.target) : '',
      format: (goal?.format ?? 'number') as GoalFormat,
      currency: goal?.currency ?? 'USD',
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value: v }) =>
      onSubmit({
        name: v.name.trim(),
        current: whole(v.current),
        target: whole(v.target),
        format: v.format,
        currency: v.format === 'currency' ? v.currency.trim().toUpperCase() : null,
      }),
  })
  const apiError = isApiError(error) ? error : undefined
  const fieldErrors = ['name', 'current', 'target', 'format', 'currency'].some((f) => apiError?.fieldError(f))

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
      {!!error && !fieldErrors && <ErrorAlert compact error={error} />}
      <form.AppField name="name">{(f) => <f.TextField label="Name" autoComplete="off" placeholder="Coffee for the food bank" serverError={apiError?.fieldError('name')} />}</form.AppField>
      <div className="grid grid-cols-2 gap-4">
        <form.AppField name="current">{(f) => <f.TextField label="Now" inputMode="numeric" autoComplete="off" serverError={apiError?.fieldError('current')} />}</form.AppField>
        <form.AppField name="target">{(f) => <f.TextField label="Target" inputMode="numeric" autoComplete="off" serverError={apiError?.fieldError('target')} />}</form.AppField>
      </div>
      <form.Subscribe selector={(s) => s.values.format}>
        {(format) => (
          <div className="grid grid-cols-[1fr_auto] gap-4">
            <form.AppField name="format">{(f) => <f.SelectField label="Numbers" options={toOptions(FORMATS, GOAL_FORMAT_LABELS)} serverError={apiError?.fieldError('format')} />}</form.AppField>
            {format === 'currency' && (
              <form.AppField name="currency">
                {(f) => <f.TextField label="Currency" maxLength={3} autoComplete="off" className="w-24 uppercase" serverError={apiError?.fieldError('currency')} />}
              </form.AppField>
            )}
          </div>
        )}
      </form.Subscribe>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Saving…">
            {goal ? 'Save goal' : 'Create goal'}
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
