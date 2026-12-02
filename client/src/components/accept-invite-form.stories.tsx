import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { AcceptInviteForm } from './accept-invite-form'
import { AuthCard } from './auth-card'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Auth/AcceptInviteForm',
  component: AcceptInviteForm,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { onSubmit: fn() },
  decorators: [
    (Story) => (
      <AuthCard width="md" title="Join Northwind Studio" description="Signed in as owner@mossolabs.example.">
        <Story />
      </AuthCard>
    ),
  ],
} satisfies Meta<typeof AcceptInviteForm>
export default meta
type Story = StoryObj<typeof meta>

/** An agency invite: one button. */
export const JoinAgency: Story = { args: { submitLabel: 'Join Northwind Studio' } }
/** A staff invite: name the new agency. */
export const NewAgency: Story = { args: { askAgencyName: true, submitLabel: 'Create agency' } }
export const AlreadyMember: Story = {
  args: { submitLabel: 'Join Northwind Studio', error: validationError({ invite_token: 'You are already a member of this agency.' }) },
}
export const Pending: Story = { args: { askAgencyName: true, isPending: true, submitLabel: 'Create agency' } }
