import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ApiTokenForm } from './api-token-form'
import { agenciesFixture, serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Settings/ApiTokenForm',
  component: ApiTokenForm,
  tags: ['autodocs'],
  args: { agencies: agenciesFixture, onSubmit: fn() },
  decorators: [(Story) => <div className="max-w-lg"><Story /></div>],
} satisfies Meta<typeof ApiTokenForm>
export default meta
type Story = StoryObj<typeof meta>

/** Several agencies: the user chooses one. */
export const Default: Story = {}
/** One agency: it is preselected. */
export const OneAgency: Story = { args: { agencies: agenciesFixture.slice(0, 1) } }
export const Pending: Story = { args: { isPending: true } }
export const NotYourAgency: Story = { args: { error: validationError({ agency: 'Choose an agency you belong to.' }) } }
export const ServerError: Story = { args: { error: serverError } }
