import { Link } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-form'
import { z } from 'zod'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { LoginBody } from '@/lib/api-client/types'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

const schema = z.object({
  email: z.string().trim().email('Enter an email address.'),
  password: z.string().min(10, 'Passwords are at least 10 characters.'),
}) satisfies z.ZodType<LoginBody>

export interface LoginFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  onSubmit: (values: LoginBody) => void
  /** The login mutation's error (wrong credentials are a 422 on `email`; shown above the fields). */
  error?: unknown
  isPending?: boolean
  /** Prefill the email (e.g. `?email=` after a password reset). */
  defaultEmail?: string
  /** A success line above the fields, e.g. "Your password has been changed." */
  notice?: React.ReactNode
}

/** Email + password (TanStack Form + zod). Pure: the route owns the mutation. */
export function LoginForm({ onSubmit, error, isPending, defaultEmail = '', notice, className, ...props }: LoginFormProps) {
  const form = useAppForm({
    defaultValues: { email: defaultEmail, password: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ email: value.email.trim(), password: value.password }),
  })
  // Carried to /forgot-password so the user doesn't type it twice.
  const typedEmail = useStore(form.store, (s) => s.values.email.trim())
  const serverMessage = error ? (isApiError(error) ? error.firstError : error) : null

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
      {notice && !serverMessage && (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      {serverMessage && <ErrorAlert compact error={serverMessage} />}
      <form.AppField name="email">
        {(f) => <f.TextField label="Email" type="email" autoComplete="email" placeholder="you@example.com" />}
      </form.AppField>
      <form.AppField name="password">
        {(f) => (
          <f.TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            labelAside={
              <Link
                to="/forgot-password"
                search={{ email: typedEmail || undefined }}
                className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Forgot your password?
              </Link>
            }
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton isPending={isPending} pendingLabel="Logging in…" className="w-full">
          Log in
        </form.SubmitButton>
      </form.AppForm>
    </form>
  )
}
