import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { frameSandbox, nodeClass, pickedPath, PICK_MESSAGE, PICK_SCRIPT, PICK_SCRIPT_HASH, previewDocument, withoutBuildMarks } from './preview-frame'

const EMAIL = '<!doctype html><html lang="en"><head><title>x</title></head><body><p>hi</p></body></html>'

describe('previewDocument', () => {
  it('puts the policy before anything the email says', () => {
    for (const mode of ['plain', 'pick'] as const) {
      const doc = previewDocument(EMAIL, mode)
      expect(doc.startsWith('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; ')).toBe(true)
      expect(doc.endsWith(EMAIL)).toBe(true)
    }
  })

  it('is not fooled by a <head> the email fakes inside an attribute or a comment', () => {
    const hostile = '<!doctype html><html lang="<head>"><!-- <head> --><head></head><body><script>alert(1)</script></body></html>'
    const doc = previewDocument(hostile, 'pick')
    expect(doc.indexOf('Content-Security-Policy')).toBeLessThan(doc.indexOf('<!doctype'))
    expect(doc.match(/Content-Security-Policy/g)).toHaveLength(1)
  })

  it('allows no script in a plain preview, and only ours when picking', () => {
    expect(previewDocument(EMAIL)).toContain("script-src 'none';")
    expect(previewDocument(EMAIL)).not.toContain('<script')
    const pick = previewDocument(EMAIL, 'pick')
    expect(pick).toContain(`script-src '${PICK_SCRIPT_HASH}';`)
    expect(pick).toContain(`<script>${PICK_SCRIPT}</script>`)
    expect(pick).not.toContain('unsafe-inline\' \'sha')
  })

  it('refuses frames, forms, objects and a base of the email, and keeps links from navigating', () => {
    const doc = previewDocument(EMAIL, 'pick')
    for (const rule of ["frame-src 'none'", "form-action 'none'", "object-src 'none'", "base-uri 'none'"]) expect(doc).toContain(rule)
    expect(doc).toContain('<base target="_blank">')
  })

  it('refuses every image when images are off, in either mode', () => {
    expect(previewDocument(EMAIL)).toContain('img-src http: https: data: blob:;')
    for (const mode of ['plain', 'pick'] as const) {
      const doc = previewDocument(EMAIL, mode, { images: false })
      expect(doc).toContain("img-src 'none';")
      expect(doc).not.toContain('img-src http:')
    }
  })

  it('takes a refresh out of the email, and keeps MJML’s own pragmas', () => {
    const own = '<meta http-equiv="Content-Type" content="text/html; charset=UTF-8"><meta http-equiv="X-UA-Compatible" content="IE=edge">'
    for (const refresh of [
      '<meta http-equiv="refresh" content="0;url=https://elsewhere.example/">',
      "<META CONTENT='0;url=//elsewhere.example' HTTP-EQUIV = 'Refresh' >",
      '<meta http-equiv=refresh content=0>',
      '<meta http-equiv="&#114;efresh" content="0">',
      '<meta http-equiv="Content-Security-Policy" content="script-src *">',
    ]) {
      const doc = previewDocument(`<head>${own}${refresh}</head><p>hi</p>`, 'pick')
      expect(doc.endsWith(`<head>${own}</head><p>hi</p>`), refresh).toBe(true)
    }
  })

  it('never gives the frame the app’s origin', () => {
    expect(frameSandbox('plain')).toBe('')
    expect(frameSandbox('pick')).toBe('allow-scripts')
  })
})

describe('the pick script', () => {
  const hash = `sha256-${createHash('sha256').update(PICK_SCRIPT).digest('base64')}`

  it('is the script the policy allows', () => {
    // Stale after an edit to PICK_SCRIPT: copy the value from this failure into both places.
    expect(PICK_SCRIPT_HASH).toBe(hash)
  })

  it('is listed in the deployed policy too (a srcdoc frame inherits it)', () => {
    expect(readFileSync(new URL('../../../deploy/serve.mjs', import.meta.url), 'utf8')).toContain(`'${hash}'`)
  })

  it('cannot end its own script element', () => {
    expect(PICK_SCRIPT).not.toMatch(/<\/script|<!--/i)
  })
})

describe('withoutBuildMarks', () => {
  it('shows the HTML as it would be without the Build view', () => {
    const clean = '<table class="" role="presentation"><div style="x"><td class="eyebrow"><p class="mosso-nothing">mosso-n-1 in text</p>'
    const marked =
      '<table class="mosso-n-0-1-1-outlook" role="presentation"><div class="mosso-n-0-1-1" style="x"><td class="eyebrow mosso-n-0-1-1-0 mosso-builder-selected"><p class="mosso-nothing">mosso-n-1 in text</p>'
    expect(withoutBuildMarks(marked)).toBe(clean)
    expect(withoutBuildMarks(clean)).toBe(clean)
  })
})

describe('pickedPath', () => {
  it('reads a path', () => {
    expect(pickedPath({ type: PICK_MESSAGE, node: '0-2-1' })).toEqual([0, 2, 1])
    expect(pickedPath({ type: PICK_MESSAGE, node: nodeClass([3]).replace('mosso-n-', '') })).toEqual([3])
  })

  it('takes nothing else from the frame', () => {
    for (const data of [
      null,
      'mosso:pick',
      { type: 'other', node: '0' },
      { type: PICK_MESSAGE },
      { type: PICK_MESSAGE, node: 0 },
      { type: PICK_MESSAGE, node: [0, 1] },
      { type: PICK_MESSAGE, node: '' },
      { type: PICK_MESSAGE, node: '0-' },
      { type: PICK_MESSAGE, node: '-1' },
      { type: PICK_MESSAGE, node: '0-1.5' },
      { type: PICK_MESSAGE, node: '1e9' },
      { type: PICK_MESSAGE, node: '99999' },
      { type: PICK_MESSAGE, node: '__proto__' },
      { type: PICK_MESSAGE, node: Array(40).fill('0').join('-') },
    ]) {
      expect(pickedPath(data)).toBeNull()
    }
  })
})
