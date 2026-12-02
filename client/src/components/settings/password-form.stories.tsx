import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { PasswordForm } from './password-form'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Settings/PasswordForm',
  component: PasswordForm,
  tags: ['autodocs'],
  args: { onSubmit: fn() },
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
} satisfies Meta<typeof PasswordForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Pending: Story = { args: { isPending: true } }
export const WrongCurrentPassword: Story = {
  args: { error: validationError({ current_password: 'The password is incorrect.' }) },
}
