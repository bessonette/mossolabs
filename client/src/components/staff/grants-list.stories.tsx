import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GrantsList } from './grants-list'
import { grantsFixture } from '@/lib/fixtures'

const meta = {
  title: 'Staff/GrantsList',
  component: GrantsList,
  tags: ['autodocs'],
  args: { grants: grantsFixture, onRevoke: fn() },
} satisfies Meta<typeof GrantsList>
export default meta
type Story = StoryObj<typeof meta>

/** The active grant first, then a revoked one and one that ended by itself. */
export const Default: Story = {}
export const ReadOnly: Story = { args: { onRevoke: undefined } }
