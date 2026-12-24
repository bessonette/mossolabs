import { describe, expect, it } from 'vitest'
import { countdownEnded, countdownSummary, durationText, goalSummary, splitDuration, usedByText, utcToZoned, zonedToUtc, gifBrandColours, gifFontOptions } from './live-elements'

describe('deadlines in a time zone', () => {
  it('turns a wall-clock time in a zone into the instant, and back', () => {
    expect(zonedToUtc('2027-01-31T23:59', 'America/New_York')).toBe('2027-02-01T04:59:00.000Z')
    expect(zonedToUtc('2027-07-01T09:00', 'Europe/London')).toBe('2027-07-01T08:00:00.000Z')
    expect(zonedToUtc('2027-07-01T09:00', 'UTC')).toBe('2027-07-01T09:00:00.000Z')
    expect(utcToZoned('2027-02-01T04:59:00.000000Z', 'America/New_York')).toBe('2027-01-31T23:59')
    expect(utcToZoned('2027-07-01T08:00:00Z', 'Europe/London')).toBe('2027-07-01T09:00')
  })

  it('gets the day daylight saving changes right', () => {
    // New York moves to EDT at 02:00 on 14 March 2027: 03:30 is UTC-4.
    expect(zonedToUtc('2027-03-14T03:30', 'America/New_York')).toBe('2027-03-14T07:30:00.000Z')
    expect(zonedToUtc('2027-03-14T01:30', 'America/New_York')).toBe('2027-03-14T06:30:00.000Z')
  })

  it('refuses what is not a date and time', () => {
    expect(zonedToUtc('tomorrow', 'UTC')).toBeNull()
    expect(utcToZoned('never', 'UTC')).toBe('')
  })
})

describe('summaries', () => {
  it('writes durations in the largest whole unit', () => {
    expect(splitDuration(900)).toEqual([15, 'minutes'])
    expect(splitDuration(7200)).toEqual([2, 'hours'])
    expect(splitDuration(172_800)).toEqual([2, 'days'])
    expect(splitDuration(5400)).toEqual([90, 'minutes'])
    expect([durationText(60), durationText(86_400)]).toEqual(['1 minute', '1 day'])
  })

  it('says when a countdown ends, in its own zone', () => {
    const c = { mode: 'deadline' as const, ends_at: '2027-02-01T04:59:00.000000Z', timezone: 'America/New_York', duration: null }
    expect(countdownSummary(c, Date.UTC(2027, 0, 1))).toBe('Ends 31 Jan 2027, 23:59 (America/New York)')
    expect(countdownSummary(c, Date.UTC(2027, 2, 1))).toBe('Ended 31 Jan 2027, 23:59 (America/New York)')
    expect(countdownEnded(c, Date.UTC(2027, 2, 1))).toBe(true)
    expect(countdownSummary({ mode: 'evergreen', ends_at: null, timezone: 'UTC', duration: 900 })).toBe('15 minutes for each visitor')
  })

  it('sums up goals and where things are used', () => {
    expect(goalSummary({ current: 1240, target: 5000, format: 'currency', currency: 'USD' })).toMatch(/^\$1,240 of \$5,000 \(24%\)$/)
    expect(usedByText([])).toBe('Not used')
    expect(usedByText([{ id: 1, name: 'A', live: true }, { id: 2, name: 'B', live: false }])).toBe('2 pop-ups, 1 live')
  })
})

describe('gifBrandColours', () => {
  it('takes the surface, text and muted colours as six-digit hex', () => {
    expect(gifBrandColours({ surface: '#fff', text: '#2b211b', muted: '#7A6A5E' })).toEqual({ background: '#FFFFFF', color: '#2B211B', label_color: '#7A6A5E' })
  })
  it('leaves out a colour that is not hex', () => {
    expect(gifBrandColours({ surface: 'white', text: '#2B211B' })).toEqual({ color: '#2B211B' })
  })
})

describe('an email image’s font choices', () => {
  it('offer the bundled fonts, the client’s, and a deleted one it still has', () => {
    const uploads = [{ key: 'u:3', name: 'Aurora Display', weight: 700 }]
    const values = (current: string) => gifFontOptions(uploads, current).map((o) => o.value)
    expect(gifFontOptions(uploads, 'anton')).toContainEqual({ value: 'u:3', label: 'Aurora Display 700 (this client’s)' })
    expect(values('anton')).not.toContain('u:9')
    expect(gifFontOptions(uploads, 'u:9').at(-1)).toEqual({ value: 'u:9', label: 'A deleted font (drawn in sans serif)' })
    expect(values('u:3').filter((v) => v === 'u:3')).toHaveLength(1)
  })
})
