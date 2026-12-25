import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { StoreGoalLinkBody } from '@/lib/api-client/types'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

const schema = z.object({
  name: z.string().trim().min(1, 'Say who the link is for.').max(80, 'Keep it under 80 characters.'),
  ends: z.string(),
})

export interface GoalLinkFormProps {
  onSubmit: (body: StoreGoalLinkBody) => void
  error?: unknown
  isPending?: boolean
  className?: string
}

/** Makes an update link: who it is for, and an optional last day (it works to the end of that day). */
export function GoalLinkForm({ onSubmit, error, isPending, className }: GoalLinkFormProps) {
  const form = useAppForm({
    defaultValues: { name: '', ends: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value, formApi }) => {
      onSubmit({ name: value.name.trim(), expires_at: value.ends ? new Date(`${value.ends}T23:59:59`).toISOString() : null })
      formApi.reset()
    },
  })
  const nameError = isApiError(error) ? error.fieldError('name') : undefined
  const endsError = isApiError(error) ? error.fieldError('expires_at') : undefined

  return (
    <form
      noValidate
      aria-busy={isPending}
      className={cn('flex flex-col gap-4', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && !nameError && !endsError && <ErrorAlert compact error={error} />}
      <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
        <form.AppField name="name">
          {(f) => <f.TextField label="Who it is for" placeholder="Food bank office" autoComplete="off" serverError={nameError} />}
        </form.AppField>
        <form.AppField name="ends">
          {(f) => <f.TextField label="Last day (optional)" type="date" serverError={endsError} />}
        </form.AppField>
      </div>
      <div>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Making…">
            Make link
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  )
}
