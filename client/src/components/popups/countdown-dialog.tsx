import { z } from 'zod'
import { Radio } from 'lucide-react'
import { ErrorAlert } from '@/components/query-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { isApiError } from '@/lib/api'
import type { Countdown, CountdownAfter, CountdownMode, StoreCountdownBody, UpdateCountdownBody } from '@/lib/api-client/types'
import { toOptions } from '@/lib/constants'
import { nameSchema, revalidateLogic, useAppForm } from '@/lib/form'
import { plural } from '@/lib/format'
import {
  COUNTDOWN_AFTER_LABELS,
  COUNTDOWN_MODE_DESCRIPTIONS,
  COUNTDOWN_MODE_LABELS,
  DURATION_UNITS,
  localZone,
  splitDuration,
  timeZones,
  utcToZoned,
  zonedToUtc,
  type DurationUnit,
} from '@/lib/live-elements'

const MODES = ['deadline', 'evergreen'] as const satisfies readonly CountdownMode[]
const AFTERS = ['zero', 'text', 'hide', 'hide_popup'] as const satisfies readonly CountdownAfter[]
const UNITS = ['minutes', 'hours', 'days'] as const satisfies readonly DurationUnit[]
const UNIT_LABELS: Record<DurationUnit, string> = { minutes: 'Minutes', hours: 'Hours', days: 'Days' }
/** The server's range for an evergreen countdown: a minute to thirty days. */
const MIN_SECONDS = 60
const MAX_SECONDS = 30 * 86_400

const schema = z
  .object({
    name: nameSchema(),
    mode: z.enum(MODES),
    local: z.string(),
    timezone: z.string(),
    amount: z.string(),
    unit: z.enum(UNITS),
    after: z.enum(AFTERS),
    endedText: z.string().max(120, 'Keep it under 120 characters.'),
  })
  .superRefine((v, ctx) => {
    if (v.mode === 'deadline' && zonedToUtc(v.local, v.timezone) === null) {
      ctx.addIssue({ code: 'custom', path: ['local'], message: 'Enter the date and time it ends.' })
    }
    const seconds = Number(v.amount) * DURATION_UNITS[v.unit]
    if (v.mode === 'evergreen' && !(Number.isInteger(Number(v.amount)) && seconds >= MIN_SECONDS && seconds <= MAX_SECONDS)) {
      ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Enter a whole number: at least a minute, at most 30 days.' })
    }
    if (v.after === 'text' && !v.endedText.trim()) {
      ctx.addIssue({ code: 'custom', path: ['endedText'], message: 'Enter the message to show.' })
    }
  })

export interface CountdownDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The countdown to edit; none to make a new one. */
  countdown?: Countdown | null
  /** A new countdown: all of it. An edit: only what changed (the server keeps the rest as it is). */
  onSubmit: (body: StoreCountdownBody | UpdateCountdownBody) => void
  error?: unknown
  isPending?: boolean
}

/** Make or edit a countdown: to a deadline (in a time zone) or for each visitor, and what happens at zero. */
export function CountdownDialog({ open, onOpenChange, countdown, ...props }: CountdownDialogProps) {
  const live = countdown?.used_by.filter((u) => u.live).length ?? 0
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{countdown ? 'Edit countdown' : 'New countdown'}</DialogTitle>
          <DialogDescription>Add it to a pop-up with the Countdown element. Pop-ups show it as it is now: no need to publish again.</DialogDescription>
        </DialogHeader>
        {live > 0 && (
          <Alert>
            <Radio />
            <AlertDescription>
              Live on {plural(live, 'pop-up')}. A change reaches the client’s site within a minute, so only owners and admins change when it ends.
            </AlertDescription>
          </Alert>
        )}
        {open && <CountdownForm key={countdown?.id ?? 'new'} countdown={countdown} onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function CountdownForm({ countdown, onSubmit, onCancel, error, isPending }: Omit<CountdownDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const zone = countdown?.timezone ?? localZone()
  const [amount, unit] = splitDuration(countdown?.duration ?? 900)
  const defaultValues = {
    name: countdown?.name ?? '',
      mode: (countdown?.mode ?? 'deadline') as CountdownMode,
      local: countdown?.ends_at ? utcToZoned(countdown.ends_at, zone) : '',
      timezone: zone,
      amount: String(amount),
      unit: unit as DurationUnit,
      after: (countdown?.after ?? 'zero') as CountdownAfter,
    endedText: countdown?.ended_text ?? '',
  }
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value: v }) => {
      const body: StoreCountdownBody = {
        name: v.name.trim(),
        mode: v.mode,
        after: v.after,
        ended_text: v.after === 'text' ? v.endedText.trim() : null,
        ...(v.mode === 'deadline'
          ? { ends_at: zonedToUtc(v.local, v.timezone), timezone: v.timezone }
          : { duration: Number(v.amount) * DURATION_UNITS[v.unit] }),
      }
      if (!countdown) return onSubmit(body)
      // An edit sends only what changed. The inputs round a deadline to the minute and a length
      // to whole units, so resending an untouched one would move it (and, on a live pop-up, need
      // a manager for a rename).
      const d = defaultValues
      const same = v.mode === d.mode
      const changed: UpdateCountdownBody = {}
      if (body.name !== countdown.name) changed.name = body.name
      if (!same) changed.mode = body.mode
      if (body.mode === 'deadline' && (!same || v.local !== d.local || v.timezone !== d.timezone)) {
        changed.ends_at = body.ends_at
        changed.timezone = body.timezone
      }
      if (body.mode === 'evergreen' && (!same || v.amount !== d.amount || v.unit !== d.unit)) changed.duration = body.duration
      if (body.after !== countdown.after) changed.after = body.after
      if ((body.ended_text ?? null) !== (countdown.ended_text ?? null)) changed.ended_text = body.ended_text
      onSubmit(changed)
    },
  })
  const apiError = isApiError(error) ? error : undefined
  const fieldErrors = ['name', 'mode', 'ends_at', 'timezone', 'duration', 'after', 'ended_text'].some((f) => apiError?.fieldError(f))
  const zones = timeZones()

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
      <form.AppField name="name">{(f) => <f.TextField label="Name" autoComplete="off" placeholder="Winter sale ends" serverError={apiError?.fieldError('name')} />}</form.AppField>
      <form.Subscribe selector={(s) => [s.values.mode, s.values.after] as const}>
        {([mode, after]) => (
          <>
            <form.AppField name="mode">
              {(f) => <f.SelectField label="Counts down" options={toOptions(MODES, COUNTDOWN_MODE_LABELS)} description={COUNTDOWN_MODE_DESCRIPTIONS[mode]} serverError={apiError?.fieldError('mode')} />}
            </form.AppField>
            {mode === 'deadline' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <form.AppField name="local">{(f) => <f.TextField label="Ends" type="datetime-local" serverError={apiError?.fieldError('ends_at')} />}</form.AppField>
                <form.AppField name="timezone">
                  {(f) => <f.SelectField label="Time zone" options={zones.map((z) => ({ value: z, label: z.replaceAll('_', ' ') }))} serverError={apiError?.fieldError('timezone')} />}
                </form.AppField>
              </div>
            ) : (
              <div className="grid grid-cols-[1fr_auto] gap-4">
                <form.AppField name="amount">
                  {(f) => <f.TextField label="Runs for" type="number" inputMode="numeric" min={1} description="From the visitor’s first view of it, kept in their browser." serverError={apiError?.fieldError('duration')} />}
                </form.AppField>
                <form.AppField name="unit">{(f) => <f.SelectField label="Unit" options={toOptions(UNITS, UNIT_LABELS)} className="w-32" />}</form.AppField>
              </div>
            )}
            <form.AppField name="after">
              {(f) => <f.SelectField label="At zero" options={toOptions(AFTERS, COUNTDOWN_AFTER_LABELS)} serverError={apiError?.fieldError('after')} />}
            </form.AppField>
            {after === 'text' && (
              <form.AppField name="endedText">
                {(f) => <f.TextField label="Message" placeholder="The sale has ended." serverError={apiError?.fieldError('ended_text')} />}
              </form.AppField>
            )}
          </>
        )}
      </form.Subscribe>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Saving…">
            {countdown ? 'Save countdown' : 'Create countdown'}
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
