import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ProfileForm } from './profile-form'
import { userFixture, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Settings/ProfileForm',
  component: ProfileForm,
  tags: ['autodocs'],
  args: { defaultValues: { name: userFixture.name, email: userFixture.email }, onSubmit: fn() },
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
} satisfies Meta<typeof ProfileForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Pending: Story = { args: { isPending: true } }
export const EmailTaken: Story = { args: { error: validationError({ email: 'The email has already been taken.' }) } }
