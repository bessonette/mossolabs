import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { AcceptInviteBody } from '@/lib/api-client/types'
import { nameSchema, revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

export interface AcceptInviteFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** A staff invite founds a new agency: ask for its name. An agency invite asks nothing. */
  askAgencyName?: boolean
  onSubmit: (body: AcceptInviteBody) => void
  /** The accept mutation's error: `agency_name` lands on its field; the rest show above. */
  error?: unknown
  isPending?: boolean
  submitLabel?: string
}

/** For a signed-in user opening an invite: accept it (naming the new agency, for a staff invite). */
export function AcceptInviteForm({
  askAgencyName = false,
  onSubmit,
  error,
  isPending,
  submitLabel = 'Accept invite',
  className,
  ...props
}: AcceptInviteFormProps) {
  const form = useAppForm({
    defaultValues: { agency_name: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: askAgencyName ? z.object({ agency_name: nameSchema('Name your agency.') }) : z.object({ agency_name: z.string() }) },
    onSubmit: ({ value }) => onSubmit(askAgencyName ? { agency_name: value.agency_name.trim() } : {}),
  })
  const agencyError = isApiError(error) ? error.fieldError('agency_name') : undefined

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
      {!!error && !agencyError && <ErrorAlert compact error={isApiError(error) ? error.firstError : error} />}
      {askAgencyName && (
        <form.AppField name="agency_name">
          {(f) => (
            <f.TextField label="Agency name" autoComplete="organization" description="You can change it later." serverError={agencyError} />
          )}
        </form.AppField>
      )}
      <form.AppForm>
        <form.SubmitButton isPending={isPending} pendingLabel="Accepting…" className="w-full">
          {submitLabel}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  )
}
