import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { UpdatePasswordBody } from '@/lib/api-client/types'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

const schema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password.'),
    password: z.string().min(10, 'Use at least 10 characters.'),
    password_confirmation: z.string(),
  })
  .refine((v) => v.password === v.password_confirmation, {
    path: ['password_confirmation'],
    message: 'The passwords do not match.',
  })

const EMPTY: UpdatePasswordBody = { current_password: '', password: '', password_confirmation: '' }
const FIELDS = ['current_password', 'password', 'password_confirmation'] as const

export interface PasswordFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** Return the mutation's promise: the fields clear once it resolves. */
  onSubmit: (body: UpdatePasswordBody) => Promise<unknown> | void
  error?: unknown
  isPending?: boolean
}

/** Current password + new password and confirmation (PUT /user/password). Clears after a success. */
export function PasswordForm({ onSubmit, error, isPending, className, ...props }: PasswordFormProps) {
  const form = useAppForm({
    defaultValues: EMPTY,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: async ({ value, formApi }) => {
      try {
        await onSubmit(value)
        formApi.reset()
      } catch {
        // The error comes back through `error`; keep what was typed.
      }
    },
  })
  const server = (field: string) => (isApiError(error) ? error.fieldError(field) : undefined)
  const otherError = !!error && !FIELDS.some((f) => server(f))

  return (
    <form
      noValidate
      aria-busy={isPending}
      aria-label="Change password"
      className={cn('flex flex-col gap-5', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
      {...props}
    >
      {otherError && <ErrorAlert compact error={error} />}
      <form.AppField name="current_password">
        {(f) => (
          <f.TextField label="Current password" type="password" autoComplete="current-password" serverError={server('current_password')} />
        )}
      </form.AppField>
      <form.AppField name="password">
        {(f) => (
          <f.TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            description="At least 10 characters."
            serverError={server('password')}
          />
        )}
      </form.AppField>
      <form.AppField name="password_confirmation">
        {(f) => <f.TextField label="Confirm new password" type="password" autoComplete="new-password" />}
      </form.AppField>
      <div>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Saving…">
            Change password
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  )
}
