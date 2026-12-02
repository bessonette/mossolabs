import type { Meta, StoryObj } from '@storybook/react-vite'
import { StatusBadge } from '../status-badge'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from './table'

const ROWS = [
  { name: 'Website relaunch', status: 'active', updated: 'Nov 22, 2026' },
  { name: 'Quarterly report', status: 'draft', updated: 'Nov 18, 2026' },
  { name: 'Old intranet', status: 'archived', updated: 'Mar 3, 2026' },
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
      <TableCaption>Your projects</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Updated</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((r) => (
          <TableRow key={r.name}>
            <TableCell className="font-medium">{r.name}</TableCell>
            <TableCell><StatusBadge kind="project" value={r.status} /></TableCell>
            <TableCell className="text-right tabular-nums">{r.updated}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
}
