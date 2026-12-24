import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CountdownEmailDialog } from './countdown-email-dialog'
import type { CountdownLook } from '@/lib/api-client/types'
import { countdownsFixture, looksFixture, serverError, validationError } from '@/lib/fixtures'
import { GIF_FONT_INFO } from '@/lib/looks/countdown'
import { ApiError } from '@/lib/api'

/** A stand-in for the API's GIF: the look's colours, font and tiles, drawn as SVG (stories use no network). */
const drawn = (look: CountdownLook): Promise<Blob> => {
  const w = look.width
  const font = GIF_FONT_INFO[look.font].stack.replaceAll("'", '') || 'sans-serif'
  const tiles = look.layout === 'plain' ? '' : [0, 1, 2, 3].map((i) => `<rect x="${w * 0.05 + i * w * 0.23}" y="14" width="${w * 0.2}" height="60" rx="${look.radius}" fill="${look.tile}"${look.border ? ` stroke="${look.border}"` : ''}/>`).join('')
  const labels = look.labels ? `<text x="50%" y="88" font-family="${font}" font-size="12" font-weight="700" fill="${look.label_color}" text-anchor="middle">${look.labels.d}   ${look.labels.h}   ${look.labels.m}   ${look.labels.s}</text>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="104"><rect width="100%" height="100%" fill="${look.background}"/>${tiles}<text x="50%" y="62" font-family="${font}" font-size="${w / 9}" font-weight="700" fill="${look.color}" text-anchor="middle">03:04:00:30</text>${labels}</svg>`
  return Promise.resolve(new Blob([svg], { type: 'image/svg+xml' }))
}

const meta = {
  title: 'Popups/CountdownEmailDialog',
  component: CountdownEmailDialog,
  args: { open: true, onOpenChange: fn(), onSave: fn(), countdown: countdownsFixture[2], preview: drawn },
} satisfies Meta<typeof CountdownEmailDialog>
export default meta
type Story = StoryObj<typeof meta>

/** Not in an email yet: anyone who builds changes the look. */
export const Default: Story = {}
/** Opened in emails this month: the note says only managers change it. */
export const InEmails: Story = { args: { countdown: countdownsFixture[0] } }
/** With the client's brand colours a click away. */
export const WithBrand: Story = { args: { brand: { background: '#F3EEE7', color: '#2B211B', label_color: '#7A6A5E' } } }
export const Saving: Story = { args: { isPending: true } }
/** With saved looks to start from, and "Save as look". */
export const WithLooks: Story = { args: { looks: looksFixture, onSaveLook: fn(async (): Promise<unknown> => undefined), brand: { background: '#FFFFFF', color: '#16171A', accent: '#C8102E' } } }
/** A look with tiles: their colour, border, corners, split and shadow. */
export const Tiles: Story = {
  args: { countdown: { ...countdownsFixture[2], gif: { ...countdownsFixture[2].gif, layout: 'digits', tile: '#FFFFFF', background: '#C8102E', color: '#C8102E', label_color: '#FFFFFF', split: true, radius: 4, shadow: true, separator: 'none', font: 'lato-black' } } },
}
export const NotAManager: Story = {
  args: {
    countdown: countdownsFixture[0],
    error: new ApiError(403, 'This countdown is in emails opened in the last 30 days, so only owners and admins change when it ends, what it does then or how it looks. You can rename it.', {}),
  },
}
export const BadColour: Story = { args: { error: validationError({ 'gif.background': 'The gif.background field format is invalid.' }) } }
export const PreviewFails: Story = { args: { preview: () => Promise.reject(serverError) } }
