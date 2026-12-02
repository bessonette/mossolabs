import type { Meta, StoryObj } from '@storybook/react-vite'
import { StatusBadge } from './status-badge'
import { INVITE_STATUSES, PROJECT_STATUSES, ROLES } from '@/lib/constants'

const meta = {
  title: 'Data/StatusBadge',
  component: StatusBadge,
  tags: ['autodocs'],
  args: { kind: 'project', value: 'active' },
} satisfies Meta<typeof StatusBadge>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const ProjectStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {PROJECT_STATUSES.map((s) => <StatusBadge key={s} kind="project" value={s} />)}
    </div>
  ),
}
export const Roles: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {ROLES.map((r) => <StatusBadge key={r} kind="role" value={r} />)}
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
export const UnknownValue: Story = { name: 'Unknown value (humanised)', args: { value: 'on_hold' } }
export const Empty: Story = { name: 'No value', args: { value: null } }
