import type { Meta, StoryObj } from '@storybook/react-vite'
import { ElementIcon } from './element-icon'
import { ELEMENTS } from '@/lib/mjml'

const meta = {
  title: 'Builder/ElementIcon',
  component: ElementIcon,
  tags: ['autodocs'],
  args: { tag: 'mj-text' },
} satisfies Meta<typeof ElementIcon>
export default meta
type Story = StoryObj<typeof meta>

export const Text: Story = {}
/** Every element of the catalogue, a comment, raw text and an unknown tag. */
export const All: Story = {
  render: () => (
    <ul className="grid grid-cols-2 gap-2 text-sm">
      {ELEMENTS.map((e) => (
        <li key={e.tag} className="flex items-center gap-2">
          <ElementIcon tag={e.tag} />
          {e.label}
        </li>
      ))}
      <li className="flex items-center gap-2">
        <ElementIcon node={{ kind: 'raw', what: 'comment', path: [0], start: 0, end: 0 }} />
        Comment
      </li>
      <li className="flex items-center gap-2">
        <ElementIcon node={{ kind: 'raw', what: 'text', path: [0], start: 0, end: 0 }} />
        Text
      </li>
      <li className="flex items-center gap-2">
        <ElementIcon tag="mj-carousel" />
        mj-carousel
      </li>
    </ul>
  ),
}
