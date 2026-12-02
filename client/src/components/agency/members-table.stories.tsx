import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { MembersTable } from './members-table'
import { membersFixture } from '@/lib/fixtures'

const meta = {
  title: 'Agency/MembersTable',
  component: MembersTable,
  tags: ['autodocs'],
  args: { members: membersFixture, currentUserId: 2, myRole: 'owner', onChangeRole: fn(), onRemove: fn() },
} satisfies Meta<typeof MembersTable>
export default meta
type Story = StoryObj<typeof meta>

/** An owner: every role can change, including owners. */
export const AsOwner: Story = {}
/** An admin: no "Owner" option except on an owner's own row. */
export const AsAdmin: Story = { args: { currentUserId: 3, myRole: 'admin' } }
/** A member: read-only, except Leave on their own row. */
export const AsMember: Story = { args: { currentUserId: 4, myRole: 'member' } }
export const Busy: Story = { args: { busyId: 4 } }
