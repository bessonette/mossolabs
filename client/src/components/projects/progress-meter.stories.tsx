import type { Meta, StoryObj } from '@storybook/react-vite'
import { ProgressMeter } from './progress-meter'

const meta = {
  title: 'Projects/ProgressMeter',
  component: ProgressMeter,
  tags: ['autodocs'],
  args: { progress: { deliverables: 4, deliverables_done: 1, tasks: 9, tasks_done: 6 } },
} satisfies Meta<typeof ProgressMeter>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** Every task done, nothing signed off: the headline stays at 0. */
export const TasksDoneNothingSignedOff: Story = { args: { progress: { deliverables: 3, deliverables_done: 0, tasks: 12, tasks_done: 12 } } }
export const Empty: Story = { args: { progress: { deliverables: 0, deliverables_done: 0, tasks: 0, tasks_done: 0 } } }
/** In a list row. */
export const Small: Story = { args: { size: 'sm' }, decorators: [(Story) => <div className="w-56"><Story /></div>] }
