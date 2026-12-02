import type { Meta, StoryObj } from '@storybook/react-vite'
import { AppNav, AppShell, TopBar } from './app-shell'
import { PageContainer } from './page-container'
import { PageHeader } from './page-header'
import { Button } from './ui/button'

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
] as const

const meta = {
  title: 'Layout/AppShell',
  component: AppShell,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    nav: <AppNav items={NAV} />,
    children: (
      <PageContainer>
        <PageHeader title="Home" description="Pages render inside the shell's <main>." />
        <div className="h-48 rounded-xl border border-dashed bg-muted/40" />
      </PageContainer>
    ),
  },
} satisfies Meta<typeof AppShell>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithAccountSlot: Story = {
  name: 'Account slot (guest)',
  args: { account: <Button size="sm" variant="outline">Log in</Button> },
}
export const AboutActive: Story = {
  name: 'Nav, /about active',
  parameters: { router: { initialEntries: ['/about'] } },
}
export const NoFooter: Story = { args: { footer: false } }
export const TopBarOnly: Story = {
  render: () => <TopBar nav={<AppNav items={NAV} />} account={<Button size="sm" variant="outline">Log in</Button>} />,
}
/** "Agencies" stays highlighted inside an agency (/a/{slug}) through `alsoActiveOn`. */
export const ActiveByPrefix: Story = {
  parameters: { router: { initialEntries: ['/a/northwind-studio'] } },
  args: { nav: <AppNav items={[{ to: '/agencies', label: 'Agencies', alsoActiveOn: ['/a/'] }, { to: '/staff', label: 'Staff' }]} /> },
}
/** An editor page: the shell is the viewport's height and the page fills what is under the top bar. */
export const FullHeight: Story = {
  args: {
    footer: false,
    fullHeight: true,
    children: <div className="grid min-h-96 flex-1 grid-cols-2 border-t lg:min-h-0"><div className="border-r" /><div className="bg-muted" /></div>,
  },
}
