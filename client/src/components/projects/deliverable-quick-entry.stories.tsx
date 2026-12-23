import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { DeliverableQuickEntry } from './deliverable-quick-entry'
import { parseDeliverables, toDrafts, type DeliverableDraft } from '@/lib/projects'

const meta = {
  title: 'Projects/DeliverableQuickEntry',
  component: DeliverableQuickEntry,
  tags: ['autodocs'],
  args: { text: '', rows: [], onTextChange: fn(), onRowsChange: fn() },
} satisfies Meta<typeof DeliverableQuickEntry>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}
/** Typed, not yet added: the button says how many rows it makes. */
export const Typed: Story = { args: { text: '3x email\nDonation form\nSupporter survey' } }
export const WithRows: Story = { args: { rows: toDrafts(parseDeliverables('3 emails\nDonation form\nWeb banner')) } }
export const RowError: Story = { args: { rows: toDrafts([{ name: '', kind: 'other' }]), error: 'Give every deliverable a name.' } }
/** Live: type, add, edit. */
export const Interactive: Story = {
  render: () => {
    const [text, setText] = useState('3x email\nDonation form')
    const [rows, setRows] = useState<DeliverableDraft[]>([])
    return <DeliverableQuickEntry text={text} onTextChange={setText} rows={rows} onRowsChange={setRows} />
  },
}
