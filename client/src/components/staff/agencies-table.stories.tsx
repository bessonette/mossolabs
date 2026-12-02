import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { AgenciesTable } from './agencies-table'
import { staffAgenciesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Staff/AgenciesTable',
  component: AgenciesTable,
  tags: ['autodocs'],
  args: { agencies: staffAgenciesFixture, onManagePlan: fn() },
} satisfies Meta<typeof AgenciesTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Stale: Story = { args: { stale: true } }
export const WithoutActions: Story = { args: { onManagePlan: undefined } }
