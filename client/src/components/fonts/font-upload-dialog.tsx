import { useId, useState } from 'react'
import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { isApiError } from '@/lib/api'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { fmtBytes } from '@/lib/format'

/** The server's limits (Font::MAX_KB, FORMATS). */
export const FONT_MAX_BYTES = 2048 * 1024
const WEIGHTS = ['100', '200', '300', '400', '500', '600', '700', '800', '900'] as const
const WEIGHT_LABELS: Record<(typeof WEIGHTS)[number], string> = {
  '100': '100 Thin', '200': '200 Extra light', '300': '300 Light', '400': '400 Regular', '500': '500 Medium',
  '600': '600 Semibold', '700': '700 Bold', '800': '800 Extra bold', '900': '900 Black',
}

const schema = z.object({
  name: z.string().trim().min(1, 'Name the font.').max(80, 'Keep it under 80 characters.').regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, 'Use letters, digits, spaces and hyphens.'),
  weight: z.enum(WEIGHTS),
  licence: z.literal(true, { message: 'Confirm the agency holds a licence for this font.' }),
})
type Values = { name: string; weight: (typeof WEIGHTS)[number]; licence: boolean }

/** A file's name as a font's: "BrandSans-Bold.otf" → "BrandSans Bold". */
const nameOf = (file: string) =>
  file
    .replace(/\.(ttf|otf)$/i, '')
    .replace(/[^A-Za-z0-9 -]+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export interface FontUploadDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpload: (body: { file: File; name: string; weight: number; licence: boolean }) => void
  error?: unknown
  isPending?: boolean
}

/**
 * Add one of the client's fonts: a TTF or OTF file, its name and weight, and the uploader's word
 * that the agency holds a licence covering the client's website and emails (the file is then
 * served to the site and drawn into email images).
 */
export function FontUploadDialog({ open, onOpenChange, ...props }: FontUploadDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a font</DialogTitle>
          <DialogDescription>A TTF or OTF file, up to {fmtBytes(FONT_MAX_BYTES)}. It is loaded on the client’s website by its pop-ups and drawn into its email images.</DialogDescription>
        </DialogHeader>
        {open && <UploadForm onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function UploadForm({ onUpload, onCancel, error, isPending }: Omit<FontUploadDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const fileId = useId()
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const form = useAppForm({
    defaultValues: { name: '', weight: '400', licence: false } as Values,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => {
      if (!file) return setFileError('Choose a TTF or OTF file.')
      onUpload({ file, name: value.name.trim(), weight: Number(value.weight), licence: value.licence })
    },
  })
  const apiError = isApiError(error) ? error : undefined

  return (
    <form
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!!error && <ErrorAlert compact error={error} />}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fileId} className="text-sm font-medium">
          Font file
        </label>
        <input
          id={fileId}
          type="file"
          accept=".ttf,.otf,font/ttf,font/otf"
          className="text-sm file:mr-3 file:border file:bg-background file:px-3 file:py-1.5 file:text-sm"
          onChange={(e) => {
            const picked = e.target.files?.[0] ?? null
            setFileError(picked && picked.size > FONT_MAX_BYTES ? `The file is ${fmtBytes(picked.size)}. Keep it under ${fmtBytes(FONT_MAX_BYTES)}.` : picked && !/\.(ttf|otf)$/i.test(picked.name) ? 'Choose a TTF or OTF file.' : null)
            setFile(picked)
            if (picked && !form.state.values.name) form.setFieldValue('name', nameOf(picked.name).slice(0, 80))
          }}
        />
        {(fileError || apiError?.fieldError('file')) && <p className="text-xs text-destructive">{fileError ?? apiError?.fieldError('file')}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <form.AppField name="name">{(f) => <f.TextField label="Name" description="What it is listed as in the font fields." serverError={apiError?.fieldError('name')} />}</form.AppField>
        <form.AppField name="weight">{(f) => <f.SelectField label="Weight" options={WEIGHTS.map((w) => ({ value: w, label: WEIGHT_LABELS[w] }))} />}</form.AppField>
      </div>
      <form.Field name="licence">
        {(f) => (
          <div className="flex flex-col gap-1">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={f.state.value} onChange={(e) => f.handleChange(e.target.checked)} className="mt-0.5 size-4 accent-foreground" />
              The agency holds a licence for this font that covers the client’s website (it is served to visitors) and its emails.
            </label>
            {(f.state.meta.errors[0] || apiError?.fieldError('licence')) && (
              <p className="text-xs text-destructive">{apiError?.fieldError('licence') ?? String((f.state.meta.errors[0] as { message?: string })?.message ?? '')}</p>
            )}
          </div>
        )}
      </form.Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Uploading…">
            Add font
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
