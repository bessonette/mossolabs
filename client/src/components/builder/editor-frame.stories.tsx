import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CodeEditor } from './code-editor'
import { EditorFrame } from './editor-frame'
import { EditorToolbar } from './editor-toolbar'
import { EmailPreview } from './email-preview'
import { IssuesPanel } from './issues-panel'
import { TemplateDetails } from './template-details'
import { blocksFixture, brandStyleFixture, templateFixture } from '@/lib/fixtures'
import { assemble, compile } from '@/lib/mjml'

const meta = {
  title: 'Builder/EditorFrame',
  component: EditorFrame,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    toolbar: <EditorToolbar back="← Templates" name="Welcome" nameLabel="Template name" onNameChange={fn()} onSave={fn()} status="dirty" />,
    code: <CodeEditor value={templateFixture.mjml} language="mjml" label="MJML" />,
    below: <IssuesPanel issues={[]} />,
    preview: null,
  },
  decorators: [(Story) => <div className="h-[720px]"><Story /></div>],
  loaders: [
    async () => {
      const { mjml } = assemble({ mjml: templateFixture.mjml, blocks: blocksFixture, brand: brandStyleFixture })
      return { html: (await compile(mjml)).html }
    },
  ],
  render: (args, { loaded }) => <EditorFrame {...args} preview={<EmailPreview html={(loaded as { html: string }).html} />} />,
} satisfies Meta<typeof EditorFrame>
export default meta
type Story = StoryObj<typeof meta>

/** The template editor's layout: toolbar, code and issues left, preview right. */
export const Default: Story = {}
export const WithDetails: Story = {
  args: {
    details: (
      <TemplateDetails subject={templateFixture.subject ?? ''} preheader={templateFixture.preheader ?? ''} onSubjectChange={fn()} onPreheaderChange={fn()} />
    ),
  },
}
