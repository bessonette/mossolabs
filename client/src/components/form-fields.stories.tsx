import type { Meta, StoryObj } from '@storybook/react-vite'
import { z } from 'zod'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { TextField } from './form-fields'

/**
 * The field components bound into `useAppForm` (lib/form.ts). They need a form context, so the
 * stories render a small form: submit it empty to see the zod errors.
 */
function DemoForm({ serverError }: { serverError?: string }) {
  const form = useAppForm({
    defaultValues: { name: '', notes: '', size: 'm' },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: z.object({
        name: z.string().trim().min(1, 'Enter a name.'),
        notes: z.string().max(20, 'Keep it under 20 characters.'),
        size: z.enum(['s', 'm', 'l']),
      }),
    },
    onSubmit: ({ value }) => alert(JSON.stringify(value)),
  })
  return (
    <form
      noValidate
      className="flex w-80 flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="name">{(f) => <f.TextField label="Name" description="Required." serverError={serverError} />}</form.AppField>
      <form.AppField name="notes">{(f) => <f.TextareaField label="Notes" rows={3} />}</form.AppField>
      <form.AppField name="size">
        {(f) => (
          <f.SelectField
            label="Size"
            options={[
              { value: 's', label: 'Small' },
              { value: 'm', label: 'Medium' },
              { value: 'l', label: 'Large' },
            ]}
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.AppForm>
    </form>
  )
}

const meta = {
  title: 'Forms/Form fields',
  component: TextField,
  tags: ['autodocs'],
  args: { label: 'Name' },
} satisfies Meta<typeof TextField>
export default meta
type Story = StoryObj<typeof meta>

export const AllFields: Story = { render: () => <DemoForm /> }
export const WithServerError: Story = {
  name: 'With a server (422) error',
  render: () => <DemoForm serverError="The name has already been taken." />,
}
