import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TaskList } from './task-list'
import { deliverablesFixture, peopleFixture, projectFixture } from '@/lib/fixtures'
import { waitOptions } from '@/lib/projects'

const meta = {
  title: 'Projects/TaskList',
  component: TaskList,
  tags: ['autodocs'],
  args: {
    tasks: deliverablesFixture[1].tasks,
    people: peopleFixture,
    owner: 'Donation form',
    onToggle: fn(),
    onUpdate: fn(),
    onDelete: fn(),
    onAdd: fn(),
    waitable: waitOptions(projectFixture),
  },
} satisfies Meta<typeof TaskList>
export default meta
type Story = StoryObj<typeof meta>

/** "Test a submission" waits on an open task and is due before it: blocked, with a warning. */
export const Default: Story = {}
export const AllDone: Story = { args: { tasks: deliverablesFixture[0].tasks, owner: 'Welcome email' } }
/** The project's own tasks, with no stage. */
export const ProjectTasks: Story = { args: { tasks: projectFixture.tasks, owner: 'the project' } }
/** No tasks yet: only the add field. */
export const Empty: Story = { args: { tasks: [] } }
/** Read-only agency. */
export const Disabled: Story = { args: { disabled: true } }
