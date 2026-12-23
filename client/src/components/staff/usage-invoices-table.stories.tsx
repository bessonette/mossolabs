import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { UsageInvoicesTable } from './usage-invoices-table'
import { heldUsageInvoicesFixture, usageInvoicesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Staff/UsageInvoicesTable',
  component: UsageInvoicesTable,
  args: { invoices: heldUsageInvoicesFixture, onRelease: fn(), onWaive: fn() },
} satisfies Meta<typeof UsageInvoicesTable>
export default meta
type Story = StoryObj<typeof meta>

export const Waiting: Story = {}
export const Sending: Story = { args: { pendingId: heldUsageInvoicesFixture[0].id } }
export const Decided: Story = { args: { invoices: usageInvoicesFixture.map((u) => ({ ...u, agency: { id: 2, name: 'Harbour & Co', slug: 'harbour-co' } })) } }
