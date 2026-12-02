import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ImageHostForm } from './image-host-form'
import { serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Builder/ImageHostForm',
  component: ImageHostForm,
  tags: ['autodocs'],
  args: { value: null, canEdit: true, onSubmit: fn() },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof ImageHostForm>
export default meta
type Story = StoryObj<typeof meta>

/** A manager, nothing set yet. */
export const NotSet: Story = {}
/** A manager, set: shows what an export does with it, and offers Clear. */
export const Set: Story = { args: { value: 'https://cdn.aurora-coffee.example/email' } }
export const Saving: Story = { args: { value: 'https://cdn.aurora-coffee.example/email', isPending: true } }
export const ServerFieldError: Story = {
  args: { error: validationError({ image_base_url: 'The image base url field must start with https://.' }) },
}
export const ServerError: Story = { args: { error: serverError } }
/** A member: read only. */
export const MemberSet: Story = { args: { canEdit: false, value: 'https://cdn.aurora-coffee.example/email' } }
export const MemberNotSet: Story = { args: { canEdit: false } }
