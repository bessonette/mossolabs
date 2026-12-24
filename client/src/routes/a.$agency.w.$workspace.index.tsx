import { createFileRoute, redirect } from '@tanstack/react-router'

// A client's home is its projects: /a/{agency}/w/{client} opens them, so every link to "the client"
// (the clients list, the switcher, a new client) lands there.
export const Route = createFileRoute('/a/$agency/w/$workspace/')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/a/$agency/w/$workspace/projects', params, replace: true })
  },
})
