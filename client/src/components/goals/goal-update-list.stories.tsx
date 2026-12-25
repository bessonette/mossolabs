import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GoalUpdateList } from './goal-update-list'
import { goalUpdatesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Goals/GoalUpdateList',
  component: GoalUpdateList,
  args: { changes: goalUpdatesFixture, format: 'currency', currency: 'USD' },
} satisfies Meta<typeof GoalUpdateList>
export default meta
type Story = StoryObj<typeof meta>

/** As the client's page shows them. */
export const Default: Story = {}
/** The agency's list: each change can be put back. */
export const Restorable: Story = { args: { onRestore: fn() } }
export const Empty: Story = { args: { changes: [] } }
