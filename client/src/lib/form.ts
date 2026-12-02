import { z } from 'zod'
import { createFormHook } from '@tanstack/react-form'
import { SelectField, SubmitButton, TextField, TextareaField } from '@/components/form-fields'
import { fieldContext, formContext } from '@/lib/form-context'

/**
 * The app's form hook: TanStack Form with our field components pre-bound, so a form reads
 *
 *   const form = useAppForm({
 *     defaultValues: { email: '', password: '' },
 *     validationLogic: revalidateLogic(),   // validate on submit, then on every change
 *     validators: { onDynamic: schema },    // a zod schema (Standard Schema)
 *     onSubmit: ({ value }) => onSubmit(value),
 *   })
 *   <form.AppField name="email">{(f) => <f.TextField label="Email" type="email" serverError={…} />}</form.AppField>
 *   <form.AppForm><form.SubmitButton isPending={isPending}>Log in</form.SubmitButton></form.AppForm>
 *
 * Server 422s: pass `serverError={apiError?.fieldError('email')}` to the field.
 */
export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, TextareaField, SelectField },
  formComponents: { SubmitButton },
})

export { revalidateLogic } from '@tanstack/react-form'

/** Agencies and workspaces both cap names at 120 characters (Store/Update*Request, RegisterRequest). */
export const NAME_MAX = 120

/** A workspace's or agency's name (NameForm, and the agency a staff invite founds). */
export const nameSchema = (empty = 'Enter a name.') =>
  z.string().trim().min(1, empty).max(NAME_MAX, `Keep the name under ${NAME_MAX} characters.`)
