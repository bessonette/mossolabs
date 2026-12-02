import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { AccountMenu } from './account-menu'
import { staffUserFixture, userFixture } from '@/lib/fixtures'

const meta = {
  title: 'Layout/AccountMenu',
  component: AccountMenu,
  tags: ['autodocs'],
  args: { user: userFixture, onLogout: fn() },
  decorators: [(Story) => <div className="flex justify-end"><Story /></div>],
} satisfies Meta<typeof AccountMenu>
export default meta
type Story = StoryObj<typeof meta>

export const Member: Story = {}
export const Staff: Story = { args: { user: staffUserFixture } }
