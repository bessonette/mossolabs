import { describe, expect, it } from 'vitest'
import type { PopupDocument } from './document'
import { fieldName, formSchema, MAX_FIELDS, MAX_LABEL, optionList } from './form-schema'
import { popupCss } from './css'
import { renderPopup } from './render'

const doc = (content: PopupDocument['content']): PopupDocument => ({ root: { props: {} }, content })
const email = (id = 'EmailField-1') => ({ type: 'EmailField', props: { id, label: 'Email', placeholder: 'you@example.com' } })
const form = (fields: unknown[], props: Record<string, unknown> = {}) => ({
  type: 'Form',
  props: { id: 'Form-1', button: 'Join', done: 'Thanks, <b>friend</b>', layout: 'stacked', labels: 'above', fields, ...props },
})

describe('formSchema', () => {
  it('reads the fields the server will hold sign-ups to', () => {
    const { form: schema, problems } = formSchema(
      doc([
        form([
          email(),
          { type: 'Text', props: { id: 'Text-1', text: 'A line between fields' } },
          { type: 'TextField', props: { id: 'TextField-1', label: ' First name ', required: true, kind: 'given-name' } },
          { type: 'SelectField', props: { id: 'SelectField-1', label: 'Brews with', options: 'Pour-over\n\n Espresso \nPour-over', required: false } },
          { type: 'CheckboxField', props: { id: 'CheckboxField-1', label: 'Roundup', required: false } },
          { type: 'ConsentField', props: { id: 'ConsentField-1', text: 'I agree to receive emails.', required: true } },
        ]),
      ]),
    )
    expect(problems).toEqual([])
    expect(schema).toEqual({
      id: 'Form-1',
      fields: [
        { id: 'EmailField-1', type: 'email', label: 'Email', required: true, options: [] },
        { id: 'TextField-1', type: 'text', label: 'First name', required: true, options: [] },
        { id: 'SelectField-1', type: 'select', label: 'Brews with', required: false, options: ['Pour-over', 'Espresso'] },
        { id: 'CheckboxField-1', type: 'checkbox', label: 'Roundup', required: false, options: [] },
        { id: 'ConsentField-1', type: 'consent', label: 'I agree to receive emails.', required: true, options: [] },
      ],
    })
  })

  it('has no form when the pop-up has none', () => {
    expect(formSchema(doc([{ type: 'Heading', props: { id: 'H', text: 'Hi' } }]))).toEqual({ form: null, problems: [] })
  })

  it('says what stops a form from going live', () => {
    const problems = (content: PopupDocument['content']) => formSchema(doc(content)).problems
    expect(problems([form([])])).toEqual(['Add an Email field to the form: it is what a sign-up is.'])
    expect(problems([form([email('E1'), email('E2')])])).toContain('A form has one Email field. Remove the others.')
    expect(problems([form([email()]), { ...form([email('E2')]), props: { ...form([]).props, id: 'Form-2', fields: [email('E2')] } }])).toContain(
      'A pop-up can have one form. Remove the others.',
    )
    expect(problems([form([email()]), email('Loose')])).toContain('Put every form field inside the form.')
    expect(problems([{ type: 'Columns', props: { id: 'C', left: [email('Loose')], right: [] } }])).toContain('Put every form field inside the form.')
    expect(problems([form([email(), { type: 'SelectField', props: { id: 'S', label: 'Pick', options: '\n' } }])])).toContain('Give the dropdown “Pick” at least one option.')
    expect(problems([form([email(), { type: 'ConsentField', props: { id: 'C', text: ' ' } }])])).toContain('Write what the consent box agrees to.')
    expect(problems([form([email(), { type: 'ConsentField', props: { id: 'C', text: 'x'.repeat(MAX_LABEL + 1) } }])])).toContain('Keep the consent wording under 1,000 characters.')
    const many = Array.from({ length: MAX_FIELDS }, (_, i) => ({ type: 'TextField', props: { id: `T${i}`, label: `Q${i}` } }))
    expect(problems([form([email(), ...many])])).toContain(`A form holds at most ${MAX_FIELDS} fields.`)
  })

  it('names inputs by a safe version of the element id', () => {
    expect(fieldName('EmailField-1a2b')).toBe('EmailField-1a2b')
    expect(fieldName('x"><script>')).toBe('xscript')
    expect(optionList('a\n a \nb\n\n')).toEqual(['a', 'b'])
  })
})

describe('the published form', () => {
  const html = renderPopup(doc([form([email(), { type: 'CheckboxField', props: { id: 'CheckboxField-1', label: 'Roundup', required: true } }])]), 'modal').html

  it('is plain HTML the embed script sends: inputs named by id, a honeypot, a hidden thank-you', () => {
    expect(html).toContain('<form class="mp-form mp-n-Form-1" data-mp-form="Form-1">')
    expect(html).toMatch(/<input class="mp-input" type="email" required=""[^>]*name="EmailField-1"/)
    expect(html).toMatch(/<input type="checkbox" required="" name="CheckboxField-1"/)
    expect(html).toMatch(/<input class="mp-hp" type="text" tabindex="-1"[^>]*name="mp_hp"/)
    expect(html).toContain('<p class="mp-form-done" data-mp-form-done="" role="status" hidden="">Thanks, &lt;b&gt;friend&lt;/b&gt;</p>')
    expect(html).toContain('data-mp-form-error=""')
    expect(html).not.toMatch(/\sstyle=/)
    expect(html).not.toContain('mp-editor-note')
  })

  it('is styled by the stylesheet, its colours checked', () => {
    const css = popupCss(doc([form([email()], { buttonBackground: '#C8102E', fieldBorder: 'red;}body{display:none', full: true })]), 'modal')
    expect(css).toContain('.mp-n-Form-1-submit{background:#C8102E;color:#ffffff;border-radius:0px;display:block;width:100%}')
    expect(css).not.toContain('red;}')
    expect(css).toContain('.mp-hp{position:absolute!important')
  })
})
