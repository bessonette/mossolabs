import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { isApiError } from '@/lib/api'
import { assetRef, hostedImageUrl } from '@/lib/builder'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

/** UpdateWorkspaceRequest: an https URL, at most 500 characters, no quotes or spaces. Empty unsets it. */
export const IMAGE_BASE_URL_MAX = 500
const schema = z.object({
  url: z
    .string()
    .trim()
    .max(IMAGE_BASE_URL_MAX, `Keep the address under ${IMAGE_BASE_URL_MAX} characters.`)
    .refine((v) => v === '' || (/^https:\/\/[^\s<>"']+$/i.test(v) && URL.canParse(v)), 'Enter an https:// address, like https://cdn.client.com/email.'),
})

const EXAMPLE_BASE = 'https://cdn.client.com/email'

export interface ImageHostFormProps {
  /** The workspace's `image_base_url`. */
  value: string | null
  /** Owners and admins edit it; members only read it. */
  canEdit: boolean
  /** Called with the trimmed URL, or null to unset it. */
  onSubmit: (url: string | null) => void
  error?: unknown
  isPending?: boolean
  /** An image to show the rewrite with. */
  exampleName?: string
  className?: string
}

/**
 * Where the client really hosts this workspace's images. Exports turn `asset:name` into
 * `{value}/name`; with none set they use the banded public copies.
 */
export function ImageHostForm({ value, canEdit, onSubmit, error, isPending, exampleName = 'hero.jpg', className }: ImageHostFormProps) {
  const form = useAppForm({
    defaultValues: { url: value ?? '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value: v }) => onSubmit(v.url.trim() || null),
  })
  const fieldError = isApiError(error) ? error.fieldError('image_base_url') : undefined

  const rewrite = (
    <>
      Exports turn <code className="font-mono text-foreground">{assetRef(exampleName)}</code> into{' '}
      <code className="font-mono break-all text-foreground">{hostedImageUrl(value ?? EXAMPLE_BASE, exampleName)}</code>.
      Upload the originals there: “Download all” gives you every one.
    </>
  )

  if (!canEdit) {
    return (
      <div className={cn('flex flex-col gap-2 text-sm', className)}>
        {value ? (
          <>
            <code className="self-start border bg-muted px-2 py-1 font-mono text-xs break-all">{value}</code>
            <p className="text-muted-foreground">{rewrite}</p>
          </>
        ) : (
          <p className="text-muted-foreground">
            Not set, so images in exports carry the preview band. An owner or admin of the agency sets it here.
          </p>
        )}
      </div>
    )
  }

  return (
    <form
      noValidate
      aria-busy={isPending}
      className={cn('flex flex-col gap-4', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && !fieldError && <ErrorAlert compact error={error} />}
      <form.AppField name="url">
        {(f) => (
          <f.TextField
            label="Image host URL"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder={EXAMPLE_BASE}
            className="font-mono"
            serverError={fieldError}
            description={value ? rewrite : 'Not set, so images in exports carry the preview band.'}
          />
        )}
      </form.AppField>
      <div className="flex flex-wrap gap-2">
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Saving…">
            Save image host
          </form.SubmitButton>
        </form.AppForm>
        {value && (
          <Button type="button" variant="ghost" disabled={isPending} onClick={() => onSubmit(null)}>
            Clear
          </Button>
        )}
      </div>
    </form>
  )
}
