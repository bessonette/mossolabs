import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { EmailPreview } from './email-preview'
import { NativeSelect } from '@/components/ui/native-select'
import { blocksFixture, brandStyleFixture, overlayStyleFixture, templateFixture } from '@/lib/fixtures'
import { withBuildMarks } from '@/lib/builder'
import { assemble, compile } from '@/lib/mjml'

/** Compiles the fixture email in the browser (mjml-browser, no network). */
const render = (overlay = false, build = false) => async () => {
  const input = {
    mjml: templateFixture.mjml,
    blocks: blocksFixture,
    brand: brandStyleFixture,
    overlay: overlay ? overlayStyleFixture : null,
  }
  const { mjml } = assemble(build ? withBuildMarks(input, 'template', null) : input)
  return { html: (await compile(mjml)).html }
}

const meta = {
  title: 'Builder/EmailPreview',
  component: EmailPreview,
  tags: ['autodocs'],
  args: { html: '' },
  decorators: [(Story) => <div className="h-[600px] border"><Story /></div>],
  render: (args, { loaded }) => <EmailPreview {...args} html={(loaded as { html?: string }).html ?? args.html} />,
} satisfies Meta<typeof EmailPreview>
export default meta
type Story = StoryObj<typeof meta>

export const Desktop: Story = { loaders: [render()] }
export const WithOverlay: Story = { loaders: [render(true)] }
export const Mobile: Story = { loaders: [render()], args: { defaultView: 'mobile' } }
export const Html: Story = { loaders: [render()], args: { defaultView: 'html' } }
/**
 * The Build view's preview: pointing at an element outlines it, a click reports its path in the
 * MJML tree (see the Actions panel). The source carries the classes of `withBuildMarks`.
 */
export const Pick: Story = { loaders: [render(false, true)], args: { onPick: fn() } }
/** A newer version is compiling: the last render stays up. */
export const Compiling: Story = { loaders: [render()], args: { compiling: true } }
/** Before the first render. */
export const FirstRender: Story = { args: { html: '', compiling: true } }
/** Dark mode on an email without dark styles: an inversion, and the bar says it is an approximation. */
export const DarkApproximated: Story = { loaders: [render()], args: { defaultDark: true } }
/** Images blocked: alt text and layout only. */
export const ImagesOff: Story = { loaders: [render()], args: { defaultImagesOff: true } }
/** With a QA view (the editors pass <QaPanel>): one more button beside the widths. */
export const WithQa: Story = {
  loaders: [render()],
  args: { defaultView: 'qa', qa: <p className="p-4 text-sm text-muted-foreground">The QA panel goes here.</p> },
}
export const WithActions: Story = {
  loaders: [render()],
  args: {
    actions: <NativeSelect size="sm" aria-label="Preview" className="w-48" options={[{ value: '', label: 'Style sample' }, { value: '1', label: 'Welcome' }]} />,
  },
}
