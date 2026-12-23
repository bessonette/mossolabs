import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ExportMenu } from './export-menu'
import { Toaster } from '@/components/ui/sonner'
import { assetsFixture, blocksFixture, brandStyleFixture, overlayStyleFixture, templateFixture } from '@/lib/fixtures'

const withHero = templateFixture.mjml.replace(
  '<mj-text css-class="eyebrow"',
  '<mj-image src="asset:hero.jpg" alt="" />\n        <mj-text css-class="eyebrow"',
)
const source = { blocks: blocksFixture, brand: brandStyleFixture, overlay: overlayStyleFixture, subject: templateFixture.subject }

const meta = {
  title: 'Builder/ExportMenu',
  component: ExportMenu,
  tags: ['autodocs'],
  args: {
    name: 'December offer',
    source: { ...source, mjml: templateFixture.mjml },
    assets: assetsFixture,
    imageBaseUrl: null,
    onSetImageHost: fn(),
  },
  decorators: [(Story) => <><Story /><Toaster /></>],
} satisfies Meta<typeof ExportMenu>
export default meta
type Story = StoryObj<typeof meta>

/**
 * Copy the assembled MJML, or download it or the compiled HTML; the HTML without its html, head and
 * body tags; the text version (all in the browser). No images: nothing to say.
 */
export const Default: Story = {}
/** The email shows an image and no image host is set: the export uses the banded copies, and says so. */
export const BandedImages: Story = { args: { source: { ...source, mjml: withHero } } }
/** With an image host, images point there: nothing to say. */
export const ImageHostSet: Story = {
  args: { source: { ...source, mjml: withHero }, imageBaseUrl: 'https://cdn.aurora-coffee.example/email' },
}
