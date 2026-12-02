import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

export interface NewPasswordValues {
  password: string
  password_confirmation: string
}

const schema = z
  .object({
    password: z.string().min(10, 'Use at least 10 characters.'),
    password_confirmation: z.string(),
  })
  .refine((v) => v.password === v.password_confirmation, {
    path: ['password_confirmation'],
    message: 'The passwords do not match.',
  })

export interface ResetPasswordFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** The route adds the link's `token` + `email`. */
  onSubmit: (values: NewPasswordValues) => void
  error?: unknown
  isPending?: boolean
}

/** New password + confirmation (10+ characters, the API's rule). */
export function ResetPasswordForm({ onSubmit, error, isPending, className, ...props }: ResetPasswordFormProps) {
  const form = useAppForm({
    defaultValues: { password: '', password_confirmation: '' } as NewPasswordValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit(value),
  })
  const passwordError = isApiError(error) ? error.fieldError('password') : undefined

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
      {!!error && !passwordError && <ErrorAlert compact error={error} />}
      <form.AppField name="password">
        {(f) => (
          <f.TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            description="At least 10 characters."
            serverError={passwordError}
          />
        )}
      </form.AppField>
      <form.AppField name="password_confirmation">
        {(f) => <f.TextField label="Confirm new password" type="password" autoComplete="new-password" />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton isPending={isPending} pendingLabel="Saving…" className="w-full">
          Set new password
        </form.SubmitButton>
      </form.AppForm>
    </form>
  )
}
