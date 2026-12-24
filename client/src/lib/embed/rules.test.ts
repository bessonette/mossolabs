import { describe, expect, it } from 'vitest'
import type { EmbedRules } from './contract'
import { dueByFrequency, eligible, inWindow, onDevice, onPage, pathMatches, slotOf } from './rules'

const RULES: EmbedRules = {
  trigger: 'load',
  delay: 0,
  scroll: 50,
  pages: 'all',
  paths: [],
  devices: 'all',
  frequency: 'always',
  frequency_days: 7,
  starts_at: null,
  ends_at: null,
}
const NOW = Date.parse('2026-12-23T12:00:00Z')
const DAY = 86_400_000

describe('pages', () => {
  it.each([
    ['/shop', '/shop', true],
    ['/shop', '/shop/', true],
    ['/shop', '/shop/beans', false],
    ['/shop/*', '/shop/beans', true],
    ['/shop/*', '/shopping', false],
    ['/*', '/anything', true],
    ['/', '/', true],
    ['/', '/about', false],
    ['/a.b', '/aXb', false], // a dot is a dot
    ['/blog/*/comments', '/blog/2026/winter/comments', true],
  ])('%s against %s → %s', (pattern, path, want) => expect(pathMatches(pattern, path)).toBe(want))

  it('includes or excludes by path', () => {
    const shop = { pages: 'include' as const, paths: ['/shop/*', '/'] }
    expect(onPage(shop, '/shop/beans')).toBe(true)
    expect(onPage(shop, '/about')).toBe(false)
    expect(onPage({ ...shop, pages: 'exclude' }, '/about')).toBe(true)
    expect(onPage({ ...shop, pages: 'exclude' }, '/')).toBe(false)
    expect(onPage({ pages: 'include', paths: [] }, '/')).toBe(false)
  })
})

describe('devices, dates and frequency', () => {
  it('splits phones from computers at 767 pixels', () => {
    expect(onDevice({ devices: 'mobile' }, 767)).toBe(true)
    expect(onDevice({ devices: 'mobile' }, 768)).toBe(false)
    expect(onDevice({ devices: 'desktop' }, 1280)).toBe(true)
    expect(onDevice({ devices: 'all' }, 320)).toBe(true)
  })

  it('shows between its dates, from the start to before the end', () => {
    expect(inWindow({ starts_at: null, ends_at: null }, NOW)).toBe(true)
    expect(inWindow({ starts_at: '2026-12-24T00:00:00Z', ends_at: null }, NOW)).toBe(false)
    expect(inWindow({ starts_at: '2026-12-23T12:00:00Z', ends_at: null }, NOW)).toBe(true)
    expect(inWindow({ starts_at: null, ends_at: '2026-12-23T12:00:00Z' }, NOW)).toBe(false)
    expect(inWindow({ starts_at: null, ends_at: 'not a date' }, NOW)).toBe(true)
  })

  it('shows again by its frequency', () => {
    expect(dueByFrequency({ frequency: 'once', frequency_days: 7 }, null, NOW)).toBe(true)
    expect(dueByFrequency({ frequency: 'once', frequency_days: 7 }, NOW - 400 * DAY, NOW)).toBe(false)
    expect(dueByFrequency({ frequency: 'days', frequency_days: 7 }, NOW - 6 * DAY, NOW)).toBe(false)
    expect(dueByFrequency({ frequency: 'days', frequency_days: 7 }, NOW - 7 * DAY, NOW)).toBe(true)
    expect(dueByFrequency({ frequency: 'always', frequency_days: 7 }, NOW, NOW)).toBe(true)
  })

  it('needs every rule to agree', () => {
    const visit = { path: '/shop', viewportWidth: 1280, now: NOW, lastShown: null }
    expect(eligible({ rules: RULES }, visit)).toBe(true)
    expect(eligible({ rules: { ...RULES, devices: 'mobile' } }, visit)).toBe(false)
    expect(eligible({ rules: { ...RULES, pages: 'exclude', paths: ['/shop'] } }, visit)).toBe(false)
    expect(eligible({ rules: { ...RULES, frequency: 'once' } }, { ...visit, lastShown: NOW - DAY })).toBe(false)
  })

  it('never asks someone who signed up through it again', () => {
    const visit = { path: '/shop', viewportWidth: 1280, now: NOW, lastShown: NOW - 400 * DAY }
    expect(eligible({ rules: { ...RULES, frequency: 'always' } }, { ...visit, signedUp: true })).toBe(false)
    expect(eligible({ rules: { ...RULES, frequency: 'always' } }, { ...visit, signedUp: false })).toBe(true)
  })

  it('gives each kind its place', () => {
    expect(['modal', 'slide_in', 'fullscreen', 'bar_top', 'bar_bottom'].map((k) => slotOf(k as never))).toEqual(['box', 'box', 'box', 'top', 'bottom'])
  })
})
