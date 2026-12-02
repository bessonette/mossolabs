import type { Meta, StoryObj } from '@storybook/react-vite'
import { CountTiles } from './count-tiles'
import { staffOverviewFixture } from '@/lib/fixtures'

const meta = {
  title: 'Staff/CountTiles',
  component: CountTiles,
  tags: ['autodocs'],
  args: { overview: staffOverviewFixture },
} satisfies Meta<typeof CountTiles>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Loading: Story = { args: { overview: undefined } }
