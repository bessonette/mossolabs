import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CreateInviteDialog } from './create-invite-dialog'
import { invitesFixture, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Invites/CreateInviteDialog',
  component: CreateInviteDialog,
  tags: ['autodocs'],
  args: { open: true, onOpenChange: fn(), onSubmit: fn() },
} satisfies Meta<typeof CreateInviteDialog>
export default meta
type Story = StoryObj<typeof meta>

/** Staff portal: whoever uses the link founds a new agency. */
export const Staff: Story = { args: { description: 'Whoever uses the link creates a new agency and owns it.' } }
/** An agency's invites page: pick the role it grants. */
export const AgencyWithRole: Story = {
  args: { withRole: true, description: 'Whoever uses the link joins Northwind Studio with the role you pick.' },
}
export const Pending: Story = { args: { withRole: true, isPending: true } }
export const AlreadyMember: Story = {
  args: { withRole: true, error: validationError({ email: 'This person is already a member of the agency.' }) },
}
export const Created: Story = { args: { created: invitesFixture[0] } }
