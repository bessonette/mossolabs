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
import type { Countdown, CountdownLook, Font } from '@/lib/api-client/types'
import { countdownTag } from '@/lib/builder/countdowns'
import { toOptions } from '@/lib/constants'
import { COUNTDOWN_UNITS } from '@/lib/embed/live'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { fmtNum, plural } from '@/lib/format'
import { COUNTDOWN_UNIT_LABELS, GIF_FONTS, gifFontOptions, GIF_LAYOUT_LABELS, GIF_LAYOUTS, type GifBrand } from '@/lib/live-elements'
import { countdownPreset, countdownStyle, gifFromStyle, styleFromGif, UPLOAD_FONT, type CountdownStyle, type SavedLook } from '@/lib/looks/countdown'
import { NativeSelect } from '@/components/ui/native-select'
import { SaveLook } from './save-look'

const HEX = /^#[0-9a-f]{6}$/i
const colour = z.string().regex(HEX, 'Enter a colour as #RRGGBB.')
const label = z.string().max(16, 'Keep it under 16 characters.')
const whole = (min: number, max: number, message: string) => z.string().refine((v) => Number.isInteger(Number(v)) && v.trim() !== '' && Number(v) >= min && Number(v) <= max, message)

/** The fields a look sets ("Start from a look"); the rest are the image's own. */
const LOOK_FIELDS = ['layout', 'font', 'tile', 'color', 'label_color', 'split', 'radius', 'border', 'shadow', 'separator', 'gap', 'digit_gap'] as const

/** The presets that suit an email (the compact and one-line ones are for a slim bar on a site). */
const EMAIL_PRESETS = [
  ['plain', 'Numbers only (the original)'],
  ['tiles', 'Tiles'],
  ['flip', 'Flip tiles'],
] as const

const schema = z.object({
  width: z.string().refine((v) => Number.isInteger(Number(v)) && Number(v) >= 240 && Number(v) <= 600, 'Enter a width from 240 to 600.'),
  font: z.string().refine((v) => (GIF_FONTS as readonly string[]).includes(v) || UPLOAD_FONT.test(v), 'Choose a font.'),
  units: z.enum(COUNTDOWN_UNITS),
  background: colour,
  color: colour,
  label_color: colour,
  layout: z.enum(GIF_LAYOUTS),
  tile: colour,
  split: z.boolean(),
  radius: whole(0, 24, 'Enter a radius from 0 to 24.'),
  border: z.union([z.literal(''), colour]),
  shadow: z.boolean(),
  separator: z.enum(['colon', 'none']),
  gap: z.string().refine((v) => v.trim() === '' || (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 32), 'Leave it empty, or enter 0 to 32.'),
  digit_gap: whole(0, 12, 'Enter 0 to 12.'),
  showLabels: z.boolean(),
  d: label,
  h: label,
  m: label,
  s: label,
})
type Values = z.infer<typeof schema>

const valuesOf = (look: CountdownLook): Values => ({
  ...look,
  width: String(look.width),
  radius: String(look.radius),
  border: look.border ?? '',
  gap: look.gap === null ? '' : String(look.gap),
  digit_gap: String(look.digit_gap),
  showLabels: look.labels !== null,
  d: look.labels?.d ?? 'Days',
  h: look.labels?.h ?? 'Hours',
  m: look.labels?.m ?? 'Minutes',
  s: look.labels?.s ?? 'Seconds',
})

const lookOf = (v: Values): CountdownLook => ({
  width: Number(v.width),
  font: v.font,
  units: v.units,
  background: v.background.toUpperCase(),
  color: v.color.toUpperCase(),
  label_color: v.label_color.toUpperCase(),
  labels: v.showLabels ? { d: v.d, h: v.h, m: v.m, s: v.s } : null,
  layout: v.layout,
  tile: v.tile.toUpperCase(),
  split: v.split,
  radius: Number(v.radius),
  border: v.border ? v.border.toUpperCase() : null,
  shadow: v.shadow,
  separator: v.separator,
  gap: v.gap.trim() === '' ? null : Number(v.gap),
  digit_gap: Number(v.digit_gap),
})

export interface CountdownEmailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A countdown to a deadline (an evergreen one cannot be in an email). */
  countdown: Countdown | null
  /** Draws the image for a look (the countdown's timing as saved): a GIF. */
  preview: (look: CountdownLook) => Promise<Blob>
  onSave: (look: CountdownLook) => void
  /** The client's brand colours (`gifBrandColours`), offered as one click and used by the presets. */
  brand?: GifBrand
  /** The client's saved countdown looks, to start from. */
  looks?: readonly SavedLook[]
  /** The client's uploaded fonts, offered with the bundled ones (`u:{id}`). */
  fonts?: readonly Pick<Font, 'key' | 'name' | 'weight'>[]
  /** Saves the look in the form as one of the client's looks. Without, no "Save as look". */
  onSaveLook?: (name: string, settings: CountdownStyle) => Promise<unknown>
  error?: unknown
  isPending?: boolean
}

/**
 * A countdown's email image: its look, beside the image as the API draws it, and the tag to put
 * in an email. The image is drawn at each open, so a saved change reaches emails already sent.
 */
export function CountdownEmailDialog({ open, onOpenChange, countdown, ...props }: CountdownEmailDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !props.isPending && onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Email image{countdown ? `: ${countdown.name}` : ''}</DialogTitle>
          <DialogDescription>
            An animated GIF drawn at each open: the time left, then a second at a time for a minute. Paste the tag into an email or a block.
          </DialogDescription>
        </DialogHeader>
        {open && countdown && <EmailForm key={countdown.id} countdown={countdown} onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function EmailForm({
  countdown,
  preview,
  onSave,
  onCancel,
  brand,
  looks = [],
  onSaveLook,
  fonts = [],
  error,
  isPending,
}: Omit<CountdownEmailDialogProps, 'open' | 'onOpenChange' | 'countdown'> & { countdown: Countdown; onCancel: () => void }) {
  const form = useAppForm({
    defaultValues: valuesOf(countdown.gif),
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSave(lookOf(value)),
  })
  const apiError = isApiError(error) ? error : undefined
  const inEmails = countdown.opens_30d > 0
  // Puts a look on the form: only what the image shares with a pop-up. Its width, units, labels and
  // background stay as they are in the form, whatever their state; a colour the look leaves unset
  // keeps the form's when that is a colour.
  const startFrom = (choice: string) => {
    const current = form.state.values
    const hexOr = (v: string, fallback: string) => (HEX.test(v) ? v.toUpperCase() : fallback)
    const g = countdown.gif
    const base: CountdownLook = {
      ...g,
      background: hexOr(current.background, g.background),
      color: hexOr(current.color, g.color),
      label_color: hexOr(current.label_color, g.label_color),
      tile: hexOr(current.tile, g.tile),
    }
    const saved = looks.find((l) => `look:${l.id}` === choice)
    const preset = EMAIL_PRESETS.find(([p]) => p === choice)?.[0]
    const style = saved
      ? countdownStyle(saved.settings)
      : preset
        ? countdownPreset(preset, { accent: brand?.accent ?? base.color, text: brand?.color ?? base.color, surface: base.background })
        : null
    if (!style) return
    const next = valuesOf(gifFromStyle(style, preset === 'plain' ? { ...base, color: brand?.color ?? base.color } : base))
    for (const key of LOOK_FIELDS) form.setFieldValue(key, next[key] as never)
  }
  const colourField = (key: 'background' | 'color' | 'label_color' | 'tile' | 'border', name: string, placeholder = '#RRGGBB') => (
    <form.Field key={key} name={key}>
      {(f) => (
        <div className="flex flex-col gap-1">
          <ColorField label={name} value={f.state.value} onChange={f.handleChange} placeholder={placeholder} />
          {(f.state.meta.errors[0] || apiError?.fieldError(`gif.${key}`)) && (
            <p className="text-xs text-destructive">{apiError?.fieldError(`gif.${key}`) ?? String((f.state.meta.errors[0] as { message?: string })?.message ?? '')}</p>
          )}
        </div>
      )}
    </form.Field>
  )
  const check = (key: 'split' | 'shadow', name: string) => (
    <form.Field key={key} name={key}>
      {(f) => (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.state.value} onChange={(e) => f.handleChange(e.target.checked)} className="size-4 accent-foreground" />
          {name}
        </label>
      )}
    </form.Field>
  )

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
            Opened {plural(countdown.opens_30d, 'time')} in the last 30 days. A change shows in emails already sent, so only owners and admins change how it looks.
          </AlertDescription>
        </Alert>
      )}
      <form.Subscribe selector={(s) => s.values}>{(values) => <Preview values={values} preview={preview} />}</form.Subscribe>

      <div className="-mb-2 flex flex-wrap items-start justify-end gap-2">
        <NativeSelect
          aria-label="Start from a look"
          size="sm"
          className="mr-auto w-56"
          value=""
          onChange={(e) => startFrom(e.target.value)}
          placeholder="Start from a look…"
        >
          <optgroup label="Presets">
            {EMAIL_PRESETS.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </optgroup>
          {looks.length > 0 && (
            <optgroup label="This client’s looks">
              {looks.map((l) => (
                <option key={l.id} value={`look:${l.id}`}>
                  {l.name}
                </option>
              ))}
            </optgroup>
          )}
        </NativeSelect>
        {brand && (brand.background || brand.color || brand.label_color) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => (['background', 'color', 'label_color'] as const).forEach((k) => brand[k] && form.setFieldValue(k, brand[k]))}
          >
            Use brand colours
          </Button>
        )}
        {onSaveLook && (
          <SaveLook
            onSave={(name) => {
              const values = form.state.values
              return schema.safeParse(values).success ? onSaveLook(name, styleFromGif(lookOf(values))) : Promise.reject(new Error('Fix the look first.'))
            }}
          />
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <form.AppField name="width">
          {(f) => <f.TextField label="Width (px)" type="number" inputMode="numeric" min={240} max={600} serverError={apiError?.fieldError('gif.width')} />}
        </form.AppField>
        <form.AppField name="font">{(f) => <f.SelectField label="Font" options={gifFontOptions(fonts, f.state.value)} />}</form.AppField>
        <form.AppField name="units">{(f) => <f.SelectField label="Shows" options={toOptions(COUNTDOWN_UNITS, COUNTDOWN_UNIT_LABELS)} />}</form.AppField>
        {colourField('background', 'Background')}
        {colourField('color', 'Digits')}
        {colourField('label_color', 'Labels and colons')}
        <form.AppField name="layout">{(f) => <f.SelectField label="Layout" options={toOptions(GIF_LAYOUTS, GIF_LAYOUT_LABELS)} />}</form.AppField>
        <form.AppField name="separator">
          {(f) => <f.SelectField label="Between units" options={[{ value: 'colon', label: 'A colon' }, { value: 'none', label: 'Space' }]} />}
        </form.AppField>
        <form.AppField name="gap">
          {(f) => <f.TextField label="Space between units (px)" type="number" inputMode="numeric" min={0} max={32} placeholder="Automatic" serverError={apiError?.fieldError('gif.gap')} />}
        </form.AppField>
      </div>

      <form.Subscribe selector={(s) => s.values.layout}>
        {(layout) =>
          layout !== 'plain' && (
            <fieldset className="flex flex-col gap-4 border p-4">
              <legend className="px-1 font-mono text-xs uppercase tracking-wide text-muted-foreground">Tiles</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                {colourField('tile', 'Tile colour')}
                {colourField('border', 'Border (optional)', 'None')}
                <form.AppField name="radius">
                  {(f) => <f.TextField label="Corner radius (px)" type="number" inputMode="numeric" min={0} max={24} serverError={apiError?.fieldError('gif.radius')} />}
                </form.AppField>
                {layout === 'digits' && (
                  <form.AppField name="digit_gap">
                    {(f) => <f.TextField label="Space between digits (px)" type="number" inputMode="numeric" min={0} max={12} serverError={apiError?.fieldError('gif.digit_gap')} />}
                  </form.AppField>
                )}
              </div>
              <div className="flex flex-wrap gap-6">
                {check('split', 'Split tiles (a darker lower half)')}
                {check('shadow', 'Shadow')}
              </div>
            </fieldset>
          )
        }
      </form.Subscribe>

      <form.Field name="showLabels">
        {(f) => (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.state.value} onChange={(e) => f.handleChange(e.target.checked)} className="size-4 accent-foreground" />
            Labels under the numbers
          </label>
        )}
      </form.Field>
      <form.Subscribe selector={(s) => s.values.showLabels}>
        {(show) =>
          show && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {(['d', 'h', 'm', 's'] as const).map((unit) => (
                <form.AppField key={unit} name={unit}>
                  {(f) => <f.TextField label={{ d: 'Days', h: 'Hours', m: 'Minutes', s: 'Seconds' }[unit]} serverError={apiError?.fieldError(`gif.labels.${unit}`)} />}
                </form.AppField>
              ))}
            </div>
          )
        }
      </form.Subscribe>

      <div className="flex flex-col gap-2 border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">In an email</span>
          <form.Subscribe selector={(s) => s.values.width}>
            {(width) => {
              const tag = countdownTag({ ...countdown, gif: { ...countdown.gif, width: Number(width) || countdown.gif.width } })
              return <CopyButton value={tag} label="Copy tag" />
            }}
          </form.Subscribe>
        </div>
        <form.Subscribe selector={(s) => s.values.width}>
          {(width) => (
            <code className="block overflow-x-auto whitespace-pre font-mono text-xs">{countdownTag({ ...countdown, gif: { ...countdown.gif, width: Number(width) || countdown.gif.width } })}</code>
          )}
        </form.Subscribe>
        <p className="text-xs text-muted-foreground">
          The editor’s preview and test sends show it with a preview band. An export points at the live image: each open counts as a view
          {countdown.opens_30d > 0 ? ` (${fmtNum(countdown.opens_30d)} in the last 30 days)` : ''}.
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
function Preview({ values, preview }: { values: Values; preview: (look: CountdownLook) => Promise<Blob> }) {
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
    const parsed = JSON.parse(look) as CountdownLook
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
        <img src={image.url} alt="The countdown as emails show it" width={image.width} className="h-auto max-w-full" />
      ) : (
        <Skeleton className="h-20 w-full max-w-md" />
      )}
    </div>
  )
}
