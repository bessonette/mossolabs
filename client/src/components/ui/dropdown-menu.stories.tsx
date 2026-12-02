import type { Meta, StoryObj } from '@storybook/react-vite'
import { LogOut, Settings, User } from 'lucide-react'
import { Button } from './button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu'

const meta = {
  title: 'UI/DropdownMenu',
  component: DropdownMenu,
  tags: ['autodocs'],
} satisfies Meta<typeof DropdownMenu>
export default meta
type Story = StoryObj<typeof meta>

const render: Story['render'] = (args) => (
  <DropdownMenu {...args}>
    <DropdownMenuTrigger asChild>
      <Button variant="outline">Ada Admin</Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-56">
      <DropdownMenuLabel>admin@mossolabs.example</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem><User /> Profile</DropdownMenuItem>
      <DropdownMenuItem><Settings /> Settings</DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive"><LogOut /> Log out</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
)

export const Closed: Story = { render }
export const Open: Story = { render, args: { defaultOpen: true, modal: false } }
