import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { Mail } from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { ColorField } from '@/components/popups/color-field'
import { ErrorAlert } from '@/components/query-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { isApiError } from '@/lib/api'
import type { Font, Goal, GoalImageLook } from '@/lib/api-client/types'
import { goalTag } from '@/lib/builder/goals'
import { toOptions } from '@/lib/constants'
import { GOAL_TOKENS } from '@/lib/embed/live'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { fmtNum, plural } from '@/lib/format'
import { GIF_FONTS, gifFontOptions, type GifBrand } from '@/lib/live-elements'
import { GOAL_SHAPE_LABELS, GOAL_SHAPES, goalImageFromLook, goalLookFromImage, type GoalLookSettings, type GoalSavedLook } from '@/lib/looks/goal'
import { NativeSelect } from '@/components/ui/native-select'
import { SaveLook } from './save-look'
import { UPLOAD_FONT } from '@/lib/looks/countdown'

const HEX = /^#[0-9a-f]{6}$/i
const colour = z.string().regex(HEX, 'Enter a colour as #RRGGBB.')
const whole = (min: number, max: number, message: string) => z.string().refine((v) => v.trim() !== '' && Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max, message)
const line = z.string().max(120, 'Keep it under 120 characters.')

const schema = z.object({
  width: whole(240, 600, 'Enter a width from 240 to 600.'),
  shape: z.enum(GOAL_SHAPES),
  font: z.string().refine((v) => (GIF_FONTS as readonly string[]).includes(v) || UPLOAD_FONT.test(v), 'Choose a font.'),
  background: colour,
  fill: colour,
  track: colour,
  color: colour,
  label_color: colour,
  text: line,
  supporters_text: line,
  milestones: z.boolean(),
  height: whole(4, 40, 'Enter 4 to 40.'),
  radius: whole(0, 24, 'Enter 0 to 24.'),
  segments: whole(2, 20, 'Enter 2 to 20.'),
  length: whole(80, 400, 'Enter 80 to 400.'),
  size: whole(60, 240, 'Enter 60 to 240.'),
})
type Values = z.infer<typeof schema>
const NUMBERS = ['width', 'height', 'radius', 'segments', 'length', 'size'] as const
/** The fields a saved look sets ("Start from a look"); the rest are the image's own. */
const LOOK_FIELDS = ['shape', 'segments', 'length', 'size', 'milestones', 'height', 'radius', 'text', 'supporters_text', 'fill', 'track', 'color'] as const

const valuesOf = (look: GoalImageLook): Values => ({
  ...look,
  ...(Object.fromEntries(NUMBERS.map((k) => [k, String(look[k])])) as Pick<Values, (typeof NUMBERS)[number]>),
})

const lookOf = (v: Values): GoalImageLook => ({
  ...v,
  ...(Object.fromEntries(NUMBERS.map((k) => [k, Number(v[k])])) as Pick<GoalImageLook, (typeof NUMBERS)[number]>),
  background: v.background.toUpperCase(),
  fill: v.fill.toUpperCase(),
  track: v.track.toUpperCase(),
  color: v.color.toUpperCase(),
  label_color: v.label_color.toUpperCase(),
})

export interface GoalEmailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal: Goal | null
  /** Draws the image for a look (the goal's numbers as saved): a PNG. */
  preview: (look: GoalImageLook) => Promise<Blob>
  onSave: (look: GoalImageLook) => void
  /** The client's uploaded fonts, offered with the bundled ones (`u:{id}`). */
  fonts?: readonly Pick<Font, 'key' | 'name' | 'weight'>[]
  /** The client's brand colours (`gifBrandColours`), offered as one click: the accent fills the bar. */
  brand?: GifBrand
  /** The client's saved goal looks, to start from. */
  looks?: readonly GoalSavedLook[]
  /** Saves the look in the form as one of the client's goal looks. Without, no "Save as look". */
  onSaveLook?: (name: string, settings: Partial<GoalLookSettings>) => Promise<unknown>
  error?: unknown
  isPending?: boolean
}

/**
 * A goal's email image: its look, beside the image as the API draws it, and the tag to put in an
 * email. The image is drawn at each open with the numbers of that moment, so a saved change (of
 * the numbers or the look) reaches emails already sent.
 */
export function GoalEmailDialog({ open, onOpenChange, goal, ...props }: GoalEmailDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Email image{goal ? `: ${goal.name}` : ''}</DialogTitle>
          <DialogDescription>A picture of the goal drawn at each open, with the numbers as they are then. Paste the tag into an email or a block.</DialogDescription>
        </DialogHeader>
        {open && goal && <EmailForm key={goal.id} goal={goal} onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function EmailForm({ goal, preview, onSave, onCancel, brand, fonts = [], looks = [], onSaveLook, error, isPending }: Omit<GoalEmailDialogProps, 'open' | 'onOpenChange' | 'goal'> & { goal: Goal; onCancel: () => void }) {
  const form = useAppForm({
    defaultValues: valuesOf(goal.image),
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSave(lookOf(value)),
  })
  const apiError = isApiError(error) ? error : undefined
  const inEmails = goal.opens_30d > 0
  const colourField = (key: 'background' | 'fill' | 'track' | 'color' | 'label_color', name: string) => (
    <form.Field key={key} name={key}>
      {(f) => (
        <div className="flex flex-col gap-1">
          <ColorField label={name} value={f.state.value} onChange={f.handleChange} />
          {(f.state.meta.errors[0] || apiError?.fieldError(`image.${key}`)) && (
            <p className="text-xs text-destructive">{apiError?.fieldError(`image.${key}`) ?? String((f.state.meta.errors[0] as { message?: string })?.message ?? '')}</p>
          )}
        </div>
      )}
    </form.Field>
  )
  const number = (key: (typeof NUMBERS)[number], label: string, min: number, max: number) => (
    <form.AppField key={key} name={key}>
      {(f) => <f.TextField label={label} type="number" inputMode="numeric" min={min} max={max} serverError={apiError?.fieldError(`image.${key}`)} />}
    </form.AppField>
  )
  /** Copies a saved look's shared keys over the form; the image's own (width, font, background) stay. */
  const startFrom = (choice: string) => {
    const saved = looks.find((l) => `look:${l.id}` === choice)
    if (!saved) return
    const current = schema.safeParse(form.state.values)
    const next = valuesOf(goalImageFromLook(saved.settings, current.success ? lookOf(current.data) : goal.image))
    for (const key of LOOK_FIELDS) form.setFieldValue(key, next[key] as never)
  }
  const tag = (width: string) => goalTag({ ...goal, image: { ...goal.image, width: Number(width) || goal.image.width } })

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
      {!!error && <ErrorAlert compact error={error} />}
      {inEmails && (
        <Alert>
          <Mail />
          <AlertDescription>
            Opened {plural(goal.opens_30d, 'time')} in the last 30 days. A change shows in emails already sent, so only owners and admins change how it looks.
          </AlertDescription>
        </Alert>
      )}
      <form.Subscribe selector={(s) => s.values}>{(values) => <Preview values={values} preview={preview} />}</form.Subscribe>

      <div className="-mb-2 flex flex-wrap items-start justify-end gap-2">
        {looks.length > 0 && (
          <NativeSelect aria-label="Start from a look" size="sm" className="mr-auto w-56" value="" onChange={(e) => startFrom(e.target.value)} placeholder="Start from a look…">
            {looks.map((l) => (
              <option key={l.id} value={`look:${l.id}`}>
                {l.name}
              </option>
            ))}
          </NativeSelect>
        )}
        {brand && (brand.background || brand.color || brand.accent) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (brand.background) form.setFieldValue('background', brand.background)
              if (brand.color) form.setFieldValue('color', brand.color)
              if (brand.label_color) form.setFieldValue('label_color', brand.label_color)
              if (brand.accent) form.setFieldValue('fill', brand.accent)
            }}
          >
            Use brand colours
          </Button>
        )}
        {onSaveLook && (
          <SaveLook
            onSave={(name) => {
              const values = schema.safeParse(form.state.values)
              return values.success ? onSaveLook(name, goalLookFromImage(lookOf(values.data))) : Promise.reject(new Error('Fix the look first.'))
            }}
          />
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <form.AppField name="shape">{(f) => <f.SelectField label="Shape" options={toOptions(GOAL_SHAPES, GOAL_SHAPE_LABELS)} />}</form.AppField>
        {number('width', 'Width (px)', 240, 600)}
        <form.AppField name="font">{(f) => <f.SelectField label="Font" options={gifFontOptions(fonts, f.state.value)} />}</form.AppField>
        {colourField('fill', 'Fill')}
        {colourField('track', 'Track')}
        {colourField('background', 'Background')}
        {colourField('color', 'Text')}
        {colourField('label_color', 'Second line and labels')}
        <form.Subscribe selector={(s) => s.values.shape}>
          {(shape) => (
            <>
              {number('height', shape === 'ring' ? 'Ring width (px)' : shape === 'thermometer' ? 'Tube width (px)' : 'Thickness (px)', 4, 40)}
              {shape === 'bar' || shape === 'segments' ? number('radius', 'Corner radius (px)', 0, 24) : null}
              {shape === 'segments' && number('segments', 'Segments', 2, 20)}
              {shape === 'thermometer' && number('length', 'Height (px)', 80, 400)}
              {shape === 'ring' && number('size', 'Size (px)', 60, 240)}
            </>
          )}
        </form.Subscribe>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField name="text">
          {(f) => <f.TextField label="Text" placeholder="None" description={`Fills ${GOAL_TOKENS.join(', ')}.`} serverError={apiError?.fieldError('image.text')} />}
        </form.AppField>
        <form.AppField name="supporters_text">
          {(f) => <f.TextField label="Second line" placeholder="{supporters} donors" description="Not drawn while the goal counts no supporters." serverError={apiError?.fieldError('image.supporters_text')} />}
        </form.AppField>
      </div>
      <form.Subscribe selector={(s) => s.values.shape}>
        {(shape) =>
          shape !== 'ring' && (
            <form.Field name="milestones">
              {(f) => (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={f.state.value} onChange={(e) => f.handleChange(e.target.checked)} className="size-4 accent-foreground" />
                  Mark the milestones
                </label>
              )}
            </form.Field>
          )
        }
      </form.Subscribe>

      <div className="flex flex-col gap-2 border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">In an email</span>
          <form.Subscribe selector={(s) => s.values.width}>{(width) => <CopyButton value={tag(width)} label="Copy tag" />}</form.Subscribe>
        </div>
        <form.Subscribe selector={(s) => s.values.width}>{(width) => <code className="block overflow-x-auto whitespace-pre font-mono text-xs">{tag(width)}</code>}</form.Subscribe>
        <p className="text-xs text-muted-foreground">
          The editor’s preview and test sends show it with a preview band. An export points at the live image: each open counts as a view
          {goal.opens_30d > 0 ? ` (${fmtNum(goal.opens_30d)} in the last 30 days)` : ''}.
        </p>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Saving…">
            Save look
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}

/** The image as the API draws it for the look in the form, redrawn a moment after a change. */
function Preview({ values, preview }: { values: Values; preview: (look: GoalImageLook) => Promise<Blob> }) {
  const valid = schema.safeParse(values).success
  const look = useDebouncedValue(valid ? JSON.stringify(lookOf(values)) : null, 400)
  const [image, setImage] = useState<{ url: string; width: number } | null>(null)
  const [failed, setFailed] = useState(false)
  // The image shown stays until the next one is drawn; each is let go once replaced, and on close.
  const shown = useRef<string | null>(null)
  useEffect(() => () => void (shown.current && URL.revokeObjectURL(shown.current)), [])

  useEffect(() => {
    if (look === null) return
    let cancelled = false
    const parsed = JSON.parse(look) as GoalImageLook
    preview(parsed).then(
      (blob) => {
        if (cancelled) return
        if (shown.current) URL.revokeObjectURL(shown.current)
        shown.current = URL.createObjectURL(blob)
        setImage({ url: shown.current, width: parsed.width })
        setFailed(false)
      },
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [look, preview])

  return (
    <div className="flex min-h-28 items-center justify-center overflow-hidden border bg-muted/40 p-4">
      {failed ? (
        <p className="text-sm text-muted-foreground">The preview could not be drawn.</p>
      ) : image ? (
        <img src={image.url} alt="The goal as emails show it" width={image.width} className="h-auto max-w-full" />
      ) : (
        <Skeleton className="h-24 w-full max-w-md" />
      )}
    </div>
  )
}
