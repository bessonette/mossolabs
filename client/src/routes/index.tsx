import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { PAGE_GUTTER } from '@/components/page-container'
import { Button } from '@/components/ui/button'
import { HOME_PATH } from '@/hooks/useAuth'
import { getAuthToken } from '@/lib/api'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/')({
  // Signed in: the app's home is your agencies (HOME_PATH). Guests get the landing below.
  beforeLoad: () => {
    if (getAuthToken()) throw redirect({ to: HOME_PATH })
  },
  component: Landing,
})

const SAMPLE = `<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text>Hello</mj-text>
        <mj-button>Read more</mj-button>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`

const POINTS = [
  { title: 'Write MJML', body: 'Edit the source and see the rendered email beside it as you type.' },
  { title: 'Reuse blocks', body: 'Save a header, a footer or a product row once. Use it in every template.' },
  { title: 'Style with tools', body: 'Set type, colour and spacing per client, then apply them across a template.' },
]

const LABEL = 'font-mono text-xs tracking-[0.12em] uppercase'

/** Guest landing, after the brand guide's "06 Application" artboard. Its copy and layout are placeholders. */
function Landing() {
  return (
    <div className={cn(PAGE_GUTTER, 'py-16 lg:py-24')}>
      <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
        <div>
          <p className={cn(LABEL, 'text-muted-foreground')}>Mosso Email · working name</p>
          <h1 className="mt-5 font-serif text-6xl leading-[1.05] text-balance sm:text-7xl xl:text-[5.5rem]">
            Email, <em>più mosso.</em>
          </h1>
          <p className="mt-6 max-w-md text-xl leading-snug text-muted-foreground">
            An email builder for marketing agencies, built on MJML.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Button asChild variant="brand" size="lg" className="h-12 px-6 text-base font-semibold">
              <Link to="/login">Log in</Link>
            </Button>
            <span className="text-sm text-muted-foreground">Accounts are by invite for now.</span>
          </div>
        </div>

        {/* The code pane stays ink in both themes, like an editor. Decorative: the h1 says what this is. */}
        <div aria-hidden className="grid border border-foreground sm:grid-cols-[minmax(0,9fr)_minmax(0,5fr)] dark:border-border">
          <div className="min-h-80 overflow-x-auto bg-[#16171a] p-6 text-[#f6f6f3] sm:min-h-[26rem]">
            <div className={cn(LABEL, 'text-[#b4b7be]')}>welcome.mjml</div>
            <pre className="mt-4 font-mono text-sm leading-relaxed">{SAMPLE}</pre>
          </div>
          <div className="flex flex-col bg-background p-6">
            <div className={cn(LABEL, 'text-muted-foreground')}>Preview</div>
            <div className="mt-4 flex-1 border bg-white p-6 text-[#16171a]">
              <div className="text-xl">Hello</div>
              <div className="mt-5 inline-block bg-[#16171a] px-4 py-3 text-sm font-semibold text-[#f6f6f3]">Read more</div>
            </div>
          </div>
        </div>
      </div>

      <dl className="mt-20 grid gap-x-12 gap-y-8 border-t pt-10 md:grid-cols-3">
        {POINTS.map((p) => (
          <div key={p.title}>
            <dt className="font-serif text-2xl">{p.title}</dt>
            <dd className="mt-2 text-muted-foreground">{p.body}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
