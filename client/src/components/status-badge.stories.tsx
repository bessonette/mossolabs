import type { Meta, StoryObj } from '@storybook/react-vite'
import { StatusBadge } from './status-badge'
import { AGENCY_ROLES, BILLING_STATUSES, GRANT_STATES, INVITE_STATUSES } from '@/lib/constants'

const meta = {
  title: 'Data/StatusBadge',
  component: StatusBadge,
  tags: ['autodocs'],
  args: { kind: 'role', value: 'owner' },
} satisfies Meta<typeof StatusBadge>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Roles: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {AGENCY_ROLES.map((r) => <StatusBadge key={r} kind="role" value={r} />)}
    </div>
  ),
}
export const InviteStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {INVITE_STATUSES.map((s) => <StatusBadge key={s} kind="invite" value={s} />)}
    </div>
  ),
}
export const BillingStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {BILLING_STATUSES.map((s) => <StatusBadge key={s} kind="billing" value={s} />)}
    </div>
  ),
}
export const GrantStates: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {GRANT_STATES.map((s) => <StatusBadge key={s} kind="grant" value={s} />)}
    </div>
  ),
}
export const UnknownValue: Story = { name: 'Unknown value (humanised)', args: { value: 'on_hold' } }
export const Empty: Story = { name: 'No value', args: { value: null } }
