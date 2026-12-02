import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { InsertImageMenu } from './insert-image-menu'
import { assetsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/InsertImageMenu',
  component: InsertImageMenu,
  tags: ['autodocs'],
  args: { assets: assetsFixture, onInsert: fn(), agency: 'northwind-studio', workspace: 'aurora-coffee' },
} satisfies Meta<typeof InsertImageMenu>
export default meta
type Story = StoryObj<typeof meta>

/** Picking an image inserts `<mj-image src="asset:NAME" alt="" />` at the cursor. */
export const Default: Story = {}
/** No images: a link to the Images tab. */
export const NoImages: Story = { args: { assets: [] } }
