import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { GoalLinkUpdateBody, PublicGoal } from '@/lib/api-client/types'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

const whole = (label: string, required: boolean) =>
  z
    .string()
    .trim()
    .refine((v) => (required ? v !== '' : true), `Enter the ${label}.`)
    .refine((v) => v === '' || /^\d{1,13}$/.test(v.replace(/[,\s]/g, '')), `Enter the ${label} as a whole number, like 3120.`)

const schema = z.object({ current: whole('total', true), supporters: whole('number of supporters', false) })

const toNumber = (v: string) => Number(v.replace(/[,\s]/g, ''))

export interface GoalUpdateFormProps {
  goal: PublicGoal['goal']
  onSubmit: (body: GoalLinkUpdateBody) => void
  error?: unknown
  isPending?: boolean
  className?: string
}

/** The client's form behind an update link: the total so far and the supporter count (blank: none shown). */
export function GoalUpdateForm({ goal, onSubmit, error, isPending, className }: GoalUpdateFormProps) {
  const form = useAppForm({
    defaultValues: { current: String(goal.current), supporters: goal.supporters === null ? '' : String(goal.supporters) },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ current: toNumber(value.current), supporters: value.supporters.trim() === '' ? null : toNumber(value.supporters) }),
  })
  const currentError = isApiError(error) ? error.fieldError('current') : undefined
  const supportersError = isApiError(error) ? error.fieldError('supporters') : undefined
  const unit = goal.format === 'currency' && goal.currency ? ` (${goal.currency})` : ''

  return (
    <form
      noValidate
      aria-busy={isPending}
      className={cn('flex flex-col gap-5', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && !currentError && !supportersError && <ErrorAlert compact error={error} />}
      <form.AppField name="current">
        {(f) => <f.TextField label={`Total so far${unit}`} inputMode="numeric" autoComplete="off" className="tabular-nums" serverError={currentError} />}
      </form.AppField>
      <form.AppField name="supporters">
        {(f) => (
          <f.TextField
            label="Supporters (optional)"
            description="How many people have given. Leave it blank to show no count."
            inputMode="numeric"
            autoComplete="off"
            className="tabular-nums"
            serverError={supportersError}
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton variant="brand" isPending={isPending} pendingLabel="Saving…" className="w-full">
          Save
        </form.SubmitButton>
      </form.AppForm>
    </form>
  )
}
