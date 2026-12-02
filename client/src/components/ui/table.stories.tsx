import type { Meta, StoryObj } from '@storybook/react-vite'
import { StatusBadge } from '../status-badge'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from './table'

const ROWS = [
  { name: 'Olivia Owner', role: 'owner', updated: 'Nov 22, 2026' },
  { name: 'Adam Admin', role: 'admin', updated: 'Nov 18, 2026' },
  { name: 'Mia Member', role: 'member', updated: 'Mar 3, 2026' },
]

const meta = {
  title: 'UI/Table',
  component: Table,
  tags: ['autodocs'],
} satisfies Meta<typeof Table>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: (args) => (
    <Table {...args}>
      <TableCaption>Agency members</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Role</TableHead>
          <TableHead className="text-right">Joined</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((r) => (
          <TableRow key={r.name}>
            <TableCell className="font-medium">{r.name}</TableCell>
            <TableCell><StatusBadge kind="role" value={r.role} /></TableCell>
            <TableCell className="text-right tabular-nums">{r.updated}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
}
