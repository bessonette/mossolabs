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

/** An owner sees every section, Billing included. */
export const Owner: Story = {}
/** An admin sees every section but Billing. */
export const Admin: Story = { args: { agency: { ...agencyFixture, role: 'admin' } } }
export const OnMembers: Story = { parameters: { router: { initialEntries: ['/a/northwind-studio/members'] } } }
export const OnBilling: Story = { parameters: { router: { initialEntries: ['/a/northwind-studio/billing'] } } }
/** A member sees Workspaces and Members only. */
export const Member: Story = { args: { agency: { ...agencyFixture, role: 'member' } } }
