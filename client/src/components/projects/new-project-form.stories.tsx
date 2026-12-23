import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { NewProjectForm } from './new-project-form'
import { peopleFixture, validationError } from '@/lib/fixtures'
import { parseDeliverables, toDrafts } from '@/lib/projects'

const meta = {
  title: 'Projects/NewProjectForm',
  component: NewProjectForm,
  tags: ['autodocs'],
  args: { people: peopleFixture, onSubmit: fn(), onCancel: fn() },
  decorators: [(Story) => <div className="max-w-3xl"><Story /></div>],
} satisfies Meta<typeof NewProjectForm>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}
export const WithDeliverables: Story = { args: { initialRows: toDrafts(parseDeliverables('3x email\nDonation form\nSupporter survey')) } }
export const Pending: Story = { args: { isPending: true } }
export const ServerError: Story = {
  args: { error: validationError({ name: 'The name field is required.', 'deliverables.0.name': 'The deliverables.0.name field is required.' }) },
}
