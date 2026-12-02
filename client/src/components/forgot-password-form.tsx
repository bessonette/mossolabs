import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { ForgotPasswordBody } from '@/lib/api-client/types'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

const schema = z.object({ email: z.string().trim().email('Enter an email address.') }) satisfies z.ZodType<ForgotPasswordBody>

export interface ForgotPasswordFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  onSubmit: (values: ForgotPasswordBody) => void
  error?: unknown
  isPending?: boolean
  defaultEmail?: string
}

/** One email field. The API answers every well-formed address the same way. */
export function ForgotPasswordForm({ onSubmit, error, isPending, defaultEmail = '', className, ...props }: ForgotPasswordFormProps) {
  const form = useAppForm({
    defaultValues: { email: defaultEmail },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ email: value.email.trim() }),
  })
  const emailError = isApiError(error) ? error.fieldError('email') : undefined

  return (
    <form
      noValidate
      aria-busy={isPending}
      className={cn('flex flex-col gap-5', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
      {...props}
    >
      {!!error && !emailError && <ErrorAlert compact error={error} />}
      <form.AppField name="email">
        {(f) => <f.TextField label="Email" type="email" autoComplete="email" placeholder="you@example.com" serverError={emailError} />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton isPending={isPending} pendingLabel="Sending…" className="w-full">
          Send reset link
        </form.SubmitButton>
      </form.AppForm>
    </form>
  )
}
