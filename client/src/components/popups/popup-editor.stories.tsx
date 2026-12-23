import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { PopupEditor } from './popup-editor'
import { popupDocumentFixture } from '@/lib/fixtures'
import { FALLBACK_DEFAULTS, starterDocument } from '@/lib/popups'

const meta = {
  title: 'Popups/PopupEditor',
  component: PopupEditor,
  parameters: { layout: 'fullscreen' },
  args: { data: popupDocumentFixture, kind: 'modal', onChange: fn() },
  decorators: [(Story) => <div className="flex h-[48rem] flex-col"><Story /></div>],
} satisfies Meta<typeof PopupEditor>
export default meta
type Story = StoryObj<typeof meta>

export const Modal: Story = {}
export const TopBar: Story = { args: { kind: 'bar_top', data: starterDocument('bar_top', FALLBACK_DEFAULTS) } }
export const SlideIn: Story = { args: { kind: 'slide_in', data: starterDocument('slide_in', FALLBACK_DEFAULTS) } }
