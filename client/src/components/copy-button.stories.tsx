import type { Meta, StoryObj } from '@storybook/react-vite'
import { CopyButton } from './copy-button'
import { Toaster } from './ui/sonner'

const meta = {
  title: 'Actions/CopyButton',
  component: CopyButton,
  tags: ['autodocs'],
  args: { value: 'https://mossolabs.localhost/invites/pQ7x' },
  decorators: [(Story) => <><Story /><Toaster /></>],
} satisfies Meta<typeof CopyButton>
export default meta
type Story = StoryObj<typeof meta>

export const WithLabel: Story = { args: { label: 'Copy link' } }
export const IconOnly: Story = { args: { srLabel: 'Copy invite link' } }
