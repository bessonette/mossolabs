import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { PublishControls } from './publish-controls'
import { livePopupFixture, popupFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/PublishControls',
  component: PublishControls,
  args: { popup: popupFixture, dirty: false, canPublish: true, onRules: fn(), onStats: fn(), onPublish: fn(), onPause: fn() },
} satisfies Meta<typeof PublishControls>
export default meta
type Story = StoryObj<typeof meta>

export const Draft: Story = {}
export const DraftUnsaved: Story = { args: { dirty: true } }
export const Live: Story = { args: { popup: livePopupFixture } }
export const LiveWithChanges: Story = { args: { popup: { ...livePopupFixture, has_unpublished_changes: true } } }
export const Publishing: Story = { args: { pending: 'publish' } }
export const Paused: Story = { args: { popup: { ...livePopupFixture, status: 'paused' } } }
export const Member: Story = { args: { popup: livePopupFixture, canPublish: false } }
