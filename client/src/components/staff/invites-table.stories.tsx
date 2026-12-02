import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { InvitesTable } from './invites-table'
import { invitesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Staff/InvitesTable',
  component: InvitesTable,
  tags: ['autodocs'],
  args: { invites: invitesFixture, onRevoke: fn() },
} satisfies Meta<typeof InvitesTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const PendingOnly: Story = { args: { invites: invitesFixture.filter((i) => i.status === 'pending') } }
