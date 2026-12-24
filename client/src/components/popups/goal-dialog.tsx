import { z } from 'zod'
import { Plus, X } from 'lucide-react'
import { ErrorAlert } from '@/components/query-state'
import { Input } from '@/components/ui/input'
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

const amount = (min: number, message: string) => z.string().refine((v) => v.trim() !== '' && Number.isInteger(whole(v)) && whole(v) >= min && whole(v) <= MAX, message)

const MAX_MILESTONES = 10
const MAX_STRETCH = 5

const schema = z
  .object({
    name: nameSchema(),
    current: amount(0, 'Enter a whole number, 0 or more.'),
    target: amount(1, 'Enter a whole number above 0.'),
    format: z.enum(FORMATS),
    currency: z.string(),
    start: amount(0, 'Enter a whole number, 0 or more.'),
    supporters: z.string().refine((v) => v.trim() === '' || (Number.isInteger(whole(v)) && whole(v) >= 0 && whole(v) <= MAX), 'Leave it empty, or enter a whole number.'),
    milestones: z.array(z.object({ amount: amount(1, 'Enter a whole number above 0.'), label: z.string().max(60, 'Keep it under 60 characters.') })).max(MAX_MILESTONES),
    stretch: z.array(amount(1, 'Enter a whole number.')).max(MAX_STRETCH),
  })
  .superRefine((v, ctx) => {
    if (v.format === 'currency' && !/^[A-Za-z]{3}$/.test(v.currency.trim())) {
      ctx.addIssue({ code: 'custom', path: ['currency'], message: 'Enter a three-letter currency code, like USD.' })
    }
    if (whole(v.start) >= whole(v.target)) ctx.addIssue({ code: 'custom', path: ['start'], message: 'Start the bar below the target.' })
    v.stretch.forEach((t, i) => {
      if (whole(t) <= whole(v.target)) ctx.addIssue({ code: 'custom', path: ['stretch', i], message: 'Set it above the first target.' })
      else if (v.stretch.slice(0, i).some((u) => whole(u) === whole(t))) ctx.addIssue({ code: 'custom', path: ['stretch', i], message: 'This target is already there.' })
    })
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
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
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
      start: String(goal?.start ?? 0),
      supporters: goal?.supporters == null ? '' : String(goal.supporters),
      milestones: (goal?.milestones ?? []).map((m) => ({ amount: String(m.amount), label: m.label })),
      stretch: (goal?.stretch ?? []).map(String),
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
        start: whole(v.start),
        supporters: v.supporters.trim() === '' ? null : whole(v.supporters),
        milestones: v.milestones.map((m) => ({ amount: whole(m.amount), label: m.label.trim() })),
        stretch: v.stretch.map(whole),
      }),
  })
  const apiError = isApiError(error) ? error : undefined
  const fieldErrors = ['name', 'current', 'target', 'format', 'currency', 'start', 'supporters'].some((f) => apiError?.fieldError(f))
  const rowError = (errors: unknown[], server?: string) => {
    const message = server ?? (errors[0] as { message?: string } | undefined)?.message
    return message ? <p className="text-xs text-destructive">{message}</p> : null
  }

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
      <div className="grid grid-cols-2 gap-4">
        <form.AppField name="start">
          {(f) => <f.TextField label="Bar starts at" description="0, or where the appeal began." inputMode="numeric" autoComplete="off" serverError={apiError?.fieldError('start')} />}
        </form.AppField>
        <form.AppField name="supporters">
          {(f) => <f.TextField label="Supporters (optional)" description="Shown with {supporters}." inputMode="numeric" autoComplete="off" serverError={apiError?.fieldError('supporters')} />}
        </form.AppField>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Milestones</legend>
        <p className="-mt-1 text-xs text-muted-foreground">Marks along the bar, each with a short label. Turn them on in the pop-up’s Goal.</p>
        <form.Field name="milestones" mode="array">
          {(list) => (
            <>
              {list.state.value.map((_, i) => (
                <div key={i} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <form.Field name={`milestones[${i}].amount`}>
                      {(f) => (
                        <Input
                          aria-label={`Milestone ${i + 1} amount`}
                          inputMode="numeric"
                          placeholder="25,000"
                          className="w-32"
                          value={f.state.value}
                          onChange={(e) => f.handleChange(e.target.value)}
                          aria-invalid={f.state.meta.errors.length > 0}
                        />
                      )}
                    </form.Field>
                    <form.Field name={`milestones[${i}].label`}>
                      {(f) => (
                        <Input aria-label={`Milestone ${i + 1} label`} placeholder="Match unlocked" maxLength={60} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
                      )}
                    </form.Field>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove milestone ${i + 1}`} onClick={() => list.removeValue(i)}>
                      <X />
                    </Button>
                  </div>
                  <form.Subscribe selector={(s) => s.fieldMeta[`milestones[${i}].amount`]?.errors ?? []}>
                    {(errors) => rowError(errors, apiError?.fieldError(`milestones.${i}.amount`))}
                  </form.Subscribe>
                </div>
              ))}
              {list.state.value.length < MAX_MILESTONES && (
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => list.pushValue({ amount: '', label: '' })}>
                  <Plus />
                  Add a milestone
                </Button>
              )}
            </>
          )}
        </form.Field>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Stretch targets</legend>
        <p className="-mt-1 text-xs text-muted-foreground">Once the target is passed, the bar runs on to the next of these.</p>
        <form.Field name="stretch" mode="array">
          {(list) => (
            <>
              {list.state.value.map((_, i) => (
                <form.Field key={i} name={`stretch[${i}]`}>
                  {(f) => (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Input
                          aria-label={`Stretch target ${i + 1}`}
                          inputMode="numeric"
                          placeholder="75,000"
                          className="w-40"
                          value={f.state.value}
                          onChange={(e) => f.handleChange(e.target.value)}
                          aria-invalid={f.state.meta.errors.length > 0}
                        />
                        <Button type="button" variant="ghost" size="icon" aria-label={`Remove stretch target ${i + 1}`} onClick={() => list.removeValue(i)}>
                          <X />
                        </Button>
                      </div>
                      {rowError(f.state.meta.errors, apiError?.fieldError(`stretch.${i}`))}
                    </div>
                  )}
                </form.Field>
              ))}
              {list.state.value.length < MAX_STRETCH && (
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => list.pushValue('')}>
                  <Plus />
                  Add a stretch target
                </Button>
              )}
            </>
          )}
        </form.Field>
      </fieldset>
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
