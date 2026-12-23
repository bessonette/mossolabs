import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { BillingOverview } from '@/components/billing/billing-overview'
import { MeteredUsage } from '@/components/billing/metered-usage'
import { PlanPicker } from '@/components/billing/plan-picker'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader, Spinner } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useBilling, useCheckout, usePortal, useRefreshBilling, type CheckoutBody } from '@/hooks/useBilling'
import type { BillingInterval } from '@/lib/constants'
import { errorMessage } from '@/lib/errors'
import { requireOwner } from '@/lib/route-guards'

/** After Stripe Checkout, its webhook may land a little after the browser: poll this often, this long. */
const POLL_MS = 2_000
const POLL_FOR_MS = 10_000

export const Route = createFileRoute('/a/$agency/billing')({
  // Stripe sends the browser back here with `?checkout=done` after a payment.
  validateSearch: z.object({ checkout: z.literal('done').optional().catch(undefined) }),
  loader: ({ context, params }) => requireOwner(context.queryClient, params.agency),
  component: BillingPage,
})

function BillingPage() {
  const { agency: slug } = Route.useParams()
  const { checkout: returned } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [polling, setPolling] = useState(returned === 'done')
  const checkout = useCheckout(slug)
  const portal = usePortal(slug)
  const refresh = useRefreshBilling(slug)
  const [interval, setInterval] = useState<BillingInterval>('month')
  // Waiting for Stripe's webhook: until the subscription shows, or POLL_FOR_MS have passed.
  const [confirmed, setConfirmed] = useState(false)
  const waiting = polling && !confirmed
  const { data: billing, isPending, error } = useBilling(slug, { refetchInterval: waiting ? POLL_MS : false })
  if (polling && !confirmed && billing?.has_subscription) setConfirmed(true)

  // Back from Stripe: say so once (the id dedupes StrictMode's second run), give up polling after
  // POLL_FOR_MS, then drop `?checkout` so a reload doesn't say it again.
  useEffect(() => {
    if (returned !== 'done') return
    toast.success('Payment received. The plan starts as soon as Stripe confirms it.', { id: 'checkout-done' })
    const timer = window.setTimeout(() => setPolling(false), POLL_FOR_MS)
    return () => window.clearTimeout(timer)
  }, [returned])
  useEffect(() => {
    if (returned !== 'done' || waiting) return
    void refresh() // the agency's summary too, so the banner catches up
    void navigate({ search: {}, replace: true })
  }, [returned, waiting, refresh, navigate])

  const go = (url: string) => window.location.assign(url)
  const showPicker = !!billing && !billing.has_subscription && billing.status !== 'comped'

  return (
    <PageContainer width="wide">
      <PageHeader title="Billing" description="The agency’s plan, what it uses and paying for it. Only owners see this page." />
      {isPending ? (
        <PageLoader />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : (
        <div className="flex flex-col gap-10">
          {waiting && (
            <Alert role="status">
              <Spinner />
              <AlertTitle>Waiting for Stripe to confirm the payment…</AlertTitle>
              <AlertDescription>This usually takes a few seconds.</AlertDescription>
            </Alert>
          )}
          <BillingOverview
            billing={billing}
            primary={!showPicker}
            isManaging={portal.isPending || portal.isSuccess}
            onManage={() => portal.mutate(undefined, { onSuccess: ({ url }) => go(url), onError: (e) => toast.error(errorMessage(e)) })}
          />
          {billing.metered.map((meter) => (
            <MeteredUsage
              key={meter.meter}
              meter={meter}
              status={billing.status}
              currency={billing.currency}
              history={billing.usage_invoices.filter((h) => h.meter === meter.meter)}
            />
          ))}
          {showPicker && (
            <section>
              <SectionHeader
                title="Choose a plan"
                description={
                  billing.status === 'trial'
                    ? 'Pick one now or before the trial ends. Paying ends the trial at once.'
                    : 'Pick a plan to edit again. Everything the agency made is still here.'
                }
              />
              <PlanPicker
                plans={billing.plans}
                usage={billing.usage}
                currency={billing.currency}
                interval={interval}
                onIntervalChange={setInterval}
                pendingPlan={checkout.isPending || checkout.isSuccess ? checkout.variables?.plan : null}
                error={checkout.error}
                onChoose={(plan, i) =>
                  checkout.mutate({ plan: plan as CheckoutBody['plan'], interval: i }, { onSuccess: ({ url }) => go(url) })
                }
              />
            </section>
          )}
        </div>
      )}
    </PageContainer>
  )
}
