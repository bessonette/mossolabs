import { describe, expect, it } from 'vitest'
import {
  BLOCK_SLUG_PATTERN,
  compactSettings,
  fileName,
  sameSettings,
  setCustom,
  setSetting,
  slugify,
  toColorInput,
  withBaseTarget,
} from '.'

describe('withBaseTarget', () => {
  it('puts <base target="_blank"> first in the head', () => {
    expect(withBaseTarget('<html><head><title>x</title></head></html>')).toBe(
      '<html><head><base target="_blank"><title>x</title></head></html>',
    )
  })
  it('keeps head attributes', () => {
    expect(withBaseTarget('<head lang="en">')).toBe('<head lang="en"><base target="_blank">')
  })
  it('prepends when there is no head', () => {
    expect(withBaseTarget('<p>hi</p>')).toBe('<base target="_blank"><p>hi</p>')
  })
})

describe('slugify', () => {
  it.each([
    ['Footer', 'footer'],
    ['Footer (legal)', 'footer-legal'],
    ['  Café  hero ', 'cafe-hero'],
    ['--Header--', 'header'],
    ['snake_case ok', 'snake_case-ok'],
  ])('%s → %s', (name, slug) => {
    expect(slugify(name)).toBe(slug)
    expect(slug).toMatch(BLOCK_SLUG_PATTERN)
  })
  it('is empty for a name with no letters or digits', () => {
    expect(slugify('!!!')).toBe('')
    expect(fileName('!!!', 'html')).toBe('email.html')
  })
  it('names files', () => {
    expect(fileName('December offer', 'mjml')).toBe('december-offer.mjml')
  })
})

describe('setSetting', () => {
  it('sets a key, creating its group', () => {
    expect(setSetting({}, 'colors', 'primary', '#7B3F1D')).toEqual({ colors: { primary: '#7B3F1D' } })
  })
  it('removes a key set to undefined or "", and the group when it empties', () => {
    const s = { colors: { primary: '#000', text: '#111' }, type: { h1: 30 } }
    expect(setSetting(s, 'colors', 'primary', undefined)).toEqual({ colors: { text: '#111' }, type: { h1: 30 } })
    expect(setSetting(setSetting(s, 'colors', 'primary', ''), 'colors', 'text', undefined)).toEqual({ type: { h1: 30 } })
  })
  it('removes an emptied web font list', () => {
    expect(setSetting({ fonts: { web: [{ name: 'A', url: 'https://a' }] } }, 'fonts', 'web', [])).toEqual({})
  })
  it('does not mutate its input', () => {
    const s = { colors: { primary: '#000' } }
    setSetting(s, 'colors', 'primary', '#fff')
    expect(s).toEqual({ colors: { primary: '#000' } })
  })
  it('sets and clears custom variables', () => {
    expect(setCustom({}, [{ name: 'accent', value: '#f00' }])).toEqual({ custom: [{ name: 'accent', value: '#f00' }] })
    expect(setCustom({ custom: [{ name: 'a', value: 'b' }] }, [])).toEqual({})
  })
})

describe('sameSettings', () => {
  it('ignores key order and empty groups', () => {
    expect(sameSettings({ colors: { text: '#111', primary: '#000' }, type: {} }, { colors: { primary: '#000', text: '#111' } })).toBe(true)
  })
  it('sees a changed value', () => {
    expect(sameSettings({ type: { h1: 30 } }, { type: { h1: 32 } })).toBe(false)
  })
  it('compacts like the server', () => {
    expect(compactSettings({ colors: { primary: '', text: null }, custom: [] } as never)).toEqual({})
  })
})

describe('toColorInput', () => {
  it('expands short hex and lowercases', () => {
    expect(toColorInput('#ABC')).toBe('#aabbcc')
    expect(toColorInput('#7B3F1D')).toBe('#7b3f1d')
  })
  it('is null for anything else', () => {
    expect(toColorInput('red')).toBeNull()
    expect(toColorInput('#12345')).toBeNull()
    expect(toColorInput(undefined)).toBeNull()
  })
})
