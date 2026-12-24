import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TurnstileForm } from './turnstile-form'
import { validationError } from '@/lib/fixtures'

const meta = {
  title: 'Popups/TurnstileForm',
  component: TurnstileForm,
  args: { siteKey: null, onSubmit: fn(), onRemove: fn() },
} satisfies Meta<typeof TurnstileForm>
export default meta
type Story = StoryObj<typeof meta>

export const Off: Story = {}
export const On: Story = { args: { siteKey: '0x4AAAAAAAB1c2d3e4f5g6h7' } }
export const Checking: Story = { args: { isPending: true } }
export const TurningOff: Story = { args: { siteKey: '0x4AAAAAAAB1c2d3e4f5g6h7', isRemoving: true } }
export const UnknownSecret: Story = {
  args: { error: validationError({ secret: 'Cloudflare does not recognise this secret key. Copy it again from the widget in Cloudflare.' }) },
}
