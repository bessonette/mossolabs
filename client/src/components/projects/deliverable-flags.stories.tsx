import type { Meta, StoryObj } from '@storybook/react-vite'
import { DeliverableFlags } from './deliverable-flags'

const meta = {
  title: 'Projects/DeliverableFlags',
  component: DeliverableFlags,
  tags: ['autodocs'],
  args: { flags: ['ready_for_review'] },
} satisfies Meta<typeof DeliverableFlags>
export default meta
type Story = StoryObj<typeof meta>

export const ReadyForReview: Story = {}
export const SignedOffWithOpenTasks: Story = { args: { flags: ['open_tasks'] } }
export const Several: Story = { args: { flags: ['overdue', 'no_tasks'] } }
export const Badges: Story = { args: { flags: ['ready_for_review', 'overdue'], variant: 'badges' } }
/** No flags: renders nothing. */
export const None: Story = { args: { flags: [] } }
