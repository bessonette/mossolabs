import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { NameForm } from './name-form'
import { serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Forms/NameForm',
  component: NameForm,
  tags: ['autodocs'],
  args: { onSubmit: fn(), label: 'Workspace name' },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof NameForm>
export default meta
type Story = StoryObj<typeof meta>

export const Create: Story = {
  args: { submitLabel: 'Create workspace', submitVariant: 'brand', onCancel: fn(), description: 'Usually the client’s name.' },
}
export const Rename: Story = { args: { defaultValue: 'Aurora Coffee', submitLabel: 'Rename' } }
export const Pending: Story = { args: { defaultValue: 'Aurora Coffee', isPending: true } }
export const ServerFieldError: Story = {
  args: { defaultValue: 'Aurora Coffee', error: validationError({ name: 'The name field must not be greater than 120 characters.' }) },
}
export const ServerError: Story = { args: { defaultValue: 'Aurora Coffee', error: serverError } }
