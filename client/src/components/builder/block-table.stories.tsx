import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BlockTable } from './block-table'
import { Toaster } from '@/components/ui/sonner'
import { blocksFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/BlockTable',
  component: BlockTable,
  tags: ['autodocs'],
  args: { agency: 'northwind-studio', workspace: 'aurora-coffee', blocks: blocksFixture, onDelete: fn() },
  decorators: [(Story) => <><Story /><Toaster /></>],
} satisfies Meta<typeof BlockTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
