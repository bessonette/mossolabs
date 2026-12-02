import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ProjectForm } from './project-form'
import { projectFixture, serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Projects/ProjectForm',
  component: ProjectForm,
  tags: ['autodocs'],
  args: { onSubmit: fn(), onCancel: fn() },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof ProjectForm>
export default meta
type Story = StoryObj<typeof meta>

export const Create: Story = { args: { submitLabel: 'Create project' } }
export const Edit: Story = { args: { defaultValues: projectFixture, submitLabel: 'Save changes' } }
export const Pending: Story = { args: { defaultValues: projectFixture, isPending: true } }
export const ServerFieldError: Story = {
  args: { defaultValues: projectFixture, error: validationError({ name: 'The name field must not be greater than 255 characters.' }) },
}
export const ServerError: Story = { args: { defaultValues: projectFixture, error: serverError } }
