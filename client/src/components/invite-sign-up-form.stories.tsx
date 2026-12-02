import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { AuthCard } from './auth-card'
import { InviteSignUpForm } from './invite-sign-up-form'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Auth/InviteSignUpForm',
  component: InviteSignUpForm,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { onSubmit: fn() },
  decorators: [
    (Story) => (
      <AuthCard width="md" title="Create your account" description="Join Northwind Studio as a member.">
        <Story />
      </AuthCard>
    ),
  ],
} satisfies Meta<typeof InviteSignUpForm>
export default meta
type Story = StoryObj<typeof meta>

/** An agency invite: the person joins an existing agency. */
export const AnyEmail: Story = {}
/** A staff invite: the person founds a new agency and names it. */
export const NewAgency: Story = { args: { askAgencyName: true } }
export const EmailFromInvite: Story = { args: { lockedEmail: 'new.person@example.com' } }
export const EmailTaken: Story = { args: { error: validationError({ email: 'The email has already been taken.' }) } }
export const InviteNoLongerValid: Story = {
  args: { error: validationError({ invite_token: 'This invite link is invalid, expired or used up.' }) },
}
export const Pending: Story = { args: { isPending: true } }
