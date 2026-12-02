import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import { nameSchema, revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

const schema = z.object({ name: nameSchema() })

export interface NameFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit' | 'defaultValue'> {
  /** The field's label, e.g. "Workspace name". */
  label?: string
  description?: React.ReactNode
  defaultValue?: string
  /** Called with `{ name }` (trimmed): a valid body for the create and rename endpoints. */
  onSubmit: (body: { name: string }) => void
  onCancel?: () => void
  error?: unknown
  isPending?: boolean
  submitLabel?: string
  /** The submit button's variant: `brand` only when it is the page's one primary action. */
  submitVariant?: 'default' | 'brand'
}

/** One "name" field + submit: create a workspace, rename a workspace, rename an agency. */
export function NameForm({
  label = 'Name',
  description,
  defaultValue = '',
  onSubmit,
  onCancel,
  error,
  isPending,
  submitLabel = 'Save',
  submitVariant = 'default',
  className,
  ...props
}: NameFormProps) {
  const form = useAppForm({
    defaultValues: { name: defaultValue },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ name: value.name.trim() }),
  })
  const nameError = isApiError(error) ? error.fieldError('name') : undefined

  return (
    <form
      noValidate
      aria-busy={isPending}
      className={cn('flex flex-col gap-6', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
      {...props}
    >
      {!!error && !nameError && <ErrorAlert compact error={error} />}
      <form.AppField name="name">
        {(f) => <f.TextField label={label} description={description} autoComplete="off" serverError={nameError} />}
      </form.AppField>
      <div className="flex flex-wrap gap-2">
        <form.AppForm>
          <form.SubmitButton variant={submitVariant} isPending={isPending} pendingLabel="Saving…">
            {submitLabel}
          </form.SubmitButton>
        </form.AppForm>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
