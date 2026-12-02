import { useId } from 'react'
import { useStore } from '@tanstack/react-form'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { Spinner } from '@/components/query-state'
import { useFieldContext, useFormContext } from '@/lib/form-context'
import type { Option } from '@/lib/constants'

// Field components bound into `useAppForm` (lib/form.ts). Use them as `<f.TextField …/>` inside
// `<form.AppField name="…">`. Each renders shadcn's Field + Label + control + description + error,
// wires aria-invalid / aria-describedby, and shows the client (zod) error first, else the server's.

interface BaseFieldProps {
  label: React.ReactNode
  /** Help text under the control (hidden while an error shows). */
  description?: React.ReactNode
  /** The server's 422 message for this field (`apiError.fieldError('email')`). */
  serverError?: string
  /** Rendered on the label row, right-aligned (e.g. a "Forgot your password?" link). */
  labelAside?: React.ReactNode
}

/** Messages from TanStack Form's error list (zod issues are `{message}`; plain strings pass through). */
const messagesOf = (errors: unknown[]): string[] =>
  errors
    .map((e) => (typeof e === 'string' ? e : (e as { message?: unknown } | undefined)?.message))
    .filter((m): m is string => typeof m === 'string' && m.length > 0)

function useFieldState(serverError?: string) {
  const field = useFieldContext<string>()
  const id = `${useId()}-${field.name}`
  const errors = messagesOf(field.state.meta.errors)
  const message = errors[0] ?? serverError
  return { field, id, message, invalid: !!message }
}

function FieldFrame({
  id,
  label,
  labelAside,
  description,
  message,
  children,
}: BaseFieldProps & { id: string; message?: string; children: React.ReactNode }) {
  return (
    <Field data-invalid={!!message} className="gap-2">
      {labelAside ? (
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          {labelAside}
        </div>
      ) : (
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
      )}
      {children}
      {description && !message && <FieldDescription id={`${id}-desc`}>{description}</FieldDescription>}
      {message && <FieldError id={`${id}-error`}>{message}</FieldError>}
    </Field>
  )
}

const describedBy = (id: string, message?: string, description?: React.ReactNode) =>
  message ? `${id}-error` : description ? `${id}-desc` : undefined

export type TextFieldProps = BaseFieldProps &
  Omit<React.ComponentProps<typeof Input>, 'id' | 'name' | 'value' | 'onChange' | 'onBlur'>

export function TextField({ label, description, serverError, labelAside, ...inputProps }: TextFieldProps) {
  const { field, id, message, invalid } = useFieldState(serverError)
  return (
    <FieldFrame id={id} label={label} labelAside={labelAside} description={description} message={message}>
      <Input
        id={id}
        name={field.name}
        value={field.state.value ?? ''}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy(id, message, description)}
        {...inputProps}
      />
    </FieldFrame>
  )
}

export type TextareaFieldProps = BaseFieldProps &
  Omit<React.ComponentProps<typeof Textarea>, 'id' | 'name' | 'value' | 'onChange' | 'onBlur'>

export function TextareaField({ label, description, serverError, labelAside, ...props }: TextareaFieldProps) {
  const { field, id, message, invalid } = useFieldState(serverError)
  return (
    <FieldFrame id={id} label={label} labelAside={labelAside} description={description} message={message}>
      <Textarea
        id={id}
        name={field.name}
        value={field.state.value ?? ''}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy(id, message, description)}
        {...props}
      />
    </FieldFrame>
  )
}

export type SelectFieldProps = BaseFieldProps & {
  options: readonly Option[]
  placeholder?: string
} & Omit<React.ComponentProps<typeof NativeSelect>, 'id' | 'name' | 'value' | 'onChange' | 'onBlur' | 'options'>

export function SelectField({ label, description, serverError, labelAside, options, ...props }: SelectFieldProps) {
  const { field, id, message, invalid } = useFieldState(serverError)
  return (
    <FieldFrame id={id} label={label} labelAside={labelAside} description={description} message={message}>
      <NativeSelect
        id={id}
        name={field.name}
        value={field.state.value ?? ''}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy(id, message, description)}
        options={options}
        {...props}
      />
    </FieldFrame>
  )
}

export interface SubmitButtonProps extends Omit<React.ComponentProps<typeof Button>, 'type'> {
  /** The mutation is running: disable and show a spinner + `pendingLabel`. */
  isPending?: boolean
  pendingLabel?: React.ReactNode
}

/** The form's submit button (inside `<form.AppForm>`). Also disabled while the form validates/submits. */
export function SubmitButton({ isPending, pendingLabel, disabled, children, ...props }: SubmitButtonProps) {
  const form = useFormContext()
  const submitting = useStore(form.store, (s) => s.isSubmitting)
  const busy = !!isPending || submitting
  return (
    <Button type="submit" disabled={busy || disabled} {...props}>
      {isPending ? (
        <>
          <Spinner />
          {pendingLabel ?? children}
        </>
      ) : (
        children
      )}
    </Button>
  )
}
