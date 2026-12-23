import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CountdownDialog } from './countdown-dialog'
import { countdownsFixture, forbiddenError, serverError, validationError } from '@/lib/fixtures'

const meta = {
  title: 'Popups/CountdownDialog',
  component: CountdownDialog,
  args: { open: true, onOpenChange: fn(), onSubmit: fn() },
} satisfies Meta<typeof CountdownDialog>
export default meta
type Story = StoryObj<typeof meta>

export const New: Story = {}
/** On a live pop-up: the note says who may change when it ends. */
export const EditLive: Story = { args: { countdown: countdownsFixture[0] } }
export const EditEvergreen: Story = { args: { countdown: countdownsFixture[1] } }
export const Saving: Story = { args: { countdown: countdownsFixture[1], isPending: true } }
export const NotAManager: Story = { args: { countdown: countdownsFixture[0], error: forbiddenError } }
export const EndMissing: Story = { args: { error: validationError({ ends_at: 'The end field is required when mode is deadline.' }) } }
export const ServerError: Story = { args: { error: serverError } }
