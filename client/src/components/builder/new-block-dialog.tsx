import { useRef } from 'react'
import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { isApiError } from '@/lib/api'
import type { StoreBlockBody } from '@/lib/api-client/types'
import { BLOCK_SLUG_MAX, BLOCK_SLUG_PATTERN, includeTag, slugify } from '@/lib/builder'
import { nameSchema, revalidateLogic, useAppForm } from '@/lib/form'

const schema = z.object({
  name: nameSchema(),
  slug: z
    .string()
    .trim()
    .min(1, 'Enter a slug.')
    .max(BLOCK_SLUG_MAX, `Keep the slug under ${BLOCK_SLUG_MAX} characters.`)
    .regex(BLOCK_SLUG_PATTERN, 'Use lowercase letters, digits, - and _, starting with a letter or digit.'),
  description: z.string().trim().max(255, 'Keep the description under 255 characters.'),
})

export interface NewBlockDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with `{name, slug, description}`; the caller adds the starter MJML. */
  onSubmit: (body: Required<Pick<StoreBlockBody, 'name' | 'slug'>> & Pick<StoreBlockBody, 'description'>) => void
  error?: unknown
  isPending?: boolean
}

/** New block: a name, and the slug templates include it by (made from the name until edited; fixed once created). */
export function NewBlockDialog({ open, onOpenChange, ...props }: NewBlockDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New block</DialogTitle>
          <DialogDescription>A piece of MJML that templates and other blocks include by its slug.</DialogDescription>
        </DialogHeader>
        {open && <NewBlockForm onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function NewBlockForm({ onSubmit, onCancel, error, isPending }: Omit<NewBlockDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  // The slug follows the name until someone types in it.
  const slugEdited = useRef(false)
  const form = useAppForm({
    defaultValues: { name: '', slug: '', description: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) =>
      onSubmit({ name: value.name.trim(), slug: value.slug.trim(), description: value.description.trim() || null }),
  })
  const apiError = isApiError(error) ? error : undefined
  const fieldErrors = ['name', 'slug', 'description'].some((f) => apiError?.fieldError(f))

  return (
    <form
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && !fieldErrors && <ErrorAlert compact error={error} />}
      <form.AppField
        name="name"
        listeners={{
          onChange: ({ value }) => {
            if (!slugEdited.current) form.setFieldValue('slug', slugify(value))
          },
        }}
      >
        {(f) => <f.TextField label="Name" autoComplete="off" serverError={apiError?.fieldError('name')} />}
      </form.AppField>
      <form.Subscribe selector={(s) => s.values.slug}>
        {(slug) => (
          <form.AppField name="slug">
            {(f) => (
              <f.TextField
                label="Slug"
                className="font-mono"
                autoComplete="off"
                spellCheck={false}
                onInput={() => {
                  slugEdited.current = true
                }}
                description={
                  <>
                    Include it with <code className="font-mono">{includeTag(slug || 'slug')}</code>. It can't be changed later.
                  </>
                }
                serverError={apiError?.fieldError('slug')}
              />
            )}
          </form.AppField>
        )}
      </form.Subscribe>
      <form.AppField name="description">
        {(f) => <f.TextField label="Description" description="Optional. Where it goes, what it is for." autoComplete="off" serverError={apiError?.fieldError('description')} />}
      </form.AppField>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Creating…">
            Create block
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
