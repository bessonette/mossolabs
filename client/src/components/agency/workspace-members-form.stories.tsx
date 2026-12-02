import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { WorkspaceMembersForm } from './workspace-members-form'
import { membersFixture, validationError } from '@/lib/fixtures'

const people = membersFixture.filter((m) => m.role === 'member')

const meta = {
  title: 'Agency/WorkspaceMembersForm',
  component: WorkspaceMembersForm,
  tags: ['autodocs'],
  args: { members: people, assignedIds: [4], onSubmit: fn() },
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
} satisfies Meta<typeof WorkspaceMembersForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const NoneAssigned: Story = { args: { assignedIds: [] } }
export const NoOneToAssign: Story = { args: { members: [] } }
export const Pending: Story = { args: { isPending: true } }
export const ServerError: Story = { args: { error: validationError({ 'user_ids.0': 'The selected user is not a member of this agency.' }) } }
