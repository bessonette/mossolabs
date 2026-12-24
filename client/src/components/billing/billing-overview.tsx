import { ExternalLink } from 'lucide-react'
import { Spinner } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { UsageMeter } from './usage-meter'
import type { Billing } from '@/lib/api-client/types'
import { billingStatusText } from '@/lib/billing'
import { cn } from '@/lib/utils'

export interface BillingOverviewProps {
  billing: Billing
  /** Open Stripe's portal. The button shows only when the agency is a Stripe customer. */
  onManage?: () => void
  isManaging?: boolean
  /** Make "Manage billing" the screen's one brand button (when no plan picker is on screen). */
  primary?: boolean
  /** For stories and tests; defaults to the clock. */
  now?: Date
  className?: string
}

/**
 * The billing page's first card: plan name and status, what happens next, usage against the
 * plan's limits, and "Manage billing" (Stripe's portal) once the agency is a Stripe customer.
 */
export function BillingOverview({ billing, onManage, isManaging, primary, now, className }: BillingOverviewProps) {
  const lapsed = billing.status === 'lapsed'
  const [lead, ...rest] = billingStatusText(billing, now)
  return (
    <Card className={cn('gap-0 py-0', className)}>
      <CardContent className="flex flex-col gap-3 py-6">
        <span className="font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">Current plan</span>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-serif text-3xl leading-none">{billing.plan_name ?? 'No plan'}</h2>
          <StatusBadge kind="billing" value={billing.status} />
        </div>
        <div className="max-w-2xl text-sm">
          <p>{lead}</p>
          {rest.map((line) => (
            <p key={line} className="text-muted-foreground">
              {line}
            </p>
          ))}
        </div>
      </CardContent>
      <Separator />
      <CardContent className="grid gap-6 py-6 sm:grid-cols-3">
        <UsageMeter noun="workspaces" used={billing.usage.workspaces.used} limit={lapsed ? undefined : billing.usage.workspaces.limit} />
        <UsageMeter noun="members" used={billing.usage.members.used} limit={lapsed ? undefined : billing.usage.members.limit} />
        {/* Past the limit sign-ups are kept but held back (the client's Sign-ups page says so). */}
        <UsageMeter noun="submissions" used={billing.usage.submissions.used} limit={lapsed ? undefined : billing.usage.submissions.limit} />
      </CardContent>
      {billing.has_customer && onManage && (
        <>
          <Separator />
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <p className="text-sm text-muted-foreground">Card, invoices, plan changes and cancelling are on Stripe’s pages.</p>
            <Button variant={primary ? 'brand' : 'outline'} onClick={onManage} disabled={isManaging}>
              {isManaging ? <Spinner /> : <ExternalLink />}
              Manage billing
            </Button>
          </CardContent>
        </>
      )}
    </Card>
  )
}
