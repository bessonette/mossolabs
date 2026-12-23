import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { StageDates } from './stage-dates'
import { projectFixture } from '@/lib/fixtures'

const meta = {
  title: 'Projects/StageDates',
  component: StageDates,
  tags: ['autodocs'],
  args: { value: projectFixture.stage_dates, onChange: fn() },
} satisfies Meta<typeof StageDates>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Empty: Story = { args: { value: { copy: null, design: null, build: null, review: null } } }
export const WithDescription: Story = { args: { description: 'New checklist tasks take these dates. Tasks that exist keep theirs.' } }
export const Interactive: Story = {
  render: (args) => {
    const [value, setValue] = useState(args.value)
    return <StageDates {...args} value={value} onChange={setValue} />
  },
}
