import { createFileRoute } from '@tanstack/react-router'
import { requireStaff } from '@/lib/route-guards'

// Layout route for /staff/*: staff only (users.is_staff). Guests → /login, everyone else → `/`.
// The API's `staff` middleware is the real check; this keeps the pages out of reach.
export const Route = createFileRoute('/staff')({
  beforeLoad: requireStaff,
})
