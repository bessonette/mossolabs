import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ImageGrid } from './image-grid'
import { Toaster } from '@/components/ui/sonner'
import { assetsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/ImageGrid',
  component: ImageGrid,
  tags: ['autodocs'],
  args: { assets: assetsFixture, onDelete: fn() },
  decorators: [(Story) => <><Story /><Toaster /></>],
} satisfies Meta<typeof ImageGrid>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const One: Story = { args: { assets: assetsFixture.slice(1, 2) } }
/** A long name truncates (the full name is in its title). */
export const LongName: Story = {
  args: { assets: [{ ...assetsFixture[1], name: 'aurora-coffee-december-offer-hero-image-final-v2-wide.jpg' }] },
}
