import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { StyleList } from './style-list'
import { stylesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/StyleList',
  component: StyleList,
  tags: ['autodocs'],
  args: { agency: 'northwind-studio', workspace: 'aurora-coffee', styles: stylesFixture, usage: { 2: 1 }, onDelete: fn() },
} satisfies Meta<typeof StyleList>
export default meta
type Story = StoryObj<typeof meta>

/** The brand style first (no delete), then the overlays with their resolved colours. */
export const Default: Story = {}
export const BrandOnly: Story = { args: { styles: stylesFixture.slice(0, 1) } }
