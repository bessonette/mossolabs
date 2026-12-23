import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ProjectFacts } from './project-facts'
import { peopleFixture, projectFixture } from '@/lib/fixtures'

const meta = {
  title: 'Projects/ProjectFacts',
  component: ProjectFacts,
  tags: ['autodocs'],
  args: { project: projectFixture, people: peopleFixture, onUpdate: fn() },
} satisfies Meta<typeof ProjectFacts>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Unset: Story = { args: { project: { status: 'on_hold', due_on: null, owner: null } } }
export const Disabled: Story = { args: { disabled: true } }
