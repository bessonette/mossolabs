import { describe, expect, it } from 'vitest'
import { fontDeleteText, fontUseText } from './font-usage'

const none = { popups: [], countdowns: [], goals: [] }

describe('where a font is used', () => {
  it('sum it up for the table', () => {
    expect(fontUseText(none)).toBe('Not used')
    expect(fontUseText({ popups: [{ id: 1, name: 'A', live: true }, { id: 2, name: 'B', live: false }], countdowns: [{ id: 3, name: 'C' }], goals: [] })).toBe('2 pop-ups (1 live), 1 countdown image')
    expect(fontUseText({ ...none, goals: [{ id: 4, name: 'D' }, { id: 5, name: 'E' }] })).toBe('2 goal images')
  })

  it('say what deleting it changes, live first', () => {
    expect(fontDeleteText({ name: 'Aurora Display', used_by: none })).toBe('Nothing uses “Aurora Display”. This can\'t be undone.')
    const text = fontDeleteText({ name: 'Aurora Display', used_by: { popups: [{ id: 2, name: 'Free shipping bar', live: true }, { id: 1, name: 'Winter roast', live: false }], countdowns: [{ id: 3, name: 'Winter sale ends' }], goals: [] } })
    expect(text).toContain('Live on the client’s site in “Free shipping bar”')
    expect(text).toContain('In the draft of “Winter roast”.')
    expect(text).toContain('In the email image of “Winter sale ends”, including emails already sent')
    expect(text.indexOf('Live')).toBeLessThan(text.indexOf('draft'))
  })
})
