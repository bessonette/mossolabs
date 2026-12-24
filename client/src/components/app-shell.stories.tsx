import type { Meta, StoryObj } from '@storybook/react-vite'
import { AppNav, AppShell, TopBar } from './app-shell'
import { ContextCrumbs } from './context-crumbs'
import { PageContainer } from './page-container'
import { PageHeader } from './page-header'
import { Button } from './ui/button'

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
] as const

// What the app's top bar holds (see __root): outside an agency, links; inside one, where you are.
const SIGNED_IN = [{ to: '/agencies', label: 'Agencies', alsoActiveOn: ['/a/'] }] as const
const STAFF = [{ to: '/staff', label: 'Staff' }] as const
const AGENCIES = [
  { slug: 'northwind-studio', name: 'Northwind Studio' },
  { slug: 'harbour-and-co', name: 'Harbour & Co' },
]
const CLIENTS = [
  { slug: 'aurora-coffee', name: 'Aurora Coffee' },
  { slug: 'fjord-outdoor', name: 'Fjord Outdoor' },
  { slug: 'lumen-bank', name: 'Lumen Bank' },
]
const ACCOUNT = (
  <Button size="sm" variant="outline">
    Ana Lima
  </Button>
)
const inAgency = (client?: (typeof CLIENTS)[number]) => (
  <div className="flex min-w-0 items-center gap-2">
    <ContextCrumbs agency={AGENCIES[0]!} agencies={AGENCIES} workspace={client} workspaces={CLIENTS} />
    <AppNav items={STAFF} />
  </div>
)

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
/** Signed in, outside an agency (the list of agencies, account settings): plain links. */
export const SignedInOutsideAnAgency: Story = {
  parameters: { router: { initialEntries: ['/agencies'] } },
  args: { nav: <AppNav items={[...SIGNED_IN, ...STAFF]} />, account: ACCOUNT },
}
/** Inside an agency: the switcher (ContextCrumbs) takes the links' place; no client chosen yet. */
export const InAnAgency: Story = {
  parameters: { router: { initialEntries: ['/a/northwind-studio'] } },
  args: { nav: inAgency(), account: ACCOUNT },
}
/** Inside a client: the switcher names the agency and the client. */
export const InAClient: Story = {
  parameters: { router: { initialEntries: ['/a/northwind-studio/w/aurora-coffee/projects'] } },
  args: { nav: inAgency(CLIENTS[0]), account: ACCOUNT },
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
