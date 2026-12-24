// Pure helpers for showing an agency's plan: prices, limits, days left. No React, so they are unit
// tested (billing.test.ts) and shared by the billing page, the banner and the staff grants.
import type { Billing, Grant, MeteredUsage } from '@/lib/api-client/types'
import type { BillingInterval, GrantState } from '@/lib/constants'
import { fmtDate, fmtNum, plural } from '@/lib/format'

const DAY = 86_400_000

/** "$59" / "$590" / "$19.50": an amount in cents, whole units when it is whole. */
export function fmtPrice(cents: number, currency = 'usd'): string {
  const whole = cents % 100 === 0
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })
}

/** "$59 a month" / "$590 a year". */
export const fmtPricePer = (cents: number, interval: BillingInterval, currency?: string): string =>
  `${fmtPrice(cents, currency)} a ${interval}`

/**
 * Whole days from `now` until `endsAt`, rounded up (so 1 hour left is 1 day): 0 once it has passed.
 * Null when there is no end.
 */
export function daysLeft(endsAt: string | null | undefined, now: Date = new Date()): number | null {
  if (!endsAt) return null
  const ms = new Date(endsAt).getTime() - now.getTime()
  if (Number.isNaN(ms)) return null
  return Math.max(0, Math.ceil(ms / DAY))
}

/** "today" / "tomorrow" / "in 3 days", for a count from `daysLeft`. */
export const inDays = (days: number): string => (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`)

type Noun = 'workspaces' | 'members' | 'views' | 'submissions'
const NOUNS: Record<Noun, [string, string]> = {
  workspaces: ['client', 'clients'],
  members: ['person', 'people'],
  views: ['view a month', 'views a month'],
  submissions: ['sign-up a month', 'sign-ups a month'],
}

/** "10 clients" / "1 person" / "Unlimited people": a plan's limit for one thing. */
export function fmtLimit(limit: number | null | undefined, noun: Noun): string {
  const [one, many] = NOUNS[noun]
  return limit === null || limit === undefined ? `Unlimited ${many}` : plural(limit, one, many)
}

/** "3 of 10 clients" / "4 people" (no limit): what is used against a limit. */
export function fmtUsage(used: number, limit: number | null, noun: Noun): string {
  const [one, many] = NOUNS[noun]
  return limit === null ? plural(used, one, many) : `${fmtNum(used)} of ${plural(limit, one, many)}`
}

/** What the agency's plan is doing now, and what happens next: one or two sentences per status. */
export function billingStatusText(billing: Billing, now: Date = new Date()): string[] {
  const on = billing.ends_at ? fmtDate(billing.ends_at) : null
  switch (billing.status) {
    case 'trial': {
      const days = daysLeft(billing.ends_at, now)
      return [
        `The trial ends on ${on}${days !== null ? ` (${inDays(days)})` : ''}. It includes everything in ${billing.plan_name ?? 'the plan'}.`,
        'Choose a plan before then to keep editing.',
      ]
    }
    case 'active':
      return billing.cancelled
        ? [`Cancelled. The plan ends on ${on}, then the agency becomes read-only.`, 'Renew it under Manage billing to keep it.']
        : [
            `Renews automatically${billing.interval ? `, billed ${billing.interval === 'year' ? 'yearly' : 'monthly'}` : ''}.`,
            'To change or cancel the plan, use Manage billing.',
          ]
    case 'comped':
      return [`Comped by Mosso Labs${on ? ` until ${on}` : ''}. There is nothing to pay.`]
    case 'past_due':
      return ['Payment failed. Stripe is retrying; update the card to keep the plan.']
    case 'lapsed':
      return [
        'This agency has no active plan, so it is read-only. You can still open, export and delete.',
        'Choose a plan to edit again.',
      ]
  }
}

/** A grant is active, revoked by staff, or ended by itself (its `ends_at` passed). */
export const grantState = (grant: Pick<Grant, 'active' | 'revoked_at'>): GrantState =>
  grant.revoked_at ? 'revoked' : grant.active ? 'active' : 'ended'

/** "December 2026" for a `YYYY-MM` period (UTC). */
export const fmtPeriod = (period: string): string =>
  new Date(`${period}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "$2 per 1,000 views": the overage price. */
export const fmtOveragePrice = (m: Pick<MeteredUsage, 'unit_amount' | 'per' | 'name'>, currency?: string): string =>
  `${fmtPrice(m.unit_amount, currency)} per ${fmtNum(m.per)} ${m.name.toLowerCase()}`

/**
 * What the month means, in sentences: within the allowance, over it (and what that costs and
 * when), or not billed (a trial, a comped plan, no plan).
 */
export function meteredText(m: MeteredUsage, status: Billing['status'], currency?: string): string[] {
  const noun = m.name.toLowerCase()
  const end = fmtDate(m.to)
  if (m.included === null) return [`Unlimited ${noun} on this plan.`]
  if (!m.billed) {
    if (status === 'trial') return ['Nothing is billed on the trial.']
    if (status === 'comped') {
      const over = m.used - m.included
      return [over > 0 ? `${fmtNum(over)} over the allowance: covered by your arrangement with us.` : 'Your arrangement with us covers what you use.']
    }
    return [`Over the allowance, ${noun} cost ${fmtOveragePrice(m, currency)} once there is a plan.`]
  }
  // Used before the subscription (the trial, a comped plan): shown, never billed.
  const unbilled = m.used - m.billable
  const before = unbilled > 0 ? [`${fmtNum(unbilled)} came before your subscription and are not billed.`] : []
  if (m.overage === 0) {
    return [...before, `Over the allowance, ${noun} cost ${fmtOveragePrice(m, currency)}, billed after the month ends.`, `The count starts again after ${end} (UTC).`]
  }
  return [
    `${fmtNum(m.overage)} over the allowance so far: about ${fmtPrice(m.amount, currency)} at ${fmtOveragePrice(m, currency)}.`,
    `Billed on its own invoice after ${end} (UTC). Nothing is switched off.`,
    ...before,
  ]
}
