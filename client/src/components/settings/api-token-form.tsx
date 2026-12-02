import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { Agency, StoreApiTokenBody } from '@/lib/api-client/types'
import { DEFAULT_TOKEN_LIFETIME, TOKEN_LIFETIME_LABELS, TOKEN_LIFETIMES, toOptions, type TokenLifetime } from '@/lib/constants'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

/** StoreApiTokenRequest caps the name at 80 characters. */
const TOKEN_NAME_MAX = 80

interface Values {
  name: string
  agency: string
  expires_in_days: TokenLifetime
}

const schema = z.object({
  name: z.string().trim().min(1, 'Name the token.').max(TOKEN_NAME_MAX, `Keep the name under ${TOKEN_NAME_MAX} characters.`),
  agency: z.string().min(1, 'Choose an agency.'),
  expires_in_days: z.enum(TOKEN_LIFETIMES),
})

const FIELDS = ['name', 'agency', 'expires_in_days'] as const

export interface ApiTokenFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** The agencies the user belongs to (at least one): a token works in exactly one of them. */
  agencies: readonly Pick<Agency, 'name' | 'slug'>[]
  onSubmit: (body: StoreApiTokenBody) => void
  error?: unknown
  isPending?: boolean
}

/** New API token (POST /user/tokens): a name, the agency it works in, how long it lasts. */
export function ApiTokenForm({ agencies, onSubmit, error, isPending, className, ...props }: ApiTokenFormProps) {
  const form = useAppForm({
    defaultValues: {
      name: '',
      // One agency: nothing to choose.
      agency: agencies.length === 1 ? agencies[0].slug : '',
      expires_in_days: DEFAULT_TOKEN_LIFETIME,
    } as Values,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) =>
      onSubmit({
        name: value.name.trim(),
        agency: value.agency,
        expires_in_days: Number(value.expires_in_days) as StoreApiTokenBody['expires_in_days'],
      }),
  })
  const server = (field: string) => (isApiError(error) ? error.fieldError(field) : undefined)
  const otherError = !!error && !FIELDS.some((f) => server(f))

  return (
    <form
      noValidate
      aria-busy={isPending}
      aria-label="New API token"
      className={cn('flex flex-col gap-5', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
      {...props}
    >
      {otherError && <ErrorAlert compact error={error} />}
      <form.AppField name="name">
        {(f) => (
          <f.TextField
            label="Token name"
            autoComplete="off"
            placeholder="Claude Code on my laptop"
            description="Say where it is used, so you know which one to revoke."
            maxLength={TOKEN_NAME_MAX}
            serverError={server('name')}
          />
        )}
      </form.AppField>
      <div className="grid gap-5 sm:grid-cols-2">
        <form.AppField name="agency">
          {(f) => (
            <f.SelectField
              label="Agency"
              options={agencies.map((a) => ({ value: a.slug, label: a.name }))}
              placeholder={agencies.length === 1 ? undefined : 'Choose an agency'}
              serverError={server('agency')}
            />
          )}
        </form.AppField>
        <form.AppField name="expires_in_days">
          {(f) => (
            <f.SelectField
              label="Expires after"
              options={toOptions(TOKEN_LIFETIMES, TOKEN_LIFETIME_LABELS)}
              serverError={server('expires_in_days')}
            />
          )}
        </form.AppField>
      </div>
      <div>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Creating…">
            Create token
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  )
}
