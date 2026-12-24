import type { ComponentType, ReactNode, Ref } from 'react'
import { fieldName, optionList, TEXT_KINDS } from './form-schema'
import { idClass, oneOf, text } from './sanitize'

/**
 * Sign-up forms: a Form element, whose `fields` slot holds the field elements. The published
 * form is plain HTML that the embed script sends (src/embed/loader.ts, POST /e/{key}/forms/{id}):
 * each input is named by its element's id, and `formSchema()` tells the server which fields
 * the published form has (popups.published_form, App\Services\Forms\FormSchema), so a
 * sign-up carries those answers and nothing else.
 *
 * Data attributes the embed script reads: `data-mp-form` (the form, by id), `data-mp-form-done`
 * (the thank-you, shown after a sign-up) and `data-mp-form-error` (a message from the server).
 * The `mp_hp` input is the honeypot: hidden from people, filled by bots.
 */

export interface FormViewProps {
  id: string
  button: unknown
  done: unknown
  layout: unknown
  labels: unknown
  /** The `fields` slot, as Puck hands it to render. */
  Fields: ComponentType<{ className?: string }>
  dragRef?: Ref<HTMLDivElement> | null
  editing: boolean
}

export function FormView({ id, button, done, layout, labels, Fields, dragRef, editing }: FormViewProps) {
  const inline = oneOf(layout, ['stacked', 'inline'] as const, 'stacked') === 'inline'
  const hidden = oneOf(labels, ['above', 'hidden'] as const, 'above') === 'hidden'
  return (
    <div ref={dragRef} className={`mp-form-wrap ${idClass(id)}-wrap`}>
      <form
        className={`mp-form ${idClass(id)}${inline ? ' mp-form-inline' : ''}${hidden ? ' mp-labels-hidden' : ''}`}
        data-mp-form={fieldName(id)}
        // In the editor the form never sends; on the site the embed script sends it.
        onSubmit={editing ? (e) => e.preventDefault() : undefined}
      >
        <Fields className="mp-form-fields" />
        <input className="mp-hp" type="text" name="mp_hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        <button type="submit" className={`mp-button mp-form-submit ${idClass(id)}-submit`}>
          {text(button) || 'Sign up'}
        </button>
        <p className="mp-form-error" data-mp-form-error="" role="alert" hidden />
      </form>
      {editing && <span className="mp-editor-note">After a sign-up the form gives way to:</span>}
      <p className="mp-form-done" data-mp-form-done="" role="status" hidden={!editing || undefined}>
        {text(done)}
      </p>
    </div>
  )
}

interface FieldShell {
  id: string
  label: unknown
  dragRef?: Ref<HTMLLabelElement> | null
  children: ReactNode
}

/** A label with its control. */
function Field({ id, label, dragRef, children }: FieldShell) {
  return (
    <label ref={dragRef} className={`mp-field ${idClass(id)}`}>
      <span className="mp-field-label">{text(label)}</span>
      {children}
    </label>
  )
}

export interface InputViewProps {
  id: string
  label: unknown
  placeholder: unknown
  required: unknown
  kind?: unknown
  dragRef?: Ref<HTMLLabelElement> | null
  editing: boolean
}

export function EmailView({ id, label, placeholder, dragRef }: InputViewProps) {
  return (
    <Field id={id} label={label} dragRef={dragRef}>
      <input className="mp-input" type="email" name={fieldName(id)} required autoComplete="email" maxLength={254} placeholder={text(placeholder) || undefined} />
    </Field>
  )
}

export function TextInputView({ id, label, placeholder, required, kind, dragRef }: InputViewProps) {
  const k = oneOf(kind, TEXT_KINDS, 'other')
  return (
    <Field id={id} label={label} dragRef={dragRef}>
      <input
        className="mp-input"
        type={k === 'tel' ? 'tel' : 'text'}
        name={fieldName(id)}
        required={required === true}
        autoComplete={k === 'other' ? 'off' : k}
        maxLength={500}
        placeholder={text(placeholder) || undefined}
      />
    </Field>
  )
}

export interface SelectViewProps extends Omit<InputViewProps, 'kind'> {
  options: unknown
}

export function SelectView({ id, label, placeholder, required, options, dragRef, editing }: SelectViewProps) {
  const list = optionList(options)
  return (
    <Field id={id} label={label} dragRef={dragRef}>
      <select className="mp-input mp-select" name={fieldName(id)} required={required === true} defaultValue="">
        <option value="">{text(placeholder) || 'Choose…'}</option>
        {list.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      {editing && list.length === 0 && <span className="mp-editor-note">Add options in its settings, one per line</span>}
    </Field>
  )
}

export interface CheckViewProps {
  id: string
  label: unknown
  required: unknown
  dragRef?: Ref<HTMLLabelElement> | null
  editing: boolean
  consent?: boolean
}

/** A checkbox, or the consent box (its label is the wording stored with each sign-up). */
export function CheckView({ id, label, required, dragRef, consent }: CheckViewProps) {
  return (
    <label ref={dragRef} className={`mp-check ${consent ? 'mp-consent ' : ''}${idClass(id)}`}>
      <input type="checkbox" name={fieldName(id)} required={required === true} value="yes" />
      <span className="mp-check-label">{text(label)}</span>
    </label>
  )
}

