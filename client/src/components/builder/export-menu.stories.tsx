import type { Meta, StoryObj } from '@storybook/react-vite'
import { ExportMenu } from './export-menu'
import { Toaster } from '@/components/ui/sonner'
import { blocksFixture, brandStyleFixture, overlayStyleFixture, templateFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/ExportMenu',
  component: ExportMenu,
  tags: ['autodocs'],
  args: {
    name: 'December offer',
    source: { mjml: templateFixture.mjml, blocks: blocksFixture, brand: brandStyleFixture, overlay: overlayStyleFixture, subject: templateFixture.subject },
  },
  decorators: [(Story) => <><Story /><Toaster /></>],
} satisfies Meta<typeof ExportMenu>
export default meta
type Story = StoryObj<typeof meta>

/** Copy the assembled MJML, or download it or the compiled HTML (all in the browser). */
export const Default: Story = {}
