import { z } from 'zod'
import { CopyButton } from '@/components/copy-button'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { badDomain, DOMAINS_MAX, embedSnippet, parseDomains } from '@/lib/popups/publishing'

const schema = z.object({
  domains: z.string().superRefine((text, ctx) => {
    const domains = parseDomains(text)
    const bad = badDomain(domains)
    if (bad) ctx.addIssue({ code: 'custom', message: `“${bad}” is not a domain. Write it as shop.example.com or *.example.com, without https:// or a path.` })
    else if (domains.length > DOMAINS_MAX) ctx.addIssue({ code: 'custom', message: `List at most ${DOMAINS_MAX} domains.` })
  }),
})

export interface WebsiteFormProps {
  embedKey: string
  embedUrl: string
  domains: string[]
  onSubmit: (body: { embed_domains: string[] }) => void
  error?: unknown
  isPending?: boolean
}

/** A client's website: the domains its pop-ups may load on, and the snippet to put there. */
export function WebsiteForm({ embedKey, embedUrl, domains, onSubmit, error, isPending }: WebsiteFormProps) {
  const form = useAppForm({
    defaultValues: { domains: domains.join('\n') },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit({ embed_domains: parseDomains(value.domains) }),
  })
  const serverError = isApiError(error)
    ? (error.fieldError('embed_domains') ?? Object.entries(error.errors).find(([k]) => k.startsWith('embed_domains.'))?.[1]?.[0])
    : undefined
  const snippet = embedSnippet(embedUrl, embedKey)

  return (
    <div className="flex flex-col gap-6">
      <form
        noValidate
        aria-busy={isPending}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        {!!error && !serverError && <ErrorAlert compact error={error} />}
        <form.AppField name="domains">
          {(f) => (
            <f.TextareaField
              label="Domains"
              description="One per line. Pop-ups load only on these. *.example.com covers example.com and every subdomain."
              placeholder={'example.com\n*.example.com'}
              rows={4}
              spellCheck={false}
              className="font-mono text-sm"
              serverError={serverError}
            />
          )}
        </form.AppField>
        <div>
          <form.AppForm>
            <form.SubmitButton isPending={isPending} pendingLabel="Saving…">
              Save domains
            </form.SubmitButton>
          </form.AppForm>
        </div>
      </form>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs tracking-wide text-muted-foreground uppercase">Snippet</span>
          <CopyButton value={snippet} label="Copy snippet" />
        </div>
        <pre className="overflow-x-auto border bg-muted px-3 py-2 font-mono text-xs whitespace-pre-wrap break-all">{snippet}</pre>
        <p className="text-sm text-muted-foreground">Add it once to every page of the site, before the closing body tag. Published pop-ups appear within a minute.</p>
      </div>
    </div>
  )
}
