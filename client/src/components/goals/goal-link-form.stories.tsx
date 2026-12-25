import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GoalLinkForm } from './goal-link-form'

const meta = {
  title: 'Goals/GoalLinkForm',
  component: GoalLinkForm,
  args: { onSubmit: fn() },
  render: (args) => (
    <div className="max-w-lg">
      <GoalLinkForm {...args} />
    </div>
  ),
} satisfies Meta<typeof GoalLinkForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Pending: Story = { args: { isPending: true } }
