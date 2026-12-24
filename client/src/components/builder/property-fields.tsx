import { useId } from 'react'
import { Gauge, Timer } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import type { Asset, Block, Countdown, Goal } from '@/lib/api-client/types'
import { assetRef, countdownRef, emailCountdowns, goalRef, varRef, type VariableOption } from '@/lib/builder'
import { cn } from '@/lib/utils'

// The controls of the properties panel, one per FieldType. Each shows a value and reports a new
// one; '' means "not set" (the panel removes the attribute). Controlled by the source, so a
// keystroke goes to the source and comes back as the same value: focus and cursor stay put.

export interface PropertyFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

function FieldShell({ id, label, className, children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('grid min-w-0 gap-1.5', className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  )
}

const inputClass = 'h-8 md:text-sm'

/** Free text (or a URL: `type="url"` only changes the keyboard on phones). */
export function TextField({ label, value, onChange, placeholder, className, mono, type = 'text' }: PropertyFieldProps & { mono?: boolean; type?: 'text' | 'url' }) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} className={className}>
      <Input
        id={id}
        inputMode={type === 'url' ? 'url' : undefined}
        value={value}
        placeholder={placeholder}
        spellCheck={type === 'url' ? false : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(inputClass, mono && 'font-mono')}
      />
    </FieldShell>
  )
}

/** The inside of a content tag (HTML, edited as text). */
export function ContentField({ label, value, onChange, multiline, className }: PropertyFieldProps & { multiline: boolean }) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} className={className}>
      {multiline ? (
        <Textarea id={id} data-content-field value={value} onChange={(e) => onChange(e.target.value)} rows={4} className="max-h-72 min-h-20 font-mono text-[13px] md:text-[13px]" />
      ) : (
        <Input id={id} data-content-field value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      )}
    </FieldShell>
  )
}

/** One of a few values; "Default" removes the attribute. A value not in the list still shows. */
export function ChoiceField({ label, value, onChange, options, labels, className }: PropertyFieldProps & { options: readonly string[]; labels?: Record<string, string> }) {
  const id = useId()
  const all = value && !options.includes(value) ? [...options, value] : options
  return (
    <FieldShell id={id} label={label} className={className}>
      <NativeSelect
        id={id}
        size="sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Default"
        options={all.map((o) => ({ value: o, label: labels?.[o] ?? o }))}
      />
    </FieldShell>
  )
}

/** A colour: the brand's colour variables as swatches (they write `var(--name)`), then any value. */
export function ColorField({ label, value, onChange, colors, className }: PropertyFieldProps & { colors: readonly VariableOption[] }) {
  const id = useId()
  const resolved = colors.find((c) => varRef(c.name) === value.trim())?.value ?? value
  return (
    <FieldShell id={id} label={label} className={className}>
      {colors.length > 0 && (
        <div role="group" aria-label={`${label}: brand colours`} className="flex flex-wrap gap-1">
          {colors.map((c) => {
            const on = varRef(c.name) === value.trim()
            return (
              <button
                key={c.name}
                type="button"
                aria-label={c.name}
                aria-pressed={on}
                title={`${c.name}: ${c.value}`}
                onClick={() => onChange(on ? '' : varRef(c.name))}
                className={cn(
                  'size-6 border border-foreground/20 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  on && 'ring-2 ring-foreground ring-offset-1 ring-offset-background',
                )}
                style={{ background: c.value }}
              />
            )
          })}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <span aria-hidden className="size-8 shrink-0 border" style={{ background: resolved || undefined }} />
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Default" spellCheck={false} className={cn(inputClass, 'font-mono')} />
      </div>
    </FieldShell>
  )
}

/** A length or padding: free text, with the variables that suit it one click away. */
export function LengthField({ label, value, onChange, placeholder, options, className }: PropertyFieldProps & { options: readonly VariableOption[] }) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} className={className}>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck={false} className={cn(inputClass, 'font-mono')} />
      {options.length > 0 && (
        <div role="group" aria-label={`${label}: brand variables`} className="flex flex-wrap gap-1">
          {options.map((o) => {
            const on = varRef(o.name) === value.trim()
            return (
              <button
                key={o.name}
                type="button"
                aria-pressed={on}
                title={`var(--${o.name}): ${o.value}`}
                onClick={() => onChange(on ? '' : varRef(o.name))}
                className={cn(
                  'h-6 border px-1.5 font-mono text-[11px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  on ? 'border-foreground bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {o.name}
              </button>
            )
          })}
        </div>
      )}
    </FieldShell>
  )
}

/** An image: one of the workspace's (writes `asset:name`) or any URL. */
export function ImageField({
  label,
  value,
  onChange,
  assets,
  countdowns = [],
  goals = [],
  className,
}: PropertyFieldProps & {
  assets: readonly Pick<Asset, 'id' | 'name' | 'url'>[]
  /** Countdowns to a deadline are offered too: `countdown:slug`, drawn by the API at each open. */
  countdowns?: readonly Pick<Countdown, 'id' | 'name' | 'slug' | 'mode'>[]
  /** And goals: `goal:slug`, drawn the same way. */
  goals?: readonly Pick<Goal, 'id' | 'name' | 'slug'>[]
}) {
  const id = useId()
  const current = assets.find((a) => assetRef(a.name) === value)
  const timed = emailCountdowns(countdowns)
  const countdown = timed.find((c) => countdownRef(c.slug) === value)
  const goal = goals.find((g) => goalRef(g.slug) === value)
  const options = [
    ...assets.map((a) => ({ value: assetRef(a.name), label: a.name })),
    ...timed.map((c) => ({ value: countdownRef(c.slug), label: `Countdown: ${c.name}` })),
    ...goals.map((g) => ({ value: goalRef(g.slug), label: `Goal: ${g.name}` })),
  ]
  return (
    <FieldShell id={id} label={label} className={className}>
      <div className="flex items-center gap-1.5">
        <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden border bg-muted">
          {current && <img src={current.url} alt="" className="max-h-full max-w-full object-contain" />}
          {countdown && <Timer className="size-4" aria-hidden />}
          {goal && <Gauge className="size-4" aria-hidden />}
        </span>
        <NativeSelect
          size="sm"
          aria-label={`${label}: client image`}
          className="min-w-0 flex-1"
          value={current || countdown || goal ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={options.length ? 'Client images' : 'No images for this client'}
          options={options}
        />
      </div>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://, asset:name, countdown:slug or goal:slug" spellCheck={false} className={cn(inputClass, 'font-mono')} />
    </FieldShell>
  )
}

/** A block of the workspace, by slug. */
export function BlockField({ label, value, onChange, blocks, className }: PropertyFieldProps & { blocks: readonly Pick<Block, 'id' | 'name' | 'slug'>[] }) {
  const id = useId()
  const known = blocks.some((b) => b.slug === value)
  return (
    <FieldShell id={id} label={label} className={className}>
      <NativeSelect
        id={id}
        size="sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Choose a block"
        options={[...blocks.map((b) => ({ value: b.slug, label: b.name })), ...(value && !known ? [{ value, label: `${value} (not a block of this client)` }] : [])]}
      />
    </FieldShell>
  )
}
