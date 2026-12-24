import { describe, expect, it } from 'vitest'
import { goalImageFixture } from '@/lib/fixtures'
import { goalImageFromLook, goalLookFromImage, goalLookOf, goalLookProps, goalLookSummary } from './goal'

describe('saved goal looks', () => {
  it('take an element’s look, every value guarded', () => {
    const look = goalLookOf({ shape: 'thermometer', segments: 99, length: 220, height: 'x', barColor: 'red', trackColor: '#f1f1ee', text: 'a'.repeat(200), milestones: true, animate: 'yes', goal: 3 })
    expect(look).toMatchObject({ shape: 'thermometer', segments: 20, length: 220, height: 12, barColor: '', trackColor: '#f1f1ee', milestones: true, animate: false })
    expect(look.text).toHaveLength(120)
    expect(look).not.toHaveProperty('goal')
  })

  it('set only what a look sets on an element', () => {
    expect(goalLookProps({ shape: 'ring', size: 140 })).toEqual({ shape: 'ring', size: 140 })
    expect(goalLookProps({ shape: 'blob' as never })).toEqual({ shape: 'bar' })
  })

  it('carry a look onto the email image and back', () => {
    const image = goalImageFromLook({ shape: 'thermometer', milestones: true, barColor: '#c8102e', trackColor: '#fff', supportersText: '{supporters} donors', length: 220, animate: true }, goalImageFixture)
    // #fff is a site colour the image does not take: the image's own track stays.
    expect(image).toEqual({ ...goalImageFixture, shape: 'thermometer', milestones: true, fill: '#C8102E', supporters_text: '{supporters} donors', length: 220 })
    expect(goalLookFromImage(image)).toMatchObject({ shape: 'thermometer', milestones: true, barColor: '#C8102E', supportersText: '{supporters} donors', length: 220, text: goalImageFixture.text })
    // An empty text keeps the image's line; the image's radius past a pop-up's 20 is held to it.
    expect(goalImageFromLook({ text: '' }, goalImageFixture).text).toBe(goalImageFixture.text)
    expect(goalLookFromImage({ ...goalImageFixture, radius: 24 }).radius).toBe(20)
  })

  it('sum a look up in a line', () => {
    expect(goalLookSummary({ shape: 'thermometer', milestones: true, supportersText: '{supporters} donors', animate: true })).toBe('Thermometer, milestones, a supporters line, grows in on the site')
    expect(goalLookSummary({ shape: 'ring', milestones: true })).toBe('Ring')
  })
})
