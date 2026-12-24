import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { DocEditor } from './doc-editor'
import { ApiError } from '@/lib/api'
import { docFixture } from '@/lib/fixtures'

const meta = {
  title: 'Knowledge/DocEditor',
  component: DocEditor,
  tags: ['autodocs'],
  args: { doc: { title: docFixture.title, body: docFixture.body }, onSave: fn(), onCancel: fn(), onDirtyChange: fn(), className: 'max-w-3xl' },
} satisfies Meta<typeof DocEditor>
export default meta
type Story = StoryObj<typeof meta>

export const Write: Story = {}
export const Preview: Story = { args: { defaultMode: 'preview' } }
/** A new doc: a title, nothing written yet. */
export const Empty: Story = { args: { doc: { title: 'Contacts', body: '' } } }
export const Saving: Story = { args: { isSaving: true } }
export const FieldError: Story = {
  args: {
    error: new ApiError(422, 'Keep a doc under 100,000 characters. Split it into two.', null, {
      body: ['Keep a doc under 100,000 characters. Split it into two.'],
    }),
  },
}
