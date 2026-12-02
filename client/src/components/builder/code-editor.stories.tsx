import { useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CodeEditor, type CodeEditorHandle } from './code-editor'
import { Button } from '@/components/ui/button'
import { templateFixture, brandStyleFixture } from '@/lib/fixtures'

const meta = {
  title: 'Builder/CodeEditor',
  component: CodeEditor,
  tags: ['autodocs'],
  args: { value: templateFixture.mjml, language: 'mjml', label: 'MJML', onChange: fn() },
  decorators: [(Story) => <div className="h-96 border"><Story /></div>],
} satisfies Meta<typeof CodeEditor>
export default meta
type Story = StoryObj<typeof meta>

/** MJML, with completion of the mj-* tags and their attributes (type `<mj-`). */
export const Mjml: Story = {}
export const Css: Story = { args: { value: brandStyleFixture.css, language: 'css', label: 'CSS' } }
export const ReadOnlyHtml: Story = {
  args: { value: '<!doctype html>\n<html>\n  <body>\n    <p>Compiled email</p>\n  </body>\n</html>\n', language: 'html', label: 'Compiled HTML', readOnly: true },
}
/** The handle: insert at the cursor and go to a line, as the insert-block menu and the issues panel do. */
export const Handle: Story = {
  render: (args) => {
    const ref = useRef<CodeEditorHandle>(null)
    const [value, setValue] = useState(args.value)
    return (
      <div className="flex h-full flex-col">
        <div className="flex gap-2 border-b p-2">
          <Button size="sm" variant="outline" onClick={() => ref.current?.insert('<mj-include path="footer" />')}>
            Insert footer
          </Button>
          <Button size="sm" variant="outline" onClick={() => ref.current?.goToLine(9)}>
            Go to line 9
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <CodeEditor {...args} ref={ref} value={value} onChange={setValue} />
        </div>
      </div>
    )
  },
}
