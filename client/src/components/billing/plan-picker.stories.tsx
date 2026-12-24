import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { PlanPicker } from './plan-picker'
import type { BillingInterval } from '@/lib/constants'
import { billingFixture, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Billing/PlanPicker',
  component: PlanPicker,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    plans: billingFixture.plans,
    usage: billingFixture.usage,
    currency: 'usd',
    interval: 'month',
    onIntervalChange: fn(),
    onChoose: fn(),
  },
  // The toggle works in the story.
  render: function Render(args) {
    const [interval, setInterval] = useState<BillingInterval>(args.interval)
    return <PlanPicker {...args} interval={interval} onIntervalChange={setInterval} />
  },
} satisfies Meta<typeof PlanPicker>
export default meta
type Story = StoryObj<typeof meta>

/** Four people in the agency, so Solo (one person) is disabled with the reason. */
export const Monthly: Story = {}
export const Yearly: Story = { args: { interval: 'year' } }
export const EverythingFits: Story = {
  args: {
    plans: billingFixture.plans.map((p) => ({ ...p, fits: true })),
    usage: { workspaces: { used: 1, limit: 10 }, members: { used: 1, limit: null }, submissions: { used: 0, limit: 5_000 } },
  },
}
export const OpeningCheckout: Story = { args: { pendingPlan: 'studio' } }
export const NotForSaleYet: Story = { args: { error: validationError({ plan: 'This plan cannot be bought yet. Contact us.' }) } }
