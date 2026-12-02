import type { Meta, StoryObj } from '@storybook/react-vite'
import { ThemeProvider } from './theme-provider'
import { useTheme } from '@/hooks/useTheme'

function ThemeReadout() {
  const { theme, resolvedTheme } = useTheme()
  return (
    <p className="text-sm">
      theme: <code className="font-mono">{theme}</code> · resolved: <code className="font-mono">{resolvedTheme}</code>
    </p>
  )
}

/** Owns the light/dark choice; `useTheme()` reads it. Storybook's toolbar wraps every story in one. */
const meta = {
  title: 'Layout/ThemeProvider',
  component: ThemeProvider,
  tags: ['autodocs'],
  args: { children: <ThemeReadout /> },
} satisfies Meta<typeof ThemeProvider>
export default meta
type Story = StoryObj<typeof meta>

// Rendered without a second provider: the decorator's (driven by the toolbar) is the one read here.
export const FromToolbar: Story = { name: 'Reading useTheme()', render: () => <ThemeReadout /> }
