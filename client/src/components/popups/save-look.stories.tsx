import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { SaveLook } from './save-look'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Popups/SaveLook',
  component: SaveLook,
  args: { onSave: fn(async (): Promise<unknown> => undefined) },
} satisfies Meta<typeof SaveLook>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** The name is taken: the API's message shows under the field (click the button, type, save). */
export const NameTaken: Story = { args: { onSave: fn(async (): Promise<unknown> => Promise.reject(validationError({ name: 'This client already has a look by that name.' }))) } }
export const Disabled: Story = { args: { disabled: true } }
