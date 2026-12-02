import type { Meta, StoryObj } from '@storybook/react-vite'
import { MailCheck } from 'lucide-react'
import { AuthCard, AuthShell } from './auth-card'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'

const meta = {
  title: 'Layout/AuthCard',
  component: AuthCard,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    title: 'Log in',
    description: 'Use the email and password for your account.',
    footer: <a href="#" className="underline underline-offset-4">Forgot your password?</a>,
    children: (
      <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" />
        </div>
        <Button type="submit" className="w-full">Log in</Button>
      </form>
    ),
  },
} satisfies Meta<typeof AuthCard>
export default meta
type Story = StoryObj<typeof meta>

export const LoginForm: Story = {}
export const WithIcon: Story = {
  name: 'Message with icon',
  args: {
    icon: MailCheck,
    title: 'Check your email',
    description: 'If an account exists for that address, a reset link is on its way.',
    children: undefined,
    footer: undefined,
  },
}
export const Medium: Story = { args: { width: 'md', title: 'Create your account' } }

export const ShellOnly: Story = {
  name: 'AuthShell (custom content)',
  render: () => (
    <AuthShell>
      <p className="text-muted-foreground">Anything centred between the top bar and the footer.</p>
    </AuthShell>
  ),
}
