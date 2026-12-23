import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { PopupEditor } from './popup-editor'
import { countdownsFixture, goalsFixture, popupDocumentFixture } from '@/lib/fixtures'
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

/** A bar with a countdown and a goal, as the site will show them. */
export const WithLiveElements: Story = {
  args: {
    kind: 'bar_top',
    live: { countdowns: [{ ...countdownsFixture[0], ends_at: '2099-01-01T00:00:00.000000Z' }, countdownsFixture[1]], goals: goalsFixture },
    manage: { countdowns: '/a/northwind-studio/w/aurora-coffee/countdowns', goals: '/a/northwind-studio/w/aurora-coffee/goals' },
    data: {
      root: { props: { ...starterDocument('bar_top', FALLBACK_DEFAULTS).root.props } },
      content: [
        { type: 'Text', props: { id: 'Text-1', text: 'Winter sale ends in', size: 15, color: '', align: '' } },
        { type: 'Countdown', props: { id: 'Countdown-1', countdown: 3, units: 'dhms', labels: true, dayLabel: 'Days', hourLabel: 'Hours', minuteLabel: 'Min', secondLabel: 'Sec', size: 20, color: '', labelColor: '', background: '', align: '' } },
        { type: 'Goal', props: { id: 'Goal-1', goal: 7, text: '{current} raised of {target}', position: 'below', height: 8, barColor: '#16171a', trackColor: '', color: '', radius: 0, align: '' } },
      ],
    },
  },
}
