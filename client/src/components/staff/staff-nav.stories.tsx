import type { Meta, StoryObj } from '@storybook/react-vite'
import { StaffNav } from './staff-nav'

const meta = {
  title: 'Staff/StaffNav',
  component: StaffNav,
  tags: ['autodocs'],
} satisfies Meta<typeof StaffNav>
export default meta
type Story = StoryObj<typeof meta>

export const OnOverview: Story = {}
export const OnInvites: Story = { parameters: { router: { initialEntries: ['/staff/invites'] } } }
