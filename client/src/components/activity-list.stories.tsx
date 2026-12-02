import type { Meta, StoryObj } from '@storybook/react-vite'
import { ActivityList } from './activity-list'
import { activitiesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Projects/ActivityList',
  component: ActivityList,
  tags: ['autodocs'],
  args: { activities: activitiesFixture },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof ActivityList>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const CustomEvent: Story = {
  name: 'Hand-written entry',
  args: {
    activities: [
      { id: 9, event: 'invite_created', description: 'Invite created', causer: { id: 1, name: 'Staff User' }, changes: {}, created_at: '2026-11-25T14:00:00.000000Z' },
    ],
  },
}
export const Empty: Story = { args: { activities: [] } }
