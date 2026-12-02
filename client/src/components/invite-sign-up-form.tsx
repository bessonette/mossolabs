import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { RegisterBody } from '@/lib/api-client/types'
import { nameSchema, revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

export type InviteSignUpValues = Omit<RegisterBody, 'invite_token'>

const baseSchema = z.object({
  agency_name: z.string(),
  name: z.string().trim().min(1, 'Enter your name.'),
  email: z.string().trim().email('Enter an email address.'),
  password: z.string().min(10, 'Use at least 10 characters.'),
  password_confirmation: z.string(),
})

const schemaFor = (askAgencyName: boolean) =>
  baseSchema.superRefine((v, ctx) => {
    if (v.password !== v.password_confirmation) {
      ctx.addIssue({ code: 'custom', path: ['password_confirmation'], message: 'The passwords do not match.' })
    }
    if (askAgencyName) {
      const r = nameSchema('Name your agency.').safeParse(v.agency_name)
      if (!r.success) ctx.addIssue({ code: 'custom', path: ['agency_name'], message: r.error.issues[0].message })
    }
  })

const FIELDS = ['agency_name', 'name', 'email', 'password', 'password_confirmation'] as const

export interface InviteSignUpFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** The route adds the invite token. */
  onSubmit: (values: InviteSignUpValues) => void
  /** The register mutation's error: field 422s land on their fields; the rest show above. */
  error?: unknown
  isPending?: boolean
  /** When the invite names an address, it is prefilled and read-only (the API requires it). */
  lockedEmail?: string | null
  /** A staff invite: the person founds a new agency, so ask for its name (`agency_name`). */
  askAgencyName?: boolean
}

/**
 * "Create your account" from an invite link: (agency name, for a staff invite,) name, email,
 * password (10+) and confirmation.
 */
export function InviteSignUpForm({ onSubmit, error, isPending, lockedEmail, askAgencyName = false, className, ...props }: InviteSignUpFormProps) {
  const form = useAppForm({
    defaultValues: { agency_name: '', name: '', email: lockedEmail ?? '', password: '', password_confirmation: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schemaFor(askAgencyName) },
    onSubmit: ({ value }) => {
      const { agency_name, ...rest } = value
      onSubmit({
        ...rest,
        name: value.name.trim(),
        email: value.email.trim(),
        ...(askAgencyName ? { agency_name: agency_name.trim() } : {}),
      })
    },
  })
  const server = (field: string) => (isApiError(error) ? error.fieldError(field) : undefined)
  const otherError = !!error && !FIELDS.some((f) => server(f))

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
      {otherError && <ErrorAlert compact error={isApiError(error) ? error.firstError : error} />}
      {askAgencyName && (
        <form.AppField name="agency_name">
          {(f) => (
            <f.TextField
              label="Agency name"
              autoComplete="organization"
              description="You can change it later."
              serverError={server('agency_name')}
            />
          )}
        </form.AppField>
      )}
      <form.AppField name="name">
        {(f) => <f.TextField label="Your name" autoComplete="name" serverError={server('name')} />}
      </form.AppField>
      <form.AppField name="email">
        {(f) => (
          <f.TextField
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            readOnly={!!lockedEmail}
            description={lockedEmail ? 'This invite is for this address.' : undefined}
            serverError={server('email')}
          />
        )}
      </form.AppField>
      <form.AppField name="password">
        {(f) => (
          <f.TextField
            label="Password"
            type="password"
            autoComplete="new-password"
            description="At least 10 characters."
            serverError={server('password')}
          />
        )}
      </form.AppField>
      <form.AppField name="password_confirmation">
        {(f) => <f.TextField label="Confirm password" type="password" autoComplete="new-password" />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton isPending={isPending} pendingLabel="Creating your account…" className="mt-1 w-full">
          Create account
        </form.SubmitButton>
      </form.AppForm>
    </form>
  )
}
