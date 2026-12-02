import { useId } from 'react'
import { Plus, X } from 'lucide-react'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { isApiError } from '@/lib/api'
import type { StyleSettings } from '@/lib/api-client/types'
import { setCustom, setSetting, toColorInput } from '@/lib/builder'
import type { ResolvedSettings } from '@/lib/mjml'
import { cn } from '@/lib/utils'

type Colors = NonNullable<StyleSettings['colors']>
type ColorKey = keyof Colors

const COLORS: { key: ColorKey; label: string }[] = [
  { key: 'background', label: 'Background' },
  { key: 'surface', label: 'Surface' },
  { key: 'text', label: 'Text' },
  { key: 'muted', label: 'Muted' },
  { key: 'primary', label: 'Primary' },
  { key: 'on_primary', label: 'On primary' },
  { key: 'link', label: 'Link' },
]

type NumberField = {
  group: 'type' | 'button' | 'layout'
  key: string
  label: string
  unit?: string
  step?: number
  min: number
  max: number
}

const SIZES: NumberField[] = [
  { group: 'type', key: 'base_size', label: 'Body size', unit: 'px', min: 8, max: 96 },
  { group: 'type', key: 'line_height', label: 'Line height', step: 0.05, min: 1, max: 3 },
  { group: 'type', key: 'h1', label: 'Heading 1', unit: 'px', min: 8, max: 96 },
  { group: 'type', key: 'h2', label: 'Heading 2', unit: 'px', min: 8, max: 96 },
  { group: 'type', key: 'h3', label: 'Heading 3', unit: 'px', min: 8, max: 96 },
  { group: 'button', key: 'radius', label: 'Button radius', unit: 'px', min: 0, max: 48 },
  { group: 'layout', key: 'width', label: 'Email width', unit: 'px', min: 320, max: 800 },
  { group: 'layout', key: 'gutter', label: 'Gutter', unit: 'px', min: 0, max: 64 },
]

export interface StyleSettingsFormProps {
  /** Only the keys this style sets. */
  value: StyleSettings
  onChange: (value: StyleSettings) => void
  /** What an unset field falls back to, shown as its placeholder: the defaults for the brand, the brand for an overlay. */
  inherited: ResolvedSettings
  /** An overlay: empty fields inherit from the brand style. */
  overlay?: boolean
  /** The save's error: a 422 puts each `settings.*` message under its field. */
  error?: unknown
  className?: string
}

/**
 * A style's settings: colours, fonts, sizes and custom variables. Controlled and sparse: an empty
 * field is not stored, so it inherits.
 */
export function StyleSettingsForm({ value, onChange, inherited, overlay, error, className }: StyleSettingsFormProps) {
  const apiError = isApiError(error) ? error : undefined
  const fieldError = (path: string) => apiError?.fieldError(`settings.${path}`)
  const otherError = !!error && !Object.keys(apiError?.errors ?? {}).some((k) => k.startsWith('settings.'))
  const web = value.fonts?.web ?? []
  const custom = value.custom ?? []

  return (
    <div className={cn('flex flex-col gap-8', className)}>
      <p className="text-sm text-muted-foreground">
        {overlay
          ? 'Set only what this overlay changes. Empty fields inherit from the brand style; the placeholders show its values.'
          : 'Every email in the workspace uses these. Empty fields use the defaults shown as placeholders.'}
      </p>
      {otherError && <ErrorAlert compact error={error} />}

      <Group title="Colours">
        <div className="grid gap-4 sm:grid-cols-2">
          {COLORS.map(({ key, label }) => (
            <ColorField
              key={key}
              label={label}
              value={value.colors?.[key]}
              // Links follow the primary colour until a link colour is set.
              inherited={
                key === 'link' && inherited.colors.link === inherited.colors.primary
                  ? (value.colors?.primary ?? inherited.colors.link)
                  : inherited.colors[key]
              }
              error={fieldError(`colors.${key}`)}
              onChange={(v) => onChange(setSetting(value, 'colors', key, v))}
            />
          ))}
        </div>
      </Group>

      <Group title="Fonts">
        <div className="grid gap-4">
          <TextSetting
            label="Body font"
            value={value.fonts?.body}
            placeholder={inherited.fonts.body}
            error={fieldError('fonts.body')}
            onChange={(v) => onChange(setSetting(value, 'fonts', 'body', v))}
          />
          <TextSetting
            label="Heading font"
            value={value.fonts?.heading}
            placeholder={inherited.fonts.heading}
            error={fieldError('fonts.heading')}
            onChange={(v) => onChange(setSetting(value, 'fonts', 'heading', v))}
          />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Web fonts</span>
            <p className="text-sm text-muted-foreground">
              A name and an https stylesheet URL (e.g. Google Fonts). Then use the name in a font stack above.
              {overlay && inherited.fonts.web.length > 0 && ` From the brand: ${inherited.fonts.web.map((f) => f.name).join(', ')}.`}
            </p>
            {web.map((font, i) => (
              <div key={i} className="flex flex-col gap-1">
                <div className="flex gap-2">
                  <Input
                    aria-label={`Web font ${i + 1} name`}
                    placeholder="Name"
                    value={font.name}
                    className="w-40"
                    aria-invalid={!!fieldError(`fonts.web.${i}.name`)}
                    onChange={(e) => onChange(setSetting(value, 'fonts', 'web', web.map((f, j) => (j === i ? { ...f, name: e.target.value } : f))))}
                  />
                  <Input
                    aria-label={`Web font ${i + 1} URL`}
                    placeholder="https://fonts.googleapis.com/css2?family=…"
                    value={font.url}
                    className="font-mono text-xs md:text-xs"
                    aria-invalid={!!fieldError(`fonts.web.${i}.url`)}
                    onChange={(e) => onChange(setSetting(value, 'fonts', 'web', web.map((f, j) => (j === i ? { ...f, url: e.target.value } : f))))}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove web font ${i + 1}`}
                    onClick={() => onChange(setSetting(value, 'fonts', 'web', web.filter((_, j) => j !== i)))}
                  >
                    <X />
                  </Button>
                </div>
                <FieldMessage error={fieldError(`fonts.web.${i}.name`) ?? fieldError(`fonts.web.${i}.url`)} />
              </div>
            ))}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={web.length >= 6}
                onClick={() => onChange(setSetting(value, 'fonts', 'web', [...web, { name: '', url: '' }]))}
              >
                <Plus />
                Add web font
              </Button>
            </div>
          </div>
        </div>
      </Group>

      <Group title="Sizes">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {SIZES.map((f) => {
            const current = (value[f.group] as Record<string, number | undefined> | undefined)?.[f.key]
            const fallback = (inherited[f.group] as Record<string, number>)[f.key]
            return (
              <NumberSetting
                key={`${f.group}.${f.key}`}
                field={f}
                value={current}
                placeholder={fallback}
                error={fieldError(`${f.group}.${f.key}`)}
                onChange={(v) =>
                  // setSetting is typed per group; the SIZES table holds valid group/key pairs.
                  onChange(setSetting(value, f.group, f.key as never, v as never))
                }
              />
            )
          })}
        </div>
      </Group>

      <Group title="Custom variables">
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            Your own values, used as <code className="font-mono">var(--name)</code> in MJML and CSS.
            {overlay && ' One with the same name as a brand variable replaces it.'}
          </p>
          {custom.map((v, i) => (
            <div key={i} className="flex flex-col gap-1">
              <div className="flex gap-2">
                <Input
                  aria-label={`Variable ${i + 1} name`}
                  placeholder="accent"
                  value={v.name}
                  className="w-40 font-mono"
                  aria-invalid={!!fieldError(`custom.${i}.name`)}
                  onChange={(e) => onChange(setCustom(value, custom.map((c, j) => (j === i ? { ...c, name: e.target.value } : c))))}
                />
                <Input
                  aria-label={`Variable ${i + 1} value`}
                  placeholder="Value"
                  value={v.value}
                  className="font-mono"
                  aria-invalid={!!fieldError(`custom.${i}.value`)}
                  onChange={(e) => onChange(setCustom(value, custom.map((c, j) => (j === i ? { ...c, value: e.target.value } : c))))}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove variable ${i + 1}`}
                  onClick={() => onChange(setCustom(value, custom.filter((_, j) => j !== i)))}
                >
                  <X />
                </Button>
              </div>
              <FieldMessage error={fieldError(`custom.${i}.name`) ?? fieldError(`custom.${i}.value`)} />
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={custom.length >= 40}
              onClick={() => onChange(setCustom(value, [...custom, { name: '', value: '' }]))}
            >
              <Plus />
              Add variable
            </Button>
          </div>
        </div>
      </Group>
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">{title}</legend>
      {children}
    </fieldset>
  )
}

function FieldMessage({ error }: { error?: string }) {
  return error ? <p className="text-sm text-destructive">{error}</p> : null
}

function ColorField({
  label,
  value,
  inherited,
  error,
  onChange,
}: {
  label: string
  value?: string
  inherited: string
  error?: string
  onChange: (value: string | undefined) => void
}) {
  const id = useId()
  const swatch = toColorInput(value) ?? toColorInput(inherited) ?? '#000000'
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label}: pick a colour`}
          value={swatch}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-10 shrink-0 cursor-pointer border border-input bg-transparent p-1"
        />
        <Input
          id={id}
          value={value ?? ''}
          placeholder={inherited}
          spellCheck={false}
          className="font-mono"
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value.trim() || undefined)}
        />
        {value && (
          <Button type="button" variant="ghost" size="icon" aria-label={`Clear ${label}`} title="Clear (inherit)" onClick={() => onChange(undefined)}>
            <X />
          </Button>
        )}
      </div>
      <FieldMessage error={error} />
    </div>
  )
}

function TextSetting({
  label,
  value,
  placeholder,
  error,
  onChange,
}: {
  label: string
  value?: string
  placeholder: string
  error?: string
  onChange: (value: string | undefined) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value ?? ''} placeholder={placeholder} aria-invalid={!!error} onChange={(e) => onChange(e.target.value || undefined)} />
      <FieldMessage error={error} />
    </div>
  )
}

function NumberSetting({
  field,
  value,
  placeholder,
  error,
  onChange,
}: {
  field: NumberField
  value?: number
  placeholder: number
  error?: string
  onChange: (value: number | undefined) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {field.label}
        {field.unit && <span className="font-normal text-muted-foreground">({field.unit})</span>}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={field.min}
        max={field.max}
        step={field.step ?? 1}
        value={value ?? ''}
        placeholder={String(placeholder)}
        aria-invalid={!!error}
        onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
      />
      <FieldMessage error={error} />
    </div>
  )
}
