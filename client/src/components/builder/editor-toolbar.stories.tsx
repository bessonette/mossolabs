import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { EditorToolbar } from './editor-toolbar'
import { ExportMenu } from './export-menu'
import { InsertBlockMenu } from './insert-block-menu'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { blocksFixture, brandStyleFixture, templateFixture } from '@/lib/fixtures'

const back = (
  <a href="#templates" className="inline-flex items-center gap-1 hover:text-foreground">
    <ArrowLeft className="size-4" aria-hidden />
    Templates
  </a>
)

const meta = {
  title: 'Builder/EditorToolbar',
  component: EditorToolbar,
  tags: ['autodocs'],
  args: {
    back,
    name: 'Welcome',
    nameLabel: 'Template name',
    onNameChange: fn(),
    onSave: fn(),
    status: 'saved',
  },
} satisfies Meta<typeof EditorToolbar>
export default meta
type Story = StoryObj<typeof meta>

export const Saved: Story = {}
export const Dirty: Story = { args: { status: 'dirty' } }
export const Saving: Story = { args: { status: 'saving' } }
export const NameError: Story = { args: { name: '', status: 'dirty', nameError: 'The name field is required.' } }
/** As the template editor fills it. */
export const Template: Story = {
  args: {
    status: 'dirty',
    controls: (
      <>
        <Button variant="ghost" size="sm">
          Details
          <ChevronDown />
        </Button>
        <NativeSelect size="sm" aria-label="Overlay" className="w-40" options={[{ value: '', label: 'Brand only' }, { value: '2', label: 'Holiday' }]} />
      </>
    ),
    actions: (
      <>
        <InsertBlockMenu blocks={blocksFixture} onInsert={fn()} />
        <ExportMenu source={{ mjml: templateFixture.mjml, blocks: blocksFixture, brand: brandStyleFixture }} name="Welcome" />
      </>
    ),
  },
}
