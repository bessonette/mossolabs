import type { Meta, StoryObj } from '@storybook/react-vite'
import { UsageMeter } from './usage-meter'

const meta = {
  title: 'Billing/UsageMeter',
  component: UsageMeter,
  tags: ['autodocs'],
  args: { noun: 'workspaces', used: 3, limit: 10 },
  decorators: [(Story) => <div className="max-w-sm"><Story /></div>],
} satisfies Meta<typeof UsageMeter>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** At the limit: the bar turns to the error colour. */
export const Full: Story = { args: { used: 10 } }
export const Unlimited: Story = { args: { noun: 'members', used: 4, limit: null } }
export const OnePerson: Story = { args: { noun: 'members', used: 1, limit: 1 } }
/** A read-only agency has no plan: only the count. */
export const NoPlan: Story = { args: { limit: undefined } }
