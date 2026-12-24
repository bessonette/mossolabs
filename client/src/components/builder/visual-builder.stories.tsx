import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { VisualBuilder } from './visual-builder'
import { assetsFixture, blocksFixture, brandStyleFixture, countdownsFixture, templateFixture } from '@/lib/fixtures'
import { resolveSettings, toVariables } from '@/lib/mjml'

const variables = toVariables(resolveSettings(brandStyleFixture.settings))

function Stateful({ src: initial, kind = 'template', selected: first = null, panel }: { src: string; kind?: 'template' | 'block'; selected?: number[] | null; panel?: 'add' }) {
  const [src, setSrc] = useState(initial)
  const [selected, setSelected] = useState<number[] | null>(first)
  return (
    <div className="flex h-full flex-col">
      <VisualBuilder
        className="min-h-0 flex-1"
        kind={kind}
        src={src}
        onEdit={(e) => {
          setSrc(e.src)
          setSelected(e.select)
        }}
        selected={selected}
        onSelect={setSelected}
        blocks={blocksFixture}
        assets={assetsFixture}
        countdowns={countdownsFixture}
        variables={variables}
        onShowInCode={fn()}
        onOpenBlock={fn()}
        defaultPanel={panel}
      />
      <pre tabIndex={0} aria-label="Source" className="h-40 shrink-0 overflow-auto border-t bg-muted p-2 font-mono text-xs">{src}</pre>
    </div>
  )
}

const meta = {
  title: 'Builder/VisualBuilder',
  component: VisualBuilder,
  tags: ['autodocs'],
  args: {
    kind: 'template',
    src: templateFixture.mjml,
    onEdit: fn(),
    selected: null,
    onSelect: fn(),
    blocks: blocksFixture,
    assets: assetsFixture,
    countdowns: countdownsFixture,
    variables,
    onShowInCode: fn(),
  },
  decorators: [(Story) => <div className="h-[640px] max-w-2xl border"><Story /></div>],
} satisfies Meta<typeof VisualBuilder>
export default meta
type Story = StoryObj<typeof meta>

/** The Welcome email with the headline selected; the source underneath follows every change. */
export const Email: Story = { render: () => <Stateful src={templateFixture.mjml} selected={[0, 0, 1, 0, 1]} /> }
/** An empty body: add a Text and the section and column appear around it. */
export const EmptyEmail: Story = { render: () => <Stateful src="<mjml>\n  <mj-body>\n  </mj-body>\n</mjml>\n" panel="add" /> }
export const Block: Story = { render: () => <Stateful kind="block" src={blocksFixture[1].mjml} /> }
