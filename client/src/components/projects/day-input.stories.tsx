import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { DayInput } from './day-input'

const meta = {
  title: 'Projects/DayInput',
  component: DayInput,
  tags: ['autodocs'],
  args: { value: '2026-12-10', onCommit: fn(), 'aria-label': 'Due date' },
} satisfies Meta<typeof DayInput>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Empty: Story = { args: { value: null } }
export const Small: Story = { args: { size: 'sm' } }
/** Controlled, as the project page uses it. */
export const Controlled: Story = {
  render: (args) => {
    const [value, setValue] = useState<string | null>(args.value)
    return (
      <div className="flex items-center gap-3">
        <DayInput {...args} value={value} onCommit={setValue} />
        <span className="font-mono text-sm">{value ?? 'null'}</span>
      </div>
    )
  },
}
