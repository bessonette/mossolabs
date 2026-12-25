import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TaskFilterBar, type TaskFilterBarProps } from './task-filter-bar'
import { peopleFixture } from '@/lib/fixtures'

function Bar(props: TaskFilterBarProps) {
  const [value, setValue] = useState(props.value)
  return (
    <TaskFilterBar
      {...props}
      value={value}
      onChange={(next) => {
        props.onChange(next)
        setValue((v) => ({ ...v, ...next }))
      }}
    />
  )
}

const meta = {
  title: 'Projects/TaskFilterBar',
  component: TaskFilterBar,
  args: { value: {}, onChange: fn(), people: peopleFixture },
  render: (args) => <Bar {...args} />,
} satisfies Meta<typeof TaskFilterBar>
export default meta
type Story = StoryObj<typeof meta>

/** A client's tasks: who and which stage. */
export const Client: Story = {}
/** The agency's board: which client and project too. */
export const Agency: Story = {
  args: {
    value: { workspace: 'aurora-coffee', overdue: true },
    clients: [
      { slug: 'aurora-coffee', name: 'Aurora Coffee' },
      { slug: 'fjord-outdoor', name: 'Fjord Outdoor' },
    ],
    projects: [
      { id: 1, name: 'Winter roast launch', workspace: { slug: 'aurora-coffee' } },
      { id: 2, name: 'Spring menu', workspace: { slug: 'aurora-coffee' } },
      { id: 3, name: 'Winter catalogue', workspace: { slug: 'fjord-outdoor' } },
    ],
  },
}
