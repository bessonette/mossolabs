import type { Meta, StoryObj } from '@storybook/react-vite'
import { AgencyHeader } from './agency-header'
import { agencyFixture } from '@/lib/fixtures'

const meta = {
  title: 'Agency/AgencyHeader',
  component: AgencyHeader,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', router: { initialEntries: ['/a/northwind-studio'] } },
  args: { agency: agencyFixture },
} satisfies Meta<typeof AgencyHeader>
export default meta
type Story = StoryObj<typeof meta>

/** An owner or admin sees every section. */
export const Manager: Story = {}
export const OnMembers: Story = { parameters: { router: { initialEntries: ['/a/northwind-studio/members'] } } }
/** A member sees Workspaces and Members only. */
export const Member: Story = { args: { agency: { ...agencyFixture, role: 'member' } } }
