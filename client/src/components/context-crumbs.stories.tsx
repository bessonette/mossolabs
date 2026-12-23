import type { Meta, StoryObj } from '@storybook/react-vite'
import { ContextCrumbs } from './context-crumbs'

const AGENCIES = [
  { slug: 'northwind-studio', name: 'Northwind Studio' },
  { slug: 'harbour-and-co', name: 'Harbour & Co' },
]
const CLIENTS = [
  { slug: 'aurora-coffee', name: 'Aurora Coffee' },
  { slug: 'fjord-outdoor', name: 'Fjord Outdoor' },
  { slug: 'lumen-bank', name: 'Lumen Bank' },
]

const meta = {
  title: 'Shell/ContextCrumbs',
  component: ContextCrumbs,
  tags: ['autodocs'],
  args: { agency: AGENCIES[0]!, agencies: AGENCIES, workspaces: CLIENTS },
} satisfies Meta<typeof ContextCrumbs>
export default meta
type Story = StoryObj<typeof meta>

/** At the agency: no client chosen yet. */
export const AtTheAgency: Story = {}
/** Inside a client: both parts name where you are, and each opens the others at its level. */
export const InAClient: Story = { args: { workspace: CLIENTS[0]! } }
/** Long names are cut, never wrapped: the top bar is one line. */
export const LongNames: Story = {
  args: {
    agency: { slug: 'x', name: 'The Northwind Studio for Direct Response Fundraising' },
    workspace: { slug: 'y', name: 'Aurora Coffee Roasters of Bergen and Trondheim' },
  },
}
/** A new agency. */
export const NoClients: Story = { args: { workspaces: [] } }
