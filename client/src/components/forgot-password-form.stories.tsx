import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { AuthCard } from './auth-card'
import { ForgotPasswordForm } from './forgot-password-form'
import { ApiError } from '@/lib/api'

const meta = {
  title: 'Auth/ForgotPasswordForm',
  component: ForgotPasswordForm,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { onSubmit: fn() },
  decorators: [
    (Story) => (
      <AuthCard title="Reset your password" description="We'll email you a link to choose a new password.">
        <Story />
      </AuthCard>
    ),
  ],
} satisfies Meta<typeof ForgotPasswordForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Prefilled: Story = { args: { defaultEmail: 'member@mossolabs.example' } }
export const Pending: Story = { args: { defaultEmail: 'member@mossolabs.example', isPending: true } }
export const TooManyAttempts: Story = {
  args: { defaultEmail: 'member@mossolabs.example', error: new ApiError(429, 'Too Many Attempts.', {}) },
}
