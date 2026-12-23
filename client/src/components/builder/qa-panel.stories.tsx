import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { QaPanel } from './qa-panel'
import { Toaster } from '@/components/ui/sonner'
import { checkSpelling, qaReport } from '@/lib/builder'
import { blocksFixture, brandStyleFixture, templateFixture } from '@/lib/fixtures'
import { assemble, compile } from '@/lib/mjml'

const variables = [{ name: 'cta-url', value: 'https://aurora-coffee.example/subscription' }]
const withLinks = templateFixture.mjml.replace(
  '<mj-text css-class="eyebrow"',
  '<mj-image src="https://img.aurora-coffee.example/hero.jpg" href="var(--cta-url)" alt="" />\n        <mj-text><a href="var(--cta-url)">See the roast</a>, <a href="#">later</a> or <a href="http://aurora-coffee.example/faq">read the FAQ</a>.</mj-text>\n        <mj-text css-class="eyebrow"',
)

/** Compiles the fixture email in the browser (mjml-browser, no network) and reads it. */
const report = (mjml: string, clean = false) => async () => {
  const assembled = assemble({ mjml, blocks: blocksFixture, brand: brandStyleFixture, subject: templateFixture.subject, preheader: templateFixture.preheader, variables })
  const { html, issues } = await compile(assembled.mjml)
  return {
    report: qaReport({
      html,
      subject: templateFixture.subject,
      preheader: clean ? templateFixture.preheader : '',
      variables,
      issues: assembled.warnings.length + issues.length,
    }),
  }
}

const meta = {
  title: 'Builder/QaPanel',
  component: QaPanel,
  tags: ['autodocs'],
  args: { report: null, onDownloadText: fn() },
  decorators: [(Story) => <div className="h-[560px] max-w-2xl border"><Story /><Toaster /></div>],
  render: (args, { loaded }) => <QaPanel {...args} report={(loaded as { report?: typeof args.report }).report ?? args.report} />,
} satisfies Meta<typeof QaPanel>
export default meta
type Story = StoryObj<typeof meta>

/** What to fix first, then what to look at, then what passed. */
export const Checks: Story = { loaders: [report(withLinks)] }
export const AllPassed: Story = { loaders: [report(templateFixture.mjml, true)] }
/** Every address once, with each text or image that leads to it. A wrong link stands out. */
export const Links: Story = { loaders: [report(withLinks)], args: { defaultSection: 'links' } }
export const Images: Story = { loaders: [report(withLinks)], args: { defaultSection: 'images' } }
export const TextVersion: Story = { loaders: [report(withLinks)], args: { defaultSection: 'text' } }
/** After "Check links": each address with what it answered. */
export const LinksChecked: Story = {
  loaders: [report(withLinks)],
  args: {
    defaultSection: 'links',
    onCheckLinks: fn(),
    linkChecks: {
      'https://aurora-coffee.example/subscription': { url: 'https://aurora-coffee.example/subscription', ok: true, status: 200, final_url: 'https://aurora-coffee.example/account/subscription', redirects: 1, error: null },
      'http://aurora-coffee.example/faq': { url: 'http://aurora-coffee.example/faq', ok: false, status: 404, final_url: null, redirects: 0, error: null },
      'https://example.com/unsubscribe': { url: 'https://example.com/unsubscribe', ok: false, status: null, final_url: null, redirects: 0, error: 'No answer within 6 seconds.' },
    },
  },
}
/** Placeholder text and a doubled word found, and the spelling check (it loads a real dictionary). */
export const Copy: Story = {
  loaders: [report(withLinks.replace('See the roast', 'See the the roast we recieve, TODO'))],
  args: {
    defaultSection: 'text',
    onCheckSpelling: (text, language) => checkSpelling(text, language),
    ignoredWords: [],
    onIgnoreWord: fn(),
  },
}
/** Before the first report. */
export const Loading: Story = {}
