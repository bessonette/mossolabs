import { useEffect, useId, useRef } from 'react'
import { Plus, X } from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { plural } from '@/lib/format'
import { MAX_EMAIL_VARIABLES, unsetVariables, variableProblem, type EmailVariable, type Variables, type VariableUse } from '@/lib/mjml'
import { cn } from '@/lib/utils'

export interface TemplateVariablesProps {
  /** The email's own variables, as edited (a row being typed may have no name yet). */
  variables: readonly EmailVariable[]
  onChange: (variables: EmailVariable[]) => void
  /** What the email and the blocks it includes ask for: `variableUses(mjml, blocks)`. */
  uses: readonly VariableUse[]
  /** The brand's and overlay's variables: an email variable of the same name overrides one. */
  styleVariables: Variables
  /** The API's message for a row's field, after a refused save. */
  error?: (index: number, field: 'name' | 'value') => string | undefined
  className?: string
}

const listOf = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] ?? '')

/** Where a variable is used, in words: "Used twice here and by block cta". */
function usage(use: VariableUse | undefined): string {
  if (!use) return 'Not used yet'
  const parts = [
    use.inEmail ? `${use.inEmail === 1 ? 'once' : `${use.inEmail} times`} in this email` : '',
    use.blocks.length ? `by ${plural(use.blocks.length, 'block')} ${listOf(use.blocks)}` : '',
  ].filter(Boolean)
  return `Used ${parts.join(' and ')}`
}

/**
 * An email's own variables: a value set once (a CTA link) and written as `var(--name)` wherever
 * it is needed, in the email and in the blocks it includes. They win over the brand style's and
 * the overlay's. Below the rows: what the email or a block asks for that nothing sets yet.
 */
export function TemplateVariables({ variables, onChange, uses, styleVariables, error, className }: TemplateVariablesProps) {
  const id = useId()
  const focus = useRef<{ index: number; field: 'name' | 'value' } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const unset = unsetVariables(uses, variables, styleVariables)
  const byName = new Map(uses.map((u) => [u.name, u]))
  const full = variables.length >= MAX_EMAIL_VARIABLES

  useEffect(() => {
    const f = focus.current
    if (!f) return
    focus.current = null
    root.current?.querySelector<HTMLInputElement>(`[data-row="${f.index}"][data-field="${f.field}"]`)?.focus()
  })

  const set = (index: number, patch: Partial<EmailVariable>) => onChange(variables.map((v, i) => (i === index ? { ...v, ...patch } : v)))
  const add = (name = '') => {
    focus.current = { index: variables.length, field: name ? 'value' : 'name' }
    onChange([...variables, { name, value: '' }])
  }

  return (
    <div ref={root} className={cn('flex flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 id={`${id}-title`} className="font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">
          Variables
        </h3>
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          Set a value once and write <code className="font-mono text-xs">var(--name)</code> where it goes, here or in a block.
        </p>
        <Button variant="outline" size="xs" onClick={() => add()} disabled={full}>
          <Plus />
          Add variable
        </Button>
      </div>

      {variables.length > 0 && (
        <ul aria-labelledby={`${id}-title`} className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
          {variables.map((v, i) => {
            const problem = variableProblem(v, i, variables)
            const nameError = problem.name ?? error?.(i, 'name')
            const valueError = problem.value ?? error?.(i, 'value')
            const overrides = v.name in styleVariables
            return (
              <li key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,5fr)_auto] items-start gap-x-2 gap-y-0.5">
                <div className="relative">
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2 flex items-center font-mono text-xs text-muted-foreground">
                    --
                  </span>
                  <Input
                    data-row={i}
                    data-field="name"
                    aria-label={`Variable ${i + 1} name`}
                    aria-invalid={!!nameError}
                    value={v.name}
                    maxLength={40}
                    placeholder="cta-url"
                    spellCheck={false}
                    autoCapitalize="off"
                    onChange={(e) => set(i, { name: e.target.value.toLowerCase().replace(/[\s_]+/g, '-') })}
                    className="h-8 pl-6 font-mono text-xs"
                  />
                </div>
                <Input
                  data-row={i}
                  data-field="value"
                  aria-label={v.name ? `Value of ${v.name}` : `Variable ${i + 1} value`}
                  aria-invalid={!!valueError}
                  value={v.value}
                  maxLength={2000}
                  placeholder="https://…"
                  spellCheck={false}
                  onChange={(e) => set(i, { value: e.target.value })}
                  className="h-8 font-mono text-xs"
                />
                <div className="flex items-center">
                  <CopyButton
                    value={`var(--${v.name})`}
                    variant="ghost"
                    size="icon-sm"
                    srLabel={`Copy var(--${v.name})`}
                    title={`Copy var(--${v.name})`}
                    disabled={!v.name || !!problem.name}
                  />
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${v.name || `variable ${i + 1}`}`} onClick={() => onChange(variables.filter((_, n) => n !== i))}>
                    <X />
                  </Button>
                </div>
                <p className={cn('col-span-3 text-xs', nameError || valueError ? 'text-destructive' : 'text-muted-foreground')}>
                  {nameError ?? valueError ?? (v.name ? `${usage(byName.get(v.name))}${overrides ? '. Overrides the style’s value' : ''}.` : '')}
                </p>
              </li>
            )
          })}
        </ul>
      )}

      {unset.length > 0 && (
        <ul aria-label="Variables to set" className="flex flex-col gap-1">
          {unset.map((u) => (
            <li key={u.name} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <code className="font-mono text-xs text-destructive">var(--{u.name})</code>
              <span className="text-muted-foreground">
                is not set. {usage(u)}.
              </span>
              <Button variant="outline" size="xs" onClick={() => add(u.name)} disabled={full}>
                Set {u.name}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
