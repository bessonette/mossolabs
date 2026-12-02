import type { Meta, StoryObj } from '@storybook/react-vite'
import { ActivityList } from './activity-list'
import { activitiesFixture, builderActivitiesFixture, workspacesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Data/ActivityList',
  component: ActivityList,
  tags: ['autodocs'],
  args: { activities: activitiesFixture },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof ActivityList>
export default meta
type Story = StoryObj<typeof meta>

/** An agency's log: each entry names its record. */
export const Default: Story = {}
export const WithSubject: Story = {
  name: 'One record (subject)',
  args: { subject: 'this workspace', activities: activitiesFixture.filter((a) => a.event === 'updated') },
}
export const CustomEvent: Story = {
  name: 'Hand-written entry',
  args: {
    activities: [
      { id: 9, event: 'invite_created', description: 'Invite created', causer: { id: 1, name: 'Staff User' }, subject: null, changes: {}, properties: { email: 'ana@example.test' }, created_at: '2026-11-25T14:00:00.000000Z' },
    ],
  },
}
/** Templates, blocks and styles: the kind of record and, given the workspaces, where. */
export const BuilderEntries: Story = {
  args: { activities: [...builderActivitiesFixture, ...activitiesFixture], workspaces: workspacesFixture },
}
export const Empty: Story = { args: { activities: [] } }
