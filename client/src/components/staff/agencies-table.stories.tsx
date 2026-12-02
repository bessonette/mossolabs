import type { Meta, StoryObj } from '@storybook/react-vite'
import { AgenciesTable } from './agencies-table'
import { staffAgenciesFixture } from '@/lib/fixtures'

const meta = {
  title: 'Staff/AgenciesTable',
  component: AgenciesTable,
  tags: ['autodocs'],
  args: { agencies: staffAgenciesFixture },
} satisfies Meta<typeof AgenciesTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Stale: Story = { args: { stale: true } }
