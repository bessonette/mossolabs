import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { InsertBlockMenu } from './insert-block-menu'
import { blocksFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/InsertBlockMenu',
  component: InsertBlockMenu,
  tags: ['autodocs'],
  args: { blocks: blocksFixture, onInsert: fn() },
} satisfies Meta<typeof InsertBlockMenu>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const NoBlocks: Story = { args: { blocks: [] } }
