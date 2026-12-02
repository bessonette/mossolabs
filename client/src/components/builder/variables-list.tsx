import { CopyButton } from '@/components/copy-button'
import type { Variables } from '@/lib/mjml'
import { cn } from '@/lib/utils'

const isColor = (v: string) => /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)

export interface VariablesListProps {
  /** As `toVariables(resolveSettings(…))` gives them: names without the leading `--`. */
  variables: Variables
  className?: string
}

/** The `var(--…)` a developer can write in MJML attributes and CSS, with their current values. */
export function VariablesList({ variables, className }: VariablesListProps) {
  const entries = Object.entries(variables)
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <p className="text-sm text-muted-foreground">
        Write these in any MJML attribute or in the CSS. They are replaced by their values before the email is compiled.
        The brand style also adds the classes <code className="font-mono">h1</code>, <code className="font-mono">h2</code>,{' '}
        <code className="font-mono">h3</code>, <code className="font-mono">muted</code>, <code className="font-mono">surface</code> and{' '}
        <code className="font-mono">primary</code> for <code className="font-mono">mj-class</code>.
      </p>
      <ul className="divide-y border">
        {entries.map(([name, value]) => (
          <li key={name} className="flex items-center gap-3 px-3 py-1.5">
            <code className="min-w-0 flex-1 truncate font-mono text-sm">var(--{name})</code>
            {isColor(value) && (
              // The workspace's own colour, not app styling.
              <span aria-hidden className="size-4 shrink-0 border" style={{ backgroundColor: value }} />
            )}
            <span className="max-w-[45%] truncate font-mono text-xs text-muted-foreground" title={value}>
              {value}
            </span>
            <CopyButton value={`var(--${name})`} variant="ghost" size="icon-xs" srLabel={`Copy var(--${name})`} />
          </li>
        ))}
      </ul>
    </div>
  )
}
