import { useState } from 'react'
import { Table2, BarChart3 } from 'lucide-react'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import type { PopupStats } from '@/lib/api-client/types'
import { fmtNum } from '@/lib/format'
import { clickRate } from '@/lib/popups/publishing'
import { cn } from '@/lib/utils'

const STATS_RANGES = [7, 30, 90] as const
export type StatsRange = (typeof STATS_RANGES)[number]

const RANGE_OPTIONS = STATS_RANGES.map((d) => ({ value: String(d), label: `Last ${d} days` }))

/** "Dec 20" for a `Y-m-d` day, read as UTC (the server counts UTC days). */
const fmtDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** The top of the axis: the next 1, 2 or 5 × 10ⁿ at or above the busiest day. */
const niceMax = (n: number) => {
  if (n <= 5) return 5
  const step = 10 ** Math.floor(Math.log10(n))
  return [1, 2, 5, 10].map((m) => m * step).find((v) => v >= n) ?? n
}

export interface PopupStatsPanelProps {
  stats?: PopupStats
  days: StatsRange
  onDaysChange: (days: StatsRange) => void
  isPending?: boolean
  error?: unknown
  /** The pop-up has a sign-up form: show its sign-ups (also shown whenever there are some). */
  hasForm?: boolean
}

/** A published pop-up's views, clicks and closes on the client's site, by day, and its form's sign-ups. */
export function PopupStatsPanel({ stats, days, onDaysChange, isPending, error, hasForm }: PopupStatsPanelProps) {
  const [asTable, setAsTable] = useState(false)
  const signups = Boolean(hasForm || (stats && stats.totals.submits > 0))

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <NativeSelect size="sm" aria-label="Range" className="w-40" value={String(days)} onChange={(e) => onDaysChange(Number(e.target.value) as StatsRange)} options={RANGE_OPTIONS} />
        <Button variant="ghost" size="sm" onClick={() => setAsTable((t) => !t)} aria-pressed={asTable}>
          {asTable ? <BarChart3 /> : <Table2 />}
          {asTable ? 'Show chart' : 'Show table'}
        </Button>
      </div>
      {error ? (
        <ErrorAlert error={error} />
      ) : isPending || !stats ? (
        <PageLoader />
      ) : (
        <>
          <dl className={cn('grid grid-cols-2 gap-px border bg-border', signups ? 'sm:grid-cols-3' : 'sm:grid-cols-4')}>
            <Figure label="Views" value={fmtNum(stats.totals.views)} />
            <Figure label="Clicks" value={fmtNum(stats.totals.clicks)} />
            <Figure label="Click rate" value={clickRate(stats.totals.views, stats.totals.clicks)} />
            <Figure label="Closes" value={fmtNum(stats.totals.closes)} />
            {signups && <Figure label="Sign-ups" value={fmtNum(stats.totals.submits)} />}
            {signups && <Figure label="Sign-up rate" value={clickRate(stats.totals.views, stats.totals.submits)} />}
          </dl>
          {asTable ? <DailyTable stats={stats} signups={signups} /> : <ViewsChart stats={stats} />}
          <p className="text-sm text-muted-foreground">
            Days in UTC. Counted from what visitors’ browsers report, so blockers can hide some. A view is one showing; the pop-up’s rules decide how often a visitor sees it.
            {signups && ' Sign-ups are counted by the server as they are stored: one per person a day.'}
          </p>
        </>
      )}
    </div>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 bg-background px-4 py-3">
      <dt className="font-mono text-xs tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="text-2xl font-medium tabular-nums">{value}</dd>
    </div>
  )
}

/** Views per day: one series, so no legend; the readout above names the day under the pointer. */
function ViewsChart({ stats }: { stats: PopupStats }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = niceMax(Math.max(0, ...stats.daily.map((d) => d.views)))
  const shown = hover === null ? null : stats.daily[hover]

  if (stats.totals.views === 0) {
    return (
      <div className="flex h-44 items-center justify-center border border-dashed px-6 text-center text-sm text-muted-foreground">
        No views in this range. They appear here once the pop-up is live on the client’s site.
      </div>
    )
  }

  return (
    <figure className="flex flex-col gap-2" aria-label={`Views per day, ${fmtDay(stats.from)} to ${fmtDay(stats.to)}`}>
      <div className="h-5 text-sm tabular-nums" aria-live="polite">
        {shown ? (
          <>
            <span className="font-medium">{fmtDay(shown.day)}</span>
            <span className="text-muted-foreground">
              {' '}
              · {fmtNum(shown.views)} views · {fmtNum(shown.clicks)} clicks · {clickRate(shown.views, shown.clicks)}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">Views per day. Point at a day for its numbers.</span>
        )}
      </div>
      <div className="flex gap-2">
        <div className="flex h-40 flex-col justify-between text-right font-mono text-xs text-muted-foreground tabular-nums" aria-hidden>
          <span className="-translate-y-1/2">{fmtNum(max)}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="relative flex h-40 flex-1 items-end border-b border-muted-foreground/40" onMouseLeave={() => setHover(null)}>
          {/* The top gridline, recessive. */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" />
          {stats.daily.map((d, i) => (
            // The hit target is the whole column; the bar inside it is the mark.
            <div key={d.day} className="flex h-full flex-1 items-end px-px" onMouseEnter={() => setHover(i)} aria-hidden>
              <div
                className={cn('w-full bg-chart-1 transition-opacity', hover !== null && hover !== i && 'opacity-40')}
                style={{ height: `${(d.views / max) * 100}%`, minHeight: d.views > 0 ? 2 : 0 }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-between pl-8 font-mono text-xs text-muted-foreground" aria-hidden>
        <span>{fmtDay(stats.from)}</span>
        <span>{fmtDay(stats.to)}</span>
      </div>
      {/* The same numbers for screen readers. */}
      <div className="sr-only">
        <DailyTable stats={stats} signups={stats.totals.submits > 0} />
      </div>
    </figure>
  )
}

function DailyTable({ stats, signups }: { stats: PopupStats; signups: boolean }) {
  return (
    <div className="max-h-72 overflow-auto border">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Views, clicks and closes{signups ? ', and sign-ups,' : ''} per day</caption>
        <thead className="sticky top-0 bg-muted text-left">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Day</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Views</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Clicks</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Click rate</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Closes</th>
            {signups && <th scope="col" className="px-3 py-2 text-right font-medium">Sign-ups</th>}
          </tr>
        </thead>
        <tbody>
          {[...stats.daily].reverse().map((d) => (
            <tr key={d.day} className="border-t">
              <th scope="row" className="px-3 py-1.5 text-left font-normal">{fmtDay(d.day)}</th>
              <td className="px-3 py-1.5 text-right">{fmtNum(d.views)}</td>
              <td className="px-3 py-1.5 text-right">{fmtNum(d.clicks)}</td>
              <td className="px-3 py-1.5 text-right">{clickRate(d.views, d.clicks)}</td>
              <td className="px-3 py-1.5 text-right">{fmtNum(d.closes)}</td>
              {signups && <td className="px-3 py-1.5 text-right">{fmtNum(d.submits)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
