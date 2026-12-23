import { describe, expect, it } from 'vitest'
import { badDomain, clickRate, embedSnippet, fromLocalInput, parseDomains, parsePaths, toLocalInput } from './publishing'

describe('domains', () => {
  it('reads one per line (or comma), lowercased, without repeats', () => {
    expect(parseDomains(' Shop.Example.com\n\n*.example.com, shop.example.com ')).toEqual(['shop.example.com', '*.example.com'])
  })

  it('accepts hosts and *.domain, refuses URLs, paths and a wildcard over a whole TLD', () => {
    expect(badDomain(['example.com', '*.example.co.uk', 'localhost'])).toBeUndefined()
    for (const bad of ['https://example.com', 'example.com/shop', '*.com', 'exa mple.com', '-x.com', '*example.com']) {
      expect(badDomain([bad])).toBe(bad)
    }
  })

  it('builds the snippet', () => {
    expect(embedSnippet('https://api.example/e', 'abc123')).toBe('<script src="https://api.example/e/loader.js" data-site="abc123" async></script>')
  })
})

describe('paths', () => {
  it('adds the leading slash, drops blanks and repeats, keeps 20', () => {
    expect(parsePaths('/shop\nblog/*\n\n/shop')).toEqual(['/shop', '/blog/*'])
    expect(parsePaths(Array.from({ length: 30 }, (_, i) => `/p${i}`).join('\n'))).toHaveLength(20)
  })
})

describe('datetime-local', () => {
  it('round-trips through the browser time zone', () => {
    const iso = '2026-12-31T23:00:00.000Z'
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso)
    expect(toLocalInput(null)).toBe('')
    expect(toLocalInput('not a date')).toBe('')
    expect(fromLocalInput('')).toBeNull()
  })
})

describe('click rate', () => {
  it('is clicks per view, with a dash before any view', () => {
    expect(clickRate(0, 0)).toBe('—')
    expect(clickRate(2, 1)).toBe('50.0%')
    expect(clickRate(12840, 391)).toBe('3.0%')
  })
})
