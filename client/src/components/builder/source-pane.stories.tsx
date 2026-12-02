import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { SourcePane, type SourceView } from './source-pane'

const meta = {
  title: 'Builder/SourcePane',
  component: SourcePane,
  tags: ['autodocs'],
  args: {
    view: 'code',
    onViewChange: fn(),
    code: <p className="p-3 font-mono text-sm">The code editor</p>,
    build: <p className="p-3 text-sm">The Build view</p>,
    onUndo: fn(),
    onRedo: fn(),
  },
  decorators: [(Story) => <div className="h-64 max-w-xl border"><Story /></div>],
} satisfies Meta<typeof SourcePane>
export default meta
type Story = StoryObj<typeof meta>

export const Code: Story = {}
/** Build shows undo and redo. */
export const Build: Story = { args: { view: 'build', canUndo: true } }
export const Switching: Story = {
  render: (args) => {
    const [view, setView] = useState<SourceView>('code')
    return <SourcePane {...args} view={view} onViewChange={setView} />
  },
}
