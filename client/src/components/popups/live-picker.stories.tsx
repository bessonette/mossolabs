import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { LivePicker } from './live-picker'
import { countdownsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Popups/LivePicker',
  component: LivePicker,
  args: { label: 'Countdown', value: null, onChange: fn(), options: countdownsFixture, manageHref: '/a/northwind-studio/w/aurora-coffee/countdowns' },
  decorators: [(Story) => <div className="w-72"><Story /></div>],
} satisfies Meta<typeof LivePicker>
export default meta
type Story = StoryObj<typeof meta>

export const Unchosen: Story = {}
export const Chosen: Story = { args: { value: 3 } }
/** The countdown it names was deleted. */
export const Deleted: Story = { args: { value: 99 } }
export const NoneYet: Story = { args: { options: [] } }
