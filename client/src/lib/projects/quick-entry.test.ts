import { describe, expect, it } from 'vitest'
import { detectKind, MAX_DELIVERABLES, parseDeliverables, singular, toDrafts } from './quick-entry'

describe('parseDeliverables', () => {
  it('reads one deliverable per line and skips blank lines', () => {
    expect(parseDeliverables('Welcome email\n\n  Donation form  \nPress kit\n')).toEqual([
      { name: 'Welcome email', kind: 'email' },
      { name: 'Donation form', kind: 'form' },
      { name: 'Press kit', kind: 'other' },
    ])
  })

  it('expands "3x email" and "3 emails" to numbered emails', () => {
    const three = [
      { name: 'Email 1', kind: 'email' },
      { name: 'Email 2', kind: 'email' },
      { name: 'Email 3', kind: 'email' },
    ]
    expect(parseDeliverables('3x email')).toEqual(three)
    expect(parseDeliverables('3 x email')).toEqual(three)
    expect(parseDeliverables('3 emails')).toEqual(three)
    expect(parseDeliverables('3xEmail')).toEqual(three)
    expect(parseDeliverables('email x3')).toEqual(three)
    expect(parseDeliverables('3 × emails')).toEqual(three)
  })

  it('keeps the words around the count, in the singular', () => {
    expect(parseDeliverables('2 welcome emails')).toEqual([
      { name: 'Welcome email 1', kind: 'email' },
      { name: 'Welcome email 2', kind: 'email' },
    ])
    expect(parseDeliverables('2x landing pages').map((d) => d.name)).toEqual(['Landing page 1', 'Landing page 2'])
    expect(parseDeliverables('2 surveys').map((d) => d.name)).toEqual(['Survey 1', 'Survey 2'])
  })

  it('treats a count of one as the name alone', () => {
    expect(parseDeliverables('1 donation form')).toEqual([{ name: 'Donation form', kind: 'form' }])
  })

  it('drops list markers', () => {
    expect(parseDeliverables('- Welcome email\n* Survey\n• Banner\n1. Thank-you page\n2) Report').map((d) => d.name)).toEqual([
      'Welcome email',
      'Survey',
      'Banner',
      'Thank-you page',
      'Report',
    ])
  })

  it('does not read a number inside a name as a count', () => {
    expect(parseDeliverables('2026 annual report')).toEqual([{ name: '2026 annual report', kind: 'other' }])
    expect(parseDeliverables('Inbox 3')).toEqual([{ name: 'Inbox 3', kind: 'other' }])
  })

  it('skips a count of zero', () => {
    expect(parseDeliverables('0 emails')).toEqual([])
  })

  it('stops at the API limit', () => {
    expect(parseDeliverables('40 emails\n40 banners')).toHaveLength(MAX_DELIVERABLES)
  })
})

describe('detectKind', () => {
  it('reads a recognisable word', () => {
    expect(detectKind('Welcome email')).toBe('email')
    expect(detectKind('Monthly e-mail')).toBe('email')
    expect(detectKind('December newsletter')).toBe('email')
    expect(detectKind('Campaign landing page')).toBe('landing_page')
    expect(detectKind('Thank-you page')).toBe('landing_page')
    expect(detectKind('Donation form')).toBe('form')
    expect(detectKind('Supporter survey')).toBe('form')
    expect(detectKind('Social graphic')).toBe('graphic')
    expect(detectKind('Web banner')).toBe('graphic')
    expect(detectKind('Press kit')).toBe('other')
  })
  it('takes email first when there are two', () => {
    expect(detectKind('Email banner')).toBe('email')
  })
  it('matches whole words only', () => {
    expect(detectKind('Formula sheet')).toBe('other')
    expect(detectKind('Pageant recap')).toBe('other')
  })
})

describe('singular', () => {
  it('changes the last word only', () => {
    expect(singular('emails')).toBe('email')
    expect(singular('welcome emails')).toBe('welcome email')
    expect(singular('stories')).toBe('story')
    expect(singular('press')).toBe('press')
    expect(singular('email')).toBe('email')
  })
})

describe('toDrafts', () => {
  it('gives every row its own key and no date', () => {
    const rows = toDrafts(parseDeliverables('2 emails'))
    expect(rows.map((r) => r.due_on)).toEqual(['', ''])
    expect(new Set(rows.map((r) => r.key)).size).toBe(2)
  })
})
