import type { Meta, StoryObj } from '@storybook/react-vite'
import { ImageUsage } from './image-usage'

const MB = 1024 * 1024

const meta = {
  title: 'Builder/ImageUsage',
  component: ImageUsage,
  tags: ['autodocs'],
  args: { used: 12.4 * MB },
} satisfies Meta<typeof ImageUsage>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Empty: Story = { args: { used: 0 } }
/** Past 90%, the bar turns red. */
export const NearlyFull: Story = { args: { used: 47.9 * MB } }
