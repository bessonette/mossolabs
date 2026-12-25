import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GoalUpdateForm } from './goal-update-form'
import { publicGoalFixture } from '@/lib/fixtures'

const meta = {
  title: 'Goals/GoalUpdateForm',
  component: GoalUpdateForm,
  args: { goal: publicGoalFixture.goal, onSubmit: fn() },
  render: (args) => (
    <div className="max-w-sm">
      <GoalUpdateForm {...args} />
    </div>
  ),
} satisfies Meta<typeof GoalUpdateForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** A plain number goal with no supporter count yet. */
export const NumberGoal: Story = { args: { goal: { ...publicGoalFixture.goal, format: 'number', currency: null, supporters: null, name: 'Sign-ups' } } }
export const Pending: Story = { args: { isPending: true } }
