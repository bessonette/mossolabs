import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TaskBoard, type TaskBoardProps } from './task-board'
import { agencyTasksFixture, workspaceTasksFixture } from '@/lib/fixtures'
import { movedTask } from '@/lib/projects'

/** Holds the tasks, so a drag or a menu move shows. */
function Board(props: TaskBoardProps) {
  const [tasks, setTasks] = useState(props.tasks)
  return (
    <TaskBoard
      {...props}
      tasks={tasks}
      onMove={(task, status) => {
        props.onMove(task, status)
        setTasks((all) => all.map((t) => (t.id === task.id ? movedTask(t, status) : t)))
      }}
    />
  )
}

const meta = {
  title: 'Projects/TaskBoard',
  component: TaskBoard,
  args: { agency: 'northwind-studio', tasks: agencyTasksFixture, doneDays: 14, onMove: fn() },
  render: (args) => <Board {...args} />,
} satisfies Meta<typeof TaskBoard>
export default meta
type Story = StoryObj<typeof meta>

/** The agency's board: every client's tasks, each card naming its client. */
export const Agency: Story = { args: { showClient: true } }
/** One client's board. */
export const Client: Story = { args: { tasks: workspaceTasksFixture } }
export const Empty: Story = { args: { tasks: [] } }
export const ReadOnly: Story = { args: { showClient: true, disabled: true } }
