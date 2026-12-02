import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { AuthCard } from './auth-card'
import { ResetPasswordForm } from './reset-password-form'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Auth/ResetPasswordForm',
  component: ResetPasswordForm,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { onSubmit: fn() },
  decorators: [
    (Story) => (
      <AuthCard title="Choose a new password" description="For member@mossolabs.example.">
        <Story />
      </AuthCard>
    ),
  ],
} satisfies Meta<typeof ResetPasswordForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Pending: Story = { args: { isPending: true } }
export const ServerRejectedPassword: Story = {
  args: { error: validationError({ password: 'The password field must be at least 10 characters.' }) },
}
