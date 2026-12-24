import { useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { fmtBytes } from '@/lib/format'
import { clientFontStack, fontDownload, ourFamily, webFontStack, WEB_FONTS, type ClientFont } from '@/lib/popups/fonts'
import { font as fontStack } from '@/lib/popups/sanitize'
import { cn } from '@/lib/utils'

const CUSTOM = '__custom__'

export interface FontFieldProps {
  label: string
  /** A font stack, or '' for the inherited font. */
  value: string
  onChange: (value: string) => void
  /** The client's uploads (the Fonts page). */
  uploads?: readonly ClientFont[]
  /** What '' means here: "The site's own", "Same as the text", "Inherit". */
  emptyLabel?: string
  readOnly?: boolean
  /** When the label is drawn around it (Puck's FieldLabel): kept for screen readers only. */
  labelHidden?: boolean
  className?: string
}

/**
 * A font for the pop-up editor's fields: the inherited one, a font the site already loads (by
 * name), one of the client's uploads or a bundled font (both fetched by every visitor from our
 * server). The site's own come first and the line below says what each costs a visitor: a font
 * the site has is the quickest to show and needs no file of ours. The value is always a CSS
 * stack, so a published pop-up needs nothing else to name it.
 */
export function FontField({ label, value, onChange, uploads = [], emptyLabel = "The site's own", readOnly, labelHidden, className }: FontFieldProps) {
  const id = useId()
  const options = [...WEB_FONTS.map((f) => webFontStack(f)), ...uploads.map((f) => clientFontStack(f))]
  // One of ours is known by its family, whatever fallback follows it (a stack written by hand or by
  // an older editor), so it shows as itself rather than as a typed name.
  const ours = ourFamily(value)
  const option = value === '' ? '' : (options.find((o) => o === value) ?? (ours ? options.find((o) => ourFamily(o) === ours) : undefined))
  const known = option !== undefined
  // Only the user's choice: an unknown value shows as typed by itself, and the client's uploads
  // may arrive after the field first draws.
  const [custom, setCustom] = useState(false)
  const invalid = value !== '' && fontStack(value) === ''
  const download = invalid ? null : fontDownload(value, uploads)

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={labelHidden ? 'sr-only' : 'text-xs font-medium text-muted-foreground'}>
        {label}
      </label>
      <NativeSelect
        id={id}
        size="sm"
        disabled={readOnly}
        value={custom || !known ? CUSTOM : option}
        onChange={(e) => {
          if (e.target.value === CUSTOM) return setCustom(true)
          setCustom(false)
          onChange(e.target.value)
        }}
      >
        <option value="">{emptyLabel}</option>
        <option value={CUSTOM}>A font the site already loads…</option>
        {uploads.length > 0 && (
          <optgroup label="This client’s fonts (downloaded by visitors)">
            {uploads.map((f) => (
              <option key={f.id} value={clientFontStack(f)}>
                {f.name} {f.weight !== 400 ? f.weight : ''}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Bundled (downloaded by visitors)">
          {WEB_FONTS.map((f) => (
            <option key={f.key} value={webFontStack(f)}>
              {f.label}
            </option>
          ))}
        </optgroup>
      </NativeSelect>
      {(custom || !known) && (
        <Input
          aria-label={`${label}: font the site loads`}
          value={value}
          disabled={readOnly}
          onChange={(e) => onChange(e.target.value)}
          placeholder="'Brandon Grotesque', sans-serif"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          className="h-8 font-mono text-xs"
        />
      )}
      {invalid && <p className="text-xs text-destructive">Use font names with letters, digits, spaces and hyphens, separated by commas.</p>}
      {download?.from === 'site' && (
        <p className="text-xs text-muted-foreground">
          Nothing to download: the site has it. The editor shows the next font in the list unless this computer has it.
        </p>
      )}
      {download?.from === 'ours' && (
        <p className="text-xs text-muted-foreground">
          {download.bytes !== null ? `Each visitor downloads ${fmtBytes(download.bytes)} once` : 'Each visitor downloads it once'}
          {download.pending ? ', until a smaller copy is ready' : ''}. If the site already uses this font, choose “A font the site
          already loads” instead.
        </p>
      )}
    </div>
  )
}
