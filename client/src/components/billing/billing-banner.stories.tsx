import type { Meta, StoryObj } from '@storybook/react-vite'
import { BillingBanner } from './billing-banner'
import { FIXED_NOW, billingSummaryFixture, lapsedSummaryFixture, pastDueSummaryFixture, trialSummaryFixture } from '@/lib/fixtures'

const meta = {
  title: 'Billing/BillingBanner',
  component: BillingBanner,
  tags: ['autodocs'],
  args: { billing: trialSummaryFixture, agencySlug: 'northwind-studio', isOwner: true, now: new Date(FIXED_NOW) },
} satisfies Meta<typeof BillingBanner>
export default meta
type Story = StoryObj<typeof meta>

/** Three days left: owners get a link to Billing. */
export const TrialEndingOwner: Story = {}
export const TrialEndingMember: Story = { args: { isOwner: false } }
export const TrialEndsToday: Story = { args: { billing: { ...trialSummaryFixture, ends_at: '2026-11-25T20:00:00.000000Z' } } }
export const PastDueOwner: Story = { args: { billing: pastDueSummaryFixture } }
export const PastDueMember: Story = { args: { billing: pastDueSummaryFixture, isOwner: false } }
export const LapsedOwner: Story = { args: { billing: lapsedSummaryFixture } }
export const LapsedMember: Story = { args: { billing: lapsedSummaryFixture, isOwner: false } }
/** Renders nothing: comped, active, or a trial with more than five days left. */
export const Comped: Story = { args: { billing: billingSummaryFixture } }
export const LongTrial: Story = { args: { billing: { ...trialSummaryFixture, ends_at: '2026-12-08T15:00:00.000000Z' } } }
