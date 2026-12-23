import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import type { Billing, MeteredUsage as Metered, UsageMonth } from '@/lib/api-client/types'
import { fmtPeriod, fmtPrice, meteredText } from '@/lib/billing'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface MeteredUsageProps {
  meter: Metered
  status: Billing['status']
  currency: string
  /** Months that went over, newest first. */
  history: readonly UsageMonth[]
  className?: string
}

const OWNER_STATUS: Record<UsageMonth['status'], string> = {
  review: 'Under review',
  invoiced: 'Invoiced',
  waived: 'Not charged',
}

/**
 * A metered allowance this month (UTC): what was used against what the plan includes, what
 * any overage costs and when it is billed, then the past months that went over.
 */
export function MeteredUsage({ meter, status, currency, history, className }: MeteredUsageProps) {
  const noun = meter.name.toLowerCase()
  const limited = meter.included !== null && meter.included > 0
  // On a subscription the bar is what counts toward the allowance (not the trial's part).
  const counted = meter.billed ? meter.billable : meter.used
  const share = limited ? Math.min(1, counted / meter.included!) : 0
  const over = meter.overage > 0
  const [lead, ...rest] = meteredText(meter, status, currency)

  return (
    <Card className={cn('gap-0 py-0', className)}>
      <CardContent className="flex flex-col gap-3 py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <span className="font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">
            {meter.name} in {fmtPeriod(meter.period)}
          </span>
          <span className="text-sm tabular-nums">
            {meter.included === null ? `${fmtNum(meter.used)} ${noun}` : `${fmtNum(counted)} of ${fmtNum(meter.included)} included`}
          </span>
        </div>
        {limited && (
          <div
            role="meter"
            aria-label={`${meter.name} this month`}
            aria-valuemin={0}
            aria-valuemax={meter.included!}
            aria-valuenow={Math.min(counted, meter.included!)}
            aria-valuetext={`${fmtNum(counted)} of ${fmtNum(meter.included!)} ${noun}${over ? `, ${fmtNum(meter.overage)} over` : ''}`}
            className="h-1.5 w-full overflow-hidden bg-muted"
          >
            {/* Over the allowance is not an error: it is billed, nothing stops. Ink, not red. */}
            <div className="h-full bg-foreground" style={{ width: `${share * 100}%` }} />
          </div>
        )}
        <div className="max-w-2xl text-sm">
          <p>{lead}</p>
          {rest.map((line) => (
            <p key={line} className="text-muted-foreground">
              {line}
            </p>
          ))}
          <p className="mt-2 text-muted-foreground">
            A view is one of your pop-ups shown on a client’s site, counted once per visitor and pop-up a day.
          </p>
        </div>
      </CardContent>
      {history.length > 0 && (
        <>
          <Separator />
          <CardContent className="py-4">
            <table className="w-full text-sm tabular-nums">
              <caption className="pb-2 text-left font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">Months over the allowance</caption>
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th scope="col" className="py-1.5 pr-3 font-normal">Month</th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">Used</th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">Over</th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">Amount</th>
                  <th scope="col" className="py-1.5 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-t">
                    <th scope="row" className="py-1.5 pr-3 text-left font-normal">{fmtPeriod(h.period)}</th>
                    <td className="py-1.5 pr-3 text-right">{fmtNum(h.used)}</td>
                    <td className="py-1.5 pr-3 text-right">{fmtNum(h.overage)}</td>
                    <td className="py-1.5 pr-3 text-right">{h.status === 'waived' ? '—' : fmtPrice(h.amount, h.currency)}</td>
                    <td className="py-1.5">{OWNER_STATUS[h.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </>
      )}
    </Card>
  )
}
