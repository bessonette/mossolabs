import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { WaiveUsageDialog } from './waive-usage-dialog'
import { heldUsageInvoicesFixture, serverError } from '@/lib/fixtures'

const meta = {
  title: 'Staff/WaiveUsageDialog',
  component: WaiveUsageDialog,
  args: { invoice: heldUsageInvoicesFixture[0], onOpenChange: fn(), onWaive: fn() },
} satisfies Meta<typeof WaiveUsageDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Sending: Story = { args: { isPending: true } }
export const Failed: Story = { args: { error: serverError } }
