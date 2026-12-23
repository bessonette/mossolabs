import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { SampleData, type SampleDataProps } from './sample-data'

function Stateful(props: SampleDataProps) {
  const [on, setOn] = useState(props.on)
  const [data, setData] = useState(props.data)
  return <SampleData {...props} on={on} onToggle={setOn} data={data} onSave={async (d) => setData(d)} />
}

const meta = {
  title: 'Builder/SampleData',
  component: SampleData,
  tags: ['autodocs'],
  args: {
    data: [{ tag: '{{ first_name }}', value: 'Ada' }, { tag: '*|UNSUB|*', value: 'https://example.com/unsubscribe' }],
    on: true,
    onToggle: fn(),
    onSave: fn(async () => undefined),
    detected: ['{{ first_name }}', '{{ order.total }}', '*|UNSUB|*'],
  },
  render: (args) => <Stateful {...args} />,
} satisfies Meta<typeof SampleData>
export default meta
type Story = StoryObj<typeof meta>

/** On: the preview shows the values. The cog opens the list. */
export const On: Story = {}
export const Off: Story = { args: { on: false } }
/** A client with no sample data yet: only the cog does something. */
export const Empty: Story = { args: { data: [], on: false } }
/** The list, with a tag from the email that has no value yet on offer. */
export const Editing: Story = { args: { defaultOpen: true } }
