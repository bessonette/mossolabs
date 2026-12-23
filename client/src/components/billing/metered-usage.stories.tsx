import type { Meta, StoryObj } from '@storybook/react-vite'
import { MeteredUsage } from './metered-usage'
import { meteredFixture, meteredOverFixture, usageMonthsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Billing/MeteredUsage',
  component: MeteredUsage,
  args: { meter: meteredFixture, status: 'active', currency: 'usd', history: [] },
} satisfies Meta<typeof MeteredUsage>
export default meta
type Story = StoryObj<typeof meta>

export const WithinTheAllowance: Story = {}
export const Over: Story = { args: { meter: meteredOverFixture, history: usageMonthsFixture } }
/** Subscribed on the 20th: the trial's views are shown, not counted. */
export const AfterTrial: Story = { args: { meter: { ...meteredOverFixture, used: 112_000, billable: 52_000, overage: 2000, units: 2, amount: 400 } } }
export const Trial: Story = { args: { meter: { ...meteredFixture, used: 1840, billed: false }, status: 'trial' } }
export const Comped: Story = { args: { meter: { ...meteredOverFixture, billed: false }, status: 'comped' } }
export const Unlimited: Story = { args: { meter: { ...meteredFixture, included: null, review_at: null, used: 1_204_330 } } }
