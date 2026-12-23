import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { tagUrl, UTM_KEYS, type Utm, type UtmKey } from '@/lib/mjml'
import { cn } from '@/lib/utils'

export interface TemplateUtmProps {
  utm: Utm
  onChange: (utm: Utm) => void
  /** The API's message for a field, after a refused save. */
  error?: (key: UtmKey) => string | undefined
  className?: string
}

const LABELS: Record<UtmKey, string> = { source: 'Source', medium: 'Medium', campaign: 'Campaign', term: 'Term', content: 'Content' }
const PLACEHOLDERS: Record<UtmKey, string> = { source: 'newsletter', medium: 'email', campaign: 'winter-roast', term: '', content: '' }

/**
 * Campaign tracking for an email: utm_ parameters added to every http(s) link when it is
 * previewed, exported or rendered. A link that already carries one keeps its own. The line
 * underneath shows what a link becomes.
 */
export function TemplateUtm({ utm, onChange, error, className }: TemplateUtmProps) {
  const id = useId()
  const example = tagUrl('https://example.com/page', utm)
  const tagged = example !== 'https://example.com/page'
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">Campaign tracking</h3>
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          {tagged ? (
            <>
              Every link gets <code className="font-mono text-xs break-all text-foreground">{example.slice(example.indexOf('?'))}</code>
            </>
          ) : (
            'Fill any of these and every link in the email gets them as utm_ parameters.'
          )}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-2 md:grid-cols-5">
        {UTM_KEYS.map((key) => {
          const message = error?.(key) ?? (/[<>"]/.test(utm[key] ?? '') ? 'No <, > or double quote.' : undefined)
          return (
            <div key={key} className="flex min-w-0 flex-col gap-1">
              <Label htmlFor={`${id}-${key}`} className="text-xs">
                {LABELS[key]}
              </Label>
              <Input
                id={`${id}-${key}`}
                value={utm[key] ?? ''}
                maxLength={120}
                placeholder={PLACEHOLDERS[key]}
                spellCheck={false}
                autoCapitalize="off"
                aria-invalid={!!message}
                onChange={(e) => onChange({ ...utm, [key]: e.target.value })}
                className="h-8 font-mono text-xs"
              />
              {message && <p className="text-xs text-destructive">{message}</p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
