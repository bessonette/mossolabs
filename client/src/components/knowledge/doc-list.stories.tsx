import type { Meta, StoryObj } from '@storybook/react-vite'
import { DocList } from './doc-list'
import { docsFixture, FIXED_NOW } from '@/lib/fixtures'

const meta = {
  title: 'Knowledge/DocList',
  component: DocList,
  tags: ['autodocs'],
  args: { agency: 'northwind-studio', workspace: 'aurora-coffee', docs: docsFixture, now: new Date(FIXED_NOW) },
} satisfies Meta<typeof DocList>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** A title long enough to wrap, and an excerpt cut at two lines. */
export const Long: Story = {
  args: {
    docs: [
      {
        ...docsFixture[0],
        title: 'How we write subject lines, preheaders and the first line of every seasonal email',
        excerpt: docsFixture[0].excerpt.repeat(3).slice(0, 200) + '…',
      },
    ],
  },
}
export const Stale: Story = { args: { stale: true } }
