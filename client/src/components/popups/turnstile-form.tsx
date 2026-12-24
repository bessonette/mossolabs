import { ShieldCheck, ShieldOff } from 'lucide-react'
import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { isApiError } from '@/lib/api'
import { revalidateLogic, useAppForm } from '@/lib/form'

const KEY = /^[A-Za-z0-9_-]+$/

const schema = z.object({
  site_key: z.string().trim().min(1, 'Paste the site key.').max(100).regex(KEY, 'That is not a site key. Copy it again from the widget in Cloudflare.'),
  secret: z.string().trim().min(1, 'Paste the secret key.').max(200).regex(KEY, 'That is not a secret key. Copy it again from the widget in Cloudflare.'),
})

export interface TurnstileFormProps {
  /** The site key in use, or null when the check is off. */
  siteKey: string | null
  onSubmit: (body: { site_key: string; secret: string }) => void
  onRemove: () => void
  error?: unknown
  isPending?: boolean
  isRemoving?: boolean
}

/**
 * Cloudflare Turnstile on a client's sign-up forms, with the client's own widget: its site key
 * and secret key. The secret is write-only: once saved it is never shown again.
 */
export function TurnstileForm({ siteKey, onSubmit, onRemove, error, isPending, isRemoving }: TurnstileFormProps) {
  const form = useAppForm({
    defaultValues: { site_key: '', secret: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ site_key: value.site_key.trim(), secret: value.secret.trim() }),
  })
  const fieldError = (name: string) => (isApiError(error) ? error.fieldError(name) : undefined)
  const onFields = !!fieldError('site_key') || !!fieldError('secret')

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border px-3 py-2">
        {siteKey ? (
          <p className="flex items-center gap-2 text-sm">
            <ShieldCheck className="size-4 shrink-0" aria-hidden />
            <span>
              On, with site key <code className="font-mono text-xs break-all">{siteKey}</code>.
            </span>
          </p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ShieldOff className="size-4 shrink-0" aria-hidden />
            Off. Forms still have rate limits, a hidden field for bots and a signed token.
          </p>
        )}
        {siteKey && (
          <Button variant="outline" size="sm" onClick={onRemove} disabled={isRemoving}>
            {isRemoving ? 'Turning off…' : 'Turn off'}
          </Button>
        )}
      </div>

      <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-muted-foreground">
        <li>In the client’s Cloudflare account, add a Turnstile widget in Managed mode for the domains above.</li>
        <li>Paste the widget’s site key and secret key here. Both must come from the same widget.</li>
        <li>
          If the site sets a Content Security Policy, allow <code className="font-mono text-xs whitespace-nowrap">https://challenges.cloudflare.com</code> in{' '}
          <code className="font-mono text-xs whitespace-nowrap">script-src</code> and <code className="font-mono text-xs whitespace-nowrap">frame-src</code>.
        </li>
        <li>Send a test sign-up on the site. Live pop-ups use the check from their next showing, without a publish.</li>
      </ol>

      <form
        noValidate
        aria-busy={isPending}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        {!!error && !onFields && <ErrorAlert compact error={error} />}
        <form.AppField name="site_key">
          {(f) => <f.TextField label="Site key" autoComplete="off" spellCheck={false} className="font-mono text-sm" serverError={fieldError('site_key')} />}
        </form.AppField>
        <form.AppField name="secret">
          {(f) => (
            <f.TextField
              label="Secret key"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              className="font-mono text-sm"
              description={siteKey ? 'The saved secret is never shown. Paste both keys to replace them.' : 'Checked with Cloudflare, then stored encrypted. It is never shown again.'}
              serverError={fieldError('secret')}
            />
          )}
        </form.AppField>
        <div>
          <form.AppForm>
            <form.SubmitButton isPending={isPending} pendingLabel="Checking with Cloudflare…">
              {siteKey ? 'Replace keys' : 'Turn on'}
            </form.SubmitButton>
          </form.AppForm>
        </div>
      </form>
    </div>
  )
}
