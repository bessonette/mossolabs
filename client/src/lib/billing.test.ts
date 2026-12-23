import { describe, expect, it } from 'vitest'
import { billingStatusText, daysLeft, grantState, fmtLimit, fmtPeriod, fmtPrice, fmtPricePer, fmtUsage, inDays, meteredText } from './billing'
import { activeBillingFixture, billingFixture, cancelledBillingFixture, compedBillingFixture, FIXED_NOW, lapsedBillingFixture, pastDueBillingFixture } from '@/lib/fixtures'

describe('fmtPrice', () => {
  it('drops cents when the amount is whole', () => {
    expect(fmtPrice(5900)).toBe('$59')
    expect(fmtPrice(149000)).toBe('$1,490')
    expect(fmtPrice(1950)).toBe('$19.50')
  })
  it('says per what', () => {
    expect(fmtPricePer(5900, 'month')).toBe('$59 a month')
    expect(fmtPricePer(59000, 'year')).toBe('$590 a year')
  })
})

describe('daysLeft', () => {
  const now = new Date('2026-12-01T12:00:00Z')
  it('rounds up and stops at zero', () => {
    expect(daysLeft('2026-12-04T12:00:00Z', now)).toBe(3)
    expect(daysLeft('2026-12-01T13:00:00Z', now)).toBe(1)
    expect(daysLeft('2026-11-30T12:00:00Z', now)).toBe(0)
  })
  it('is null without an end', () => {
    expect(daysLeft(null, now)).toBeNull()
    expect(daysLeft('not a date', now)).toBeNull()
  })
  it('reads as words', () => {
    expect(inDays(0)).toBe('today')
    expect(inDays(1)).toBe('tomorrow')
    expect(inDays(3)).toBe('in 3 days')
  })
})

describe('limits and usage', () => {
  it('names the limit', () => {
    expect(fmtLimit(10, 'workspaces')).toBe('10 clients')
    expect(fmtLimit(1, 'members')).toBe('1 person')
    expect(fmtLimit(null, 'members')).toBe('Unlimited people')
  })
  it('names the usage', () => {
    expect(fmtUsage(3, 10, 'workspaces')).toBe('3 of 10 clients')
    expect(fmtUsage(1, 1, 'members')).toBe('1 of 1 person')
    expect(fmtUsage(4, null, 'members')).toBe('4 people')
  })
})

describe('billingStatusText', () => {
  const now = new Date(FIXED_NOW)
  it('says when the trial ends', () => {
    expect(billingStatusText(billingFixture, now)[0]).toBe('The trial ends on Dec 6, 2026 (in 11 days). It includes everything in Studio.')
  })
  it('says what each state means', () => {
    expect(billingStatusText(activeBillingFixture, now)[0]).toBe('Renews automatically, billed yearly.')
    expect(billingStatusText(cancelledBillingFixture, now)[0]).toBe('Cancelled. The plan ends on Jan 10, 2027, then the agency becomes read-only.')
    expect(billingStatusText(compedBillingFixture, now)).toEqual(['Comped by Mosso Labs. There is nothing to pay.'])
    expect(billingStatusText(pastDueBillingFixture, now)[0]).toMatch(/^Payment failed\./)
    expect(billingStatusText(lapsedBillingFixture, now)[0]).toMatch(/read-only/)
  })
})

describe('grantState', () => {
  it('tells revoked from ended', () => {
    expect(grantState({ active: true, revoked_at: null })).toBe('active')
    expect(grantState({ active: false, revoked_at: '2026-11-20T10:00:00Z' })).toBe('revoked')
    expect(grantState({ active: false, revoked_at: null })).toBe('ended')
  })
})

describe('metered usage', () => {
  const m = { meter: 'views', name: 'Views', period: '2026-12', from: '2026-12-01', to: '2026-12-31', used: 31_420, billable: 31_420, included: 50_000, overage: 0, per: 1000, unit_amount: 200, units: 0, amount: 0, billed: true, review_at: 150_000 }

  it('names the month', () => {
    expect(fmtPeriod('2026-12')).toBe('December 2026')
    expect(fmtPeriod('2027-01')).toBe('January 2027')
  })

  it('says what overage costs and when it is billed', () => {
    expect(meteredText(m, 'active')[0]).toBe('Over the allowance, views cost $2 per 1,000 views, billed after the month ends.')
    expect(meteredText({ ...m, used: 62_345, billable: 62_345, overage: 12_345, units: 13, amount: 2600 }, 'active')[0]).toBe(
      '12,345 over the allowance so far: about $26 at $2 per 1,000 views.',
    )
  })

  it('bills nothing on the trial, covers comped overage, and has no allowance when unlimited', () => {
    expect(meteredText({ ...m, billed: false }, 'trial')).toEqual(['Nothing is billed on the trial.'])
    expect(meteredText({ ...m, used: 50_010, billable: 0, billed: false }, 'comped')[0]).toBe('10 over the allowance: covered by your arrangement with us.')
    expect(meteredText({ ...m, included: null }, 'active')).toEqual(['Unlimited views on this plan.'])
  })

  it('says what came before the subscription is not billed', () => {
    const after = meteredText({ ...m, used: 112_000, billable: 52_000, overage: 2000, units: 2, amount: 400 }, 'active')
    expect(after).toContain('60,000 came before your subscription and are not billed.')
    expect(meteredText(m, 'active')).toHaveLength(2)
  })
})
