import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { GoalEmailDialog } from './goal-email-dialog'
import type { GoalImageLook } from '@/lib/api-client/types'
import { goalLooksFixture, goalsFixture, serverError, validationError } from '@/lib/fixtures'
import { fontStackOf } from '@/lib/looks/countdown'
import { ApiError } from '@/lib/api'

/** A stand-in for the API's PNG: the look's colours, font and shape, drawn as SVG (stories use no network). */
const drawn = (look: GoalImageLook): Promise<Blob> => {
  const w = look.width
  const font = fontStackOf(look.font).stack.replaceAll("'", '') || 'sans-serif'
  const shape =
    look.shape === 'ring'
      ? `<circle cx="70" cy="60" r="44" fill="none" stroke="${look.track}" stroke-width="${look.height}"/><circle cx="70" cy="60" r="44" fill="none" stroke="${look.fill}" stroke-width="${look.height}" stroke-dasharray="172 277" transform="rotate(-90 70 60)"/>`
      : `<rect x="20" y="52" width="${w - 40}" height="${look.height}" rx="${look.radius}" fill="${look.track}"/><rect x="20" y="52" width="${(w - 40) * 0.62}" height="${look.height}" rx="${look.radius}" fill="${look.fill}"/>`
  const text = look.text ? `<text x="${look.shape === 'ring' ? 140 : 20}" y="36" font-family="${font}" font-size="18" font-weight="700" fill="${look.color}">$3,120 raised of $5,000</text>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="120"><rect width="100%" height="100%" fill="${look.background}"/>${shape}${text}</svg>`
  return Promise.resolve(new Blob([svg], { type: 'image/svg+xml' }))
}

const meta = {
  title: 'Popups/GoalEmailDialog',
  component: GoalEmailDialog,
  args: { open: true, onOpenChange: fn(), onSave: fn(), goal: goalsFixture[1], preview: drawn },
} satisfies Meta<typeof GoalEmailDialog>
export default meta
type Story = StoryObj<typeof meta>

/** Not in an email yet: anyone who builds changes the look. */
export const Default: Story = {}
/** Opened in emails this month: the note says only managers change it. */
export const InEmails: Story = { args: { goal: goalsFixture[0] } }
/** With the client's brand colours a click away. */
export const WithBrand: Story = { args: { brand: { background: '#F3EEE7', color: '#2B211B', label_color: '#7A6A5E', accent: '#C8102E' } } }
/** A ring: its own width and size. */
export const Ring: Story = { args: { goal: { ...goalsFixture[1], image: { ...goalsFixture[1].image, shape: 'ring', height: 12 } } } }
export const Saving: Story = { args: { isPending: true } }
export const WithLooks: Story = { args: { looks: goalLooksFixture, onSaveLook: fn(() => Promise.resolve()) } }
export const NotAManager: Story = {
  args: { goal: goalsFixture[0], error: new ApiError(403, 'This goal is in emails opened in the last 30 days, so only owners and admins change how its image looks. You can change its numbers.', {}) },
}
export const BadColour: Story = { args: { error: validationError({ 'image.fill': 'The image.fill field format is invalid.' }) } }
export const PreviewFails: Story = { args: { preview: () => Promise.reject(serverError) } }
