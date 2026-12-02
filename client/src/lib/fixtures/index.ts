// Sample API payloads for stories (and any test that needs one). Typed from api-client/types, so a
// contract change that breaks them fails `tsc`. Dates are fixed so stories render the same every day.
import { ApiError } from '@/lib/api'
import type { Activity, Invite, InvitePreview, Project, StaffOverview, StaffUser, User } from '@/lib/api-client/types'

export const FIXED_NOW = '2026-11-25T15:00:00.000000Z'

export const userFixture: User = {
  id: 2,
  name: 'Admin User',
  email: 'admin@acme.example',
  is_staff: false,
  roles: ['admin'],
  created_at: '2026-10-01T09:00:00.000000Z',
}

export const staffUserFixture: User = {
  id: 1,
  name: 'Staff User',
  email: 'staff@acme.example',
  is_staff: true,
  roles: [],
  created_at: '2026-09-15T09:00:00.000000Z',
}

export const projectsFixture: Project[] = [
  {
    id: 1,
    name: 'Website relaunch',
    description: 'New marketing site and docs.',
    status: 'active',
    owner: { id: 2, name: 'Admin User' },
    created_at: '2026-11-02T10:00:00.000000Z',
    updated_at: '2026-11-24T16:30:00.000000Z',
  },
  {
    id: 2,
    name: 'Quarterly report',
    description: 'Numbers and narrative for the board.',
    status: 'draft',
    owner: { id: 2, name: 'Admin User' },
    created_at: '2026-11-05T10:00:00.000000Z',
    updated_at: '2026-11-20T08:15:00.000000Z',
  },
  {
    id: 3,
    name: 'Onboarding checklist',
    description: 'First-week tasks for new hires.',
    status: 'active',
    owner: { id: 3, name: 'Member User' },
    created_at: '2026-10-20T10:00:00.000000Z',
    updated_at: '2026-11-18T12:00:00.000000Z',
  },
  {
    id: 4,
    name: 'Legacy importer',
    description: null,
    status: 'archived',
    owner: { id: 3, name: 'Member User' },
    created_at: '2026-08-01T10:00:00.000000Z',
    updated_at: '2026-09-30T12:00:00.000000Z',
  },
]

export const projectFixture: Project = projectsFixture[0]

export const activitiesFixture: Activity[] = [
  {
    id: 3,
    event: 'updated',
    description: 'updated',
    causer: { id: 2, name: 'Admin User' },
    changes: { attributes: { status: 'active', name: 'Website relaunch' }, old: { status: 'draft', name: 'Website refresh' } },
    created_at: '2026-11-24T16:30:00.000000Z',
  },
  {
    id: 2,
    event: 'updated',
    description: 'updated',
    causer: { id: 2, name: 'Admin User' },
    changes: { attributes: { description: 'New marketing site and docs.' }, old: { description: null } },
    created_at: '2026-11-10T09:12:00.000000Z',
  },
  {
    id: 1,
    event: 'created',
    description: 'created',
    causer: null,
    changes: { attributes: { name: 'Website refresh', description: null, status: 'draft' } },
    created_at: '2026-11-02T10:00:00.000000Z',
  },
]

export const staffOverviewFixture: StaffOverview = { users: 42, staff: 2, pending_invites: 3, projects: 118 }

export const staffUsersFixture: StaffUser[] = [
  { ...staffUserFixture },
  { ...userFixture },
  {
    id: 3,
    name: 'Member User',
    email: 'member@acme.example',
    is_staff: false,
    roles: ['member'],
    created_at: '2026-10-03T09:00:00.000000Z',
  },
]

const inviteBase = {
  created_by: { id: 1, name: 'Staff User' },
  created_at: '2026-11-20T10:00:00.000000Z',
  revoked_at: null,
  max_uses: 1,
  uses: 0,
  expires_at: '2026-12-04T10:00:00.000000Z',
} satisfies Partial<Invite>

export const invitesFixture: Invite[] = [
  { ...inviteBase, id: 4, url: 'https://acme.localhost/invites/pQ7x', email: 'new.person@example.com', role: 'member', status: 'pending' },
  { ...inviteBase, id: 3, url: 'https://acme.localhost/invites/k2Lm', email: null, role: 'admin', max_uses: 5, uses: 2, status: 'pending' },
  { ...inviteBase, id: 2, url: 'https://acme.localhost/invites/Zr9a', email: 'member@acme.example', role: 'member', uses: 1, status: 'used' },
  { ...inviteBase, id: 1, url: 'https://acme.localhost/invites/c0Ff', email: null, role: 'member', revoked_at: '2026-11-21T10:00:00.000000Z', status: 'revoked' },
]

export const invitePreviewFixture: InvitePreview = {
  email: 'new.person@example.com',
  role: 'member',
  expires_at: '2026-12-04T10:00:00.000000Z',
  valid: true,
}

// ---- Errors, as apiFetch throws them -------------------------------------------------------
/** A Laravel 422 for stories: `validationError({ email: 'The email has already been taken.' })`. */
export const validationError = (fields: Record<string, string>): ApiError =>
  new ApiError(
    422,
    Object.values(fields)[0] ?? 'The given data was invalid.',
    {},
    Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, [v]])),
  )

export const serverError = new ApiError(500, 'Server error', {})
