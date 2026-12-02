import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '@/lib/route-guards'

// Layout route for /projects/*: guards every child once and renders them (no component = <Outlet/>).
export const Route = createFileRoute('/projects')({
  beforeLoad: requireAuth,
})
