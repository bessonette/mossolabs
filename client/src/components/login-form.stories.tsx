import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { AuthCard } from './auth-card'
import { LoginForm } from './login-form'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Auth/LoginForm',
  component: LoginForm,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { onSubmit: fn() },
  decorators: [(Story) => <AuthCard title="Log in" description="Welcome back to Mosso Labs."><Story /></AuthCard>],
} satisfies Meta<typeof LoginForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WrongCredentials: Story = {
  args: { defaultEmail: 'admin@mossolabs.example', error: validationError({ email: 'The provided credentials are incorrect.' }) },
}
export const Pending: Story = { args: { defaultEmail: 'admin@mossolabs.example', isPending: true } }
export const AfterPasswordReset: Story = {
  args: { defaultEmail: 'admin@mossolabs.example', notice: 'Your password has been changed. Log in with the new one.' },
}
