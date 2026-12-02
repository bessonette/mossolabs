import type { Meta, StoryObj } from '@storybook/react-vite'
import { EmailPreview } from './email-preview'
import { NativeSelect } from '@/components/ui/native-select'
import { blocksFixture, brandStyleFixture, overlayStyleFixture, templateFixture } from '@/lib/fixtures'
import { assemble, compile } from '@/lib/mjml'

/** Compiles the fixture template in the browser (mjml-browser, no network). */
const render = (overlay = false) => async () => {
  const { mjml } = assemble({
    mjml: templateFixture.mjml,
    blocks: blocksFixture,
    brand: brandStyleFixture,
    overlay: overlay ? overlayStyleFixture : null,
  })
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
/** A newer version is compiling: the last render stays up. */
export const Compiling: Story = { loaders: [render()], args: { compiling: true } }
/** Before the first render. */
export const FirstRender: Story = { args: { html: '', compiling: true } }
export const WithActions: Story = {
  loaders: [render()],
  args: {
    actions: <NativeSelect size="sm" aria-label="Preview" className="w-48" options={[{ value: '', label: 'Style sample' }, { value: '1', label: 'Welcome' }]} />,
  },
}
