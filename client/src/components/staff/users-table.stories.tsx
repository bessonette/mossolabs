import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { UsersTable } from './users-table'
import { staffUsersFixture } from '@/lib/fixtures'

const meta = {
  title: 'Staff/UsersTable',
  component: UsersTable,
  tags: ['autodocs'],
  args: { users: staffUsersFixture, currentUserId: 1, onToggleStaff: fn() },
} satisfies Meta<typeof UsersTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Stale: Story = { args: { stale: true } }
