import type { Meta, StoryObj } from '@storybook/react-vite'
import { MarkdownView } from './markdown-view'
import { docFixture } from '@/lib/fixtures'

const meta = {
  title: 'Knowledge/MarkdownView',
  component: MarkdownView,
  tags: ['autodocs'],
  args: { children: docFixture.body, className: 'max-w-3xl' },
} satisfies Meta<typeof MarkdownView>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** Raw HTML is text, and a `javascript:` link has no address. */
export const MarkupAsText: Story = {
  args: { children: '<script>alert(1)</script>\n\nHi <b onclick="x()">there</b>. [A script link](javascript:alert(1))' },
}
export const Code: Story = {
  args: { children: 'A block:\n\n```html\n<mj-button href="var(--cta-url)">Shop</mj-button>\n```\n\nAnd `inline code`.' },
}
