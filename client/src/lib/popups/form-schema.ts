import { nodes, type PopupDocument } from './document'
import { text } from './sanitize'

/**
 * Sign-up forms, the parts without React: the field elements, what a form may hold, and
 * `formSchema()`, which reads the published form for the server (popups.published_form,
 * App\Services\Forms\FormSchema). The elements themselves are forms.tsx.
 */

/** The field elements; they belong in a Form's `fields` slot and nowhere else. */
export const FIELD_COMPONENTS = ['EmailField', 'TextField', 'SelectField', 'CheckboxField', 'ConsentField'] as const
export type FieldComponent = (typeof FIELD_COMPONENTS)[number]

/** Also allowed in a form, for its layout. */
export const FORM_EXTRAS = ['Text', 'Spacer'] as const

/** What a field asks for, for the browser's autofill (and a phone's keyboard). */
export const TEXT_KINDS = ['other', 'given-name', 'family-name', 'name', 'tel', 'organization'] as const
export const TEXT_KIND_LABELS: Record<(typeof TEXT_KINDS)[number], string> = {
  other: 'Anything',
  'given-name': 'First name',
  'family-name': 'Last name',
  name: 'Full name',
  tel: 'Phone',
  organization: 'Company',
}

/** Server limits (config/forms.php): keep in step. */
export const MAX_FIELDS = 10
export const MAX_OPTIONS = 30
export const MAX_OPTION_LENGTH = 200
/** A label, and the consent wording: stored with each sign-up as it was asked. */
export const MAX_LABEL = 1000

/** An element id as an input name (and a schema id): what Puck makes, kept to safe characters. */
export const fieldName = (id: unknown): string => String(id ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'x'

/** A dropdown's options: one per line, trimmed, no blanks or repeats. */
export function optionList(value: unknown): string[] {
  const lines = text(value)
    .split('\n')
    .map((l) => l.trim().slice(0, MAX_OPTION_LENGTH))
    .filter(Boolean)
  return [...new Set(lines)].slice(0, MAX_OPTIONS)
}

export type FieldType = 'email' | 'text' | 'select' | 'checkbox' | 'consent'

export interface FormField {
  id: string
  type: FieldType
  label: string
  required: boolean
  options: string[]
}

/** The published form, as the server holds sign-ups to it (FormSchema). */
export interface FormSchema {
  id: string
  fields: FormField[]
}

const TYPE: Record<FieldComponent, FieldType> = { EmailField: 'email', TextField: 'text', SelectField: 'select', CheckboxField: 'checkbox', ConsentField: 'consent' }

type Node = { type: string; props: Record<string, unknown> }

const fmtThousands = (n: number) => n.toLocaleString('en-US')

/**
 * The document's form, and what stops it from being published, in words for the person
 * publishing. A pop-up has at most one form; its fields go in its `fields` slot; it has one
 * Email field, at most one Consent box and MAX_FIELDS fields.
 */
export function formSchema(doc: PopupDocument): { form: FormSchema | null; problems: string[] } {
  const all = [...nodes(doc.content ?? [])] as Node[]
  const forms = all.filter((n) => n.type === 'Form')
  const inForms = new Set<Node>()
  for (const f of forms) for (const n of nodes(Array.isArray(f.props.fields) ? f.props.fields : [])) inForms.add(n as Node)

  const problems: string[] = []
  if (forms.length > 1) problems.push('A pop-up can have one form. Remove the others.')
  if (all.some((n) => (FIELD_COMPONENTS as readonly string[]).includes(n.type) && !inForms.has(n))) problems.push('Put every form field inside the form.')
  const form = forms[0]
  if (!form) return { form: null, problems }

  const fields: FormField[] = []
  for (const n of Array.isArray(form.props.fields) ? (form.props.fields as Node[]) : []) {
    if (!n || !(FIELD_COMPONENTS as readonly string[]).includes(n.type)) continue
    const type = TYPE[n.type as FieldComponent]
    const label = text(type === 'consent' ? n.props.text : n.props.label).trim()
    fields.push({
      id: fieldName(n.props.id),
      type,
      label: label || (type === 'email' ? 'Email' : 'Untitled'),
      required: type === 'email' || n.props.required === true,
      options: type === 'select' ? optionList(n.props.options) : [],
    })
    if (type === 'select' && optionList(n.props.options).length === 0) problems.push(`Give the dropdown “${label || 'Untitled'}” at least one option.`)
    if (type === 'consent' && !label) problems.push('Write what the consent box agrees to.')
    if (label.length > MAX_LABEL)
      problems.push(type === 'consent' ? `Keep the consent wording under ${fmtThousands(MAX_LABEL)} characters.` : `Keep the label “${label.slice(0, 40)}…” under ${fmtThousands(MAX_LABEL)} characters.`)
  }

  const count = (t: FieldType) => fields.filter((f) => f.type === t).length
  if (count('email') === 0) problems.push('Add an Email field to the form: it is what a sign-up is.')
  if (count('email') > 1) problems.push('A form has one Email field. Remove the others.')
  if (count('consent') > 1) problems.push('A form has one Consent box. Remove the others.')
  if (fields.length > MAX_FIELDS) problems.push(`A form holds at most ${MAX_FIELDS} fields.`)
  if (new Set(fields.map((f) => f.id)).size !== fields.length) problems.push('Two fields in the form have the same id. Delete one and add it again.')

  return { form: { id: fieldName(form.props.id), fields }, problems }
}
