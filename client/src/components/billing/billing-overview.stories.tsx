import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BillingOverview } from './billing-overview'
import {
  activeBillingFixture,
  billingFixture,
  cancelledBillingFixture,
  compedBillingFixture,
  FIXED_NOW,
  lapsedBillingFixture,
  pastDueBillingFixture,
} from '@/lib/fixtures'

const meta = {
  title: 'Billing/BillingOverview',
  component: BillingOverview,
  tags: ['autodocs'],
  args: { billing: billingFixture, onManage: fn(), now: new Date(FIXED_NOW) },
} satisfies Meta<typeof BillingOverview>
export default meta
type Story = StoryObj<typeof meta>

/** In the trial: no Stripe customer yet, so no Manage billing. */
export const Trial: Story = {}
export const Active: Story = { args: { billing: activeBillingFixture, primary: true } }
export const Cancelled: Story = { args: { billing: cancelledBillingFixture, primary: true } }
export const PastDue: Story = { args: { billing: pastDueBillingFixture, primary: true } }
export const Comped: Story = { args: { billing: compedBillingFixture } }
export const CompedUntil: Story = { args: { billing: { ...compedBillingFixture, ends_at: '2027-03-31T23:59:59.000000Z' } } }
/** Read-only: no limits to count against; the plan picker below is the primary action. */
export const Lapsed: Story = { args: { billing: lapsedBillingFixture } }
export const Managing: Story = { args: { billing: activeBillingFixture, primary: true, isManaging: true } }
