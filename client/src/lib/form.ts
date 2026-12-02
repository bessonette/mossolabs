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
