import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { PopupStatsPanel } from './popup-stats'
import { popupStatsFixture, serverError } from '@/lib/fixtures'

const meta = {
  title: 'Popups/PopupStatsPanel',
  component: PopupStatsPanel,
  args: { stats: popupStatsFixture, days: 30, onDaysChange: fn() },
} satisfies Meta<typeof PopupStatsPanel>
export default meta
type Story = StoryObj<typeof meta>

export const ThirtyDays: Story = {}
export const Week: Story = {
  args: {
    days: 7,
    stats: (() => {
      const daily = popupStatsFixture.daily.slice(-7)
      const sum = (k: 'views' | 'clicks' | 'closes') => daily.reduce((n, d) => n + d[k], 0)
      return { days: 7, from: daily[0].day, to: daily[6].day, totals: { views: sum('views'), clicks: sum('clicks'), closes: sum('closes') }, daily }
    })(),
  },
}
export const NothingYet: Story = {
  args: {
    stats: { ...popupStatsFixture, totals: { views: 0, clicks: 0, closes: 0 }, daily: popupStatsFixture.daily.map((d) => ({ ...d, views: 0, clicks: 0, closes: 0 })) },
  },
}
export const Loading: Story = { args: { stats: undefined, isPending: true } }
export const Failed: Story = { args: { stats: undefined, error: serverError } }
