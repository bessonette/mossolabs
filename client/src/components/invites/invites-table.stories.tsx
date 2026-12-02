import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { InvitesTable } from './invites-table'
import { invitesFixture, staffInvitesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Invites/InvitesTable',
  component: InvitesTable,
  tags: ['autodocs'],
  args: { invites: invitesFixture, onRevoke: fn() },
} satisfies Meta<typeof InvitesTable>
export default meta
type Story = StoryObj<typeof meta>

/** Staff invites: each founds a new agency, so there is no role. */
export const Staff: Story = { args: { invites: staffInvitesFixture } }
/** An agency's invites grant a role. */
export const Agency: Story = { args: { invites: invitesFixture, showRole: true } }
export const PendingOnly: Story = { args: { invites: invitesFixture.filter((i) => i.status === 'pending'), showRole: true } }
