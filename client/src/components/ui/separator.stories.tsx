import type { Meta, StoryObj } from '@storybook/react-vite'
import { Separator } from './separator'

const meta = {
  title: 'UI/Separator',
  component: Separator,
  tags: ['autodocs'],
} satisfies Meta<typeof Separator>
export default meta
type Story = StoryObj<typeof meta>

export const Horizontal: Story = {
  render: () => (
    <div className="w-72 text-sm">
      <p>Above</p>
      <Separator className="my-3" />
      <p>Below</p>
    </div>
  ),
}
export const Vertical: Story = {
  render: () => (
    <div className="flex h-5 items-center gap-3 text-sm">
      <span>Projects</span>
      <Separator orientation="vertical" />
      <span>About</span>
    </div>
  ),
}
