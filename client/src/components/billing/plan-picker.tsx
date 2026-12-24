import { Check } from 'lucide-react'
import { ErrorAlert, Spinner } from '@/components/query-state'
import { Segmented } from '@/components/segmented'
import { Button } from '@/components/ui/button'
import type { Billing, BillingPlan } from '@/lib/api-client/types'
import { fmtLimit, fmtPricePer } from '@/lib/billing'
import { BILLING_INTERVAL_LABELS, BILLING_INTERVALS, RECOMMENDED_PLAN, toOptions, type BillingInterval } from '@/lib/constants'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface PlanPickerProps {
  plans: readonly BillingPlan[]
  /** What the agency has now, to say why a plan that is too small can't be chosen. */
  usage: Billing['usage']
  currency?: string
  interval: BillingInterval
  onIntervalChange: (interval: BillingInterval) => void
  onChoose: (plan: BillingPlan['key'], interval: BillingInterval) => void
  /** The plan whose checkout is being opened: its button spins, every button waits. */
  pendingPlan?: string | null
  /** The checkout's error (the server's 422 on `plan`). */
  error?: unknown
  /** The plan that gets the screen's one brand button. */
  recommended?: string
  className?: string
}

/** Why a plan can't hold the agency: "Allows 1 person; the agency has 4." */
function tooSmall(plan: BillingPlan, usage: Billing['usage']): string {
  const over = (['workspaces', 'members'] as const).find((k) => {
    const limit = plan.limits[k]
    return limit !== null && usage[k].used > limit
  })
  if (!over) return 'Holds less than the agency has now.'
  const used = usage[over].used
  const has = over === 'members' ? plural(used, 'person', 'people') : plural(used, 'client')
  return `Allows ${fmtLimit(plan.limits[over], over).toLowerCase()}; the agency has ${has}.`
}

/** Months a yearly price saves over twelve monthly ones (Solo: $190 against $228 → 2). */
const monthsFree = (plans: readonly BillingPlan[]): number => {
  const p = plans.find((x) => x.prices)?.prices
  return p ? Math.round(12 - p.year / p.month) : 0
}

/**
 * The plans on offer, for an agency with no subscription: monthly or yearly, a card per plan with
 * its price, limits and summary. A plan that holds less than the agency has is disabled with the
 * reason; a plan with no price (Scale) is arranged with us. The recommended plan's button is the
 * screen's one brand button.
 */
export function PlanPicker({
  plans,
  usage,
  currency,
  interval,
  onIntervalChange,
  onChoose,
  pendingPlan,
  error,
  recommended = RECOMMENDED_PLAN,
  className,
}: PlanPickerProps) {
  const free = monthsFree(plans)
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Billing period" size="default" value={interval} onChange={onIntervalChange} options={toOptions(BILLING_INTERVALS, BILLING_INTERVAL_LABELS)} />
        {free > 0 && <span className="text-sm text-muted-foreground">Yearly costs {plural(free, 'month')} less.</span>}
      </div>
      {!!error && <ErrorAlert compact error={error} />}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const pending = pendingPlan === plan.key
          const reasonId = `plan-${plan.key}-reason`
          return (
            <li
              key={plan.key}
              className={cn('flex flex-col gap-4 border bg-card p-5', plan.key === recommended && 'border-foreground')}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-medium">{plan.name}</h3>
                {plan.key === recommended && (
                  <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase">Recommended</span>
                )}
              </div>
              <p className="text-2xl font-medium tabular-nums">
                {plan.prices ? fmtPricePer(plan.prices[interval], interval, currency) : 'Arranged with us'}
              </p>
              <p className="text-sm text-muted-foreground">{plan.summary}</p>
              <ul className="flex flex-col gap-1.5 text-sm">
                {(['workspaces', 'members', 'submissions'] as const).map((k) => (
                  <li key={k} className="flex items-center gap-2">
                    <Check className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    {fmtLimit(plan.limits[k], k)}
                  </li>
                ))}
              </ul>
              <div className="mt-auto flex flex-col gap-2 pt-2">
                {!plan.prices ? (
                  <p className="text-sm font-medium">Contact us</p>
                ) : (
                  <>
                    <Button
                      variant={plan.key === recommended ? 'brand' : 'outline'}
                      disabled={!plan.fits || !!pendingPlan}
                      aria-describedby={!plan.fits ? reasonId : undefined}
                      onClick={() => onChoose(plan.key, interval)}
                    >
                      {pending && <Spinner />}
                      {pending ? 'Opening Stripe…' : `Choose ${plan.name}`}
                    </Button>
                    {!plan.fits && (
                      <p id={reasonId} className="text-sm text-muted-foreground">
                        {tooSmall(plan, usage)}
                      </p>
                    )}
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="text-sm text-muted-foreground">
        You pay on Stripe’s page; we never see the card. The plan starts at once and renews each {interval} until you cancel.
      </p>
    </div>
  )
}
