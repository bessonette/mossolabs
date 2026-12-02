import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { UpdateProfileBody } from '@/lib/api-client/types'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(255),
  email: z.string().trim().email('Enter an email address.'),
}) satisfies z.ZodType<UpdateProfileBody>

export interface ProfileFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  defaultValues: UpdateProfileBody
  onSubmit: (body: UpdateProfileBody) => void
  error?: unknown
  isPending?: boolean
}

/** Name + email (PUT /user). */
export function ProfileForm({ defaultValues, onSubmit, error, isPending, className, ...props }: ProfileFormProps) {
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ name: value.name.trim(), email: value.email.trim() }),
  })
  const server = (field: string) => (isApiError(error) ? error.fieldError(field) : undefined)
  const otherError = !!error && !server('name') && !server('email')

  return (
    <form
      noValidate
      aria-busy={isPending}
      aria-label="Profile"
      className={cn('flex flex-col gap-5', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
      {...props}
    >
      {otherError && <ErrorAlert compact error={error} />}
      <form.AppField name="name">{(f) => <f.TextField label="Name" autoComplete="name" serverError={server('name')} />}</form.AppField>
      <form.AppField name="email">
        {(f) => <f.TextField label="Email" type="email" autoComplete="email" serverError={server('email')} />}
      </form.AppField>
      <div>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Saving…">
            Save profile
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  )
}
