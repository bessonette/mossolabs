import type { Meta, StoryObj } from '@storybook/react-vite'
import { AgencySidebar } from './agency-sidebar'
import { agencyFixture } from '@/lib/fixtures'

const meta = {
  title: 'Agency/AgencySidebar',
  component: AgencySidebar,
  tags: ['autodocs'],
  parameters: { router: { initialEntries: ['/a/northwind-studio'] } },
  args: { agency: agencyFixture },
  decorators: [(Story) => <div className="lg:w-56"><Story /></div>],
} satisfies Meta<typeof AgencySidebar>
export default meta
type Story = StoryObj<typeof meta>

/** At the agency: an owner sees every page, Billing included. */
export const Owner: Story = {}
/** An admin sees every page but Billing. */
export const Admin: Story = { args: { agency: { ...agencyFixture, role: 'admin' } } }
/** A member sees Clients, Projects and Members only. */
export const Member: Story = { args: { agency: { ...agencyFixture, role: 'member' } } }
export const OnProjects: Story = { parameters: { router: { initialEntries: ['/a/northwind-studio/projects'] } } }
export const OnBilling: Story = { parameters: { router: { initialEntries: ['/a/northwind-studio/billing'] } } }

/** Inside a client: its sections in groups, and the way back. Projects is the client's home. */
export const InClient: Story = {
  args: { workspace: 'aurora-coffee' },
  parameters: { router: { initialEntries: ['/a/northwind-studio/w/aurora-coffee/projects'] } },
}
/** An email's editor counts as Emails. */
export const InClientInAnEmail: Story = {
  args: { workspace: 'aurora-coffee' },
  parameters: { router: { initialEntries: ['/a/northwind-studio/w/aurora-coffee/t/12'] } },
}
/** A project's own page still counts as the client's Projects. */
export const InClientOnAProject: Story = {
  args: { workspace: 'aurora-coffee' },
  parameters: { router: { initialEntries: ['/a/northwind-studio/w/aurora-coffee/projects/7'] } },
}
/** A member has no client Settings. */
export const InClientAsMember: Story = {
  args: { workspace: 'aurora-coffee', agency: { ...agencyFixture, role: 'member' } },
  parameters: { router: { initialEntries: ['/a/northwind-studio/w/aurora-coffee/blocks'] } },
}
