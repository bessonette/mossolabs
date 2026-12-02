import { createFormHookContexts } from '@tanstack/react-form'

/**
 * The contexts TanStack Form's composition API threads through `useAppForm` (lib/form.ts) to the
 * field components (components/form-fields.tsx). Kept in their own module so the components file
 * only exports components and lib/form.ts can import both without a cycle.
 */
export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()
