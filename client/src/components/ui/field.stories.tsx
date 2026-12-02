import type { Meta, StoryObj } from '@storybook/react-vite'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from './field'
import { Input } from './input'

const meta = {
  title: 'UI/Field',
  component: Field,
  tags: ['autodocs'],
  decorators: [(Story) => <div className="w-80"><Story /></div>],
} satisfies Meta<typeof Field>
export default meta
type Story = StoryObj<typeof meta>

export const WithDescription: Story = {
  render: () => (
    <Field>
      <FieldLabel htmlFor="f-name">Project name</FieldLabel>
      <Input id="f-name" aria-describedby="f-name-desc" />
      <FieldDescription id="f-name-desc">Shown in the list and on the detail page.</FieldDescription>
    </Field>
  ),
}

export const Invalid: Story = {
  render: () => (
    <Field data-invalid>
      <FieldLabel htmlFor="f-email">Email</FieldLabel>
      <Input id="f-email" aria-invalid aria-describedby="f-email-err" defaultValue="not-an-email" />
      <FieldError id="f-email-err">Enter an email address.</FieldError>
    </Field>
  ),
}

export const Group: Story = {
  render: () => (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="g-first">First name</FieldLabel>
        <Input id="g-first" />
      </Field>
      <Field>
        <FieldLabel htmlFor="g-last">Last name</FieldLabel>
        <Input id="g-last" />
      </Field>
    </FieldGroup>
  ),
}
