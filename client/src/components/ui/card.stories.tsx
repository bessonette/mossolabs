import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from './button'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './card'

const meta = {
  title: 'UI/Card',
  component: Card,
  tags: ['autodocs'],
} satisfies Meta<typeof Card>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: (args) => (
    <Card {...args} className="max-w-md">
      <CardHeader>
        <CardTitle>Website relaunch</CardTitle>
        <CardDescription>Owned by Ada Admin</CardDescription>
        <CardAction>
          <Button size="sm" variant="outline">Edit</Button>
        </CardAction>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        A new marketing site, rebuilt on the shared component library.
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">Updated 3 days ago</CardFooter>
    </Card>
  ),
}
