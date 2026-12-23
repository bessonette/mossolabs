import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { DisplayRulesDialog } from './display-rules-dialog'
import { popupRulesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/DisplayRulesDialog',
  component: DisplayRulesDialog,
  args: { open: true, onOpenChange: fn(), onApply: fn(), rules: popupRulesFixture },
} satisfies Meta<typeof DisplayRulesDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const SomePagesOnScroll: Story = {
  args: { rules: { ...popupRulesFixture, trigger: 'scroll', scroll: 40, pages: 'include', paths: ['/shop', '/shop/*'], frequency: 'once' } },
}
export const Scheduled: Story = {
  args: { rules: { ...popupRulesFixture, trigger: 'exit', starts_at: '2026-12-24T09:00:00Z', ends_at: '2026-12-31T23:00:00Z' } },
}
