import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { ProjectStatus, StoreProjectBody } from '@/lib/api-client/types'
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS, toOptions } from '@/lib/constants'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

export interface ProjectFormValues {
  name: string
  description: string
  status: ProjectStatus
}

const schema = z.object({
  name: z.string().trim().min(1, 'Give the project a name.').max(255, 'Keep the name under 255 characters.'),
  description: z.string().max(5000, 'Keep the description under 5,000 characters.'),
  status: z.enum(PROJECT_STATUSES),
})

const FIELDS = ['name', 'description', 'status'] as const

/** What the form submits: every field, so it is a valid body for both POST and PATCH. */
export type ProjectFormBody = Required<Pick<StoreProjectBody, 'name' | 'description'>> & { status: ProjectStatus }

export interface ProjectFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit' | 'defaultValue'> {
  /** Edit: the project's current values. Create: omitted (a draft with no description). */
  defaultValues?: Partial<{ name: string; description: string | null; status: ProjectStatus }>
  /** Called with the API body (an empty description becomes null). */
  onSubmit: (body: ProjectFormBody) => void
  onCancel?: () => void
  error?: unknown
  isPending?: boolean
  submitLabel?: string
}

/** Create / edit a project. Same body for POST and PATCH (the PATCH just sends every field). */
export function ProjectForm({
  defaultValues,
  onSubmit,
  onCancel,
  error,
  isPending,
  submitLabel = 'Save',
  className,
  ...props
}: ProjectFormProps) {
  const form = useAppForm({
    defaultValues: {
      name: defaultValues?.name ?? '',
      description: defaultValues?.description ?? '',
      status: defaultValues?.status ?? 'draft',
    } as ProjectFormValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) =>
      onSubmit({ name: value.name.trim(), description: value.description.trim() || null, status: value.status }),
  })
  const server = (field: string) => (isApiError(error) ? error.fieldError(field) : undefined)
  const otherError = !!error && !FIELDS.some((f) => server(f))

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
      {otherError && <ErrorAlert compact error={error} />}
      <form.AppField name="name">{(f) => <f.TextField label="Name" autoComplete="off" serverError={server('name')} />}</form.AppField>
      <form.AppField name="description">
        {(f) => (
          <f.TextareaField
            label="Description"
            rows={4}
            description="Optional. What the project is for."
            serverError={server('description')}
          />
        )}
      </form.AppField>
      <form.AppField name="status">
        {(f) => (
          <f.SelectField
            label="Status"
            options={toOptions(PROJECT_STATUSES, PROJECT_STATUS_LABELS)}
            serverError={server('status')}
          />
        )}
      </form.AppField>
      <div className="flex flex-wrap gap-2">
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Saving…">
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
