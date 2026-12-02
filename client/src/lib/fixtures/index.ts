// Sample API payloads for stories (and any test that needs one). Typed from api-client/types, so a
// contract change that breaks them fails `tsc`. Dates are fixed so stories render the same every day.
import { ApiError } from '@/lib/api'
import type {
  Activity,
  Agency,
  Invite,
  InvitePreview,
  Member,
  StaffAgency,
  StaffOverview,
  StaffUser,
  User,
  Workspace,
} from '@/lib/api-client/types'

export const FIXED_NOW = '2026-11-25T15:00:00.000000Z'

// ---- Users ---------------------------------------------------------------------------------
export const userFixture: User = {
  id: 2,
  name: 'Owner User',
  email: 'owner@mossolabs.example',
  is_staff: false,
  created_at: '2026-10-01T09:00:00.000000Z',
}

export const staffUserFixture: User = {
  id: 1,
  name: 'Staff User',
  email: 'staff@mossolabs.example',
  is_staff: true,
  created_at: '2026-09-15T09:00:00.000000Z',
}

// ---- Agencies ------------------------------------------------------------------------------
export const agencyFixture: Agency = {
  id: 1,
  name: 'Northwind Studio',
  slug: 'northwind-studio',
  role: 'owner',
  members_count: 3,
  workspaces_count: 3,
  created_at: '2026-10-01T09:00:00.000000Z',
}

export const agenciesFixture: Agency[] = [
  agencyFixture,
  {
    id: 2,
    name: 'Harbour & Pine',
    slug: 'harbour-pine',
    role: 'member',
    members_count: 12,
    workspaces_count: 1,
    created_at: '2026-11-12T09:00:00.000000Z',
  },
]

export const membersFixture: Member[] = [
  { id: 2, name: 'Owner User', email: 'owner@mossolabs.example', role: 'owner', joined_at: '2026-10-01T09:00:00.000000Z' },
  { id: 3, name: 'Admin User', email: 'admin@mossolabs.example', role: 'admin', joined_at: '2026-10-02T09:00:00.000000Z' },
  { id: 4, name: 'Member User', email: 'member@mossolabs.example', role: 'member', joined_at: '2026-10-03T09:00:00.000000Z' },
  { id: 5, name: 'Sam Writer', email: 'sam@example.com', role: 'member', joined_at: '2026-11-18T09:00:00.000000Z' },
]

export const workspacesFixture: Workspace[] = [
  { id: 1, name: 'Aurora Coffee', slug: 'aurora-coffee', member_ids: [4], created_at: '2026-10-05T09:00:00.000000Z', updated_at: '2026-10-05T09:00:00.000000Z' },
  { id: 2, name: 'Fjord Outdoor', slug: 'fjord-outdoor', member_ids: [], created_at: '2026-10-06T09:00:00.000000Z', updated_at: '2026-11-20T09:00:00.000000Z' },
  { id: 3, name: 'Lumen Bank', slug: 'lumen-bank', member_ids: [4, 5], created_at: '2026-10-07T09:00:00.000000Z', updated_at: '2026-10-07T09:00:00.000000Z' },
]

export const workspaceFixture: Workspace = workspacesFixture[0]

export const activitiesFixture: Activity[] = [
  {
    id: 4,
    event: 'member_role_changed',
    description: 'Member role changed',
    causer: { id: 2, name: 'Owner User' },
    changes: {},
    subject: null,
    properties: { name: 'Member User', old: 'member', role: 'admin' },
    created_at: '2026-11-24T16:30:00.000000Z',
  },
  {
    id: 3,
    event: 'updated',
    description: 'updated',
    causer: { id: 3, name: 'Admin User' },
    changes: { attributes: { name: 'Lumen Bank' }, old: { name: 'Lumen' } },
    subject: null,
    properties: {},
    created_at: '2026-11-10T09:12:00.000000Z',
  },
  {
    id: 2,
    event: 'invite_created',
    description: 'Invite created',
    causer: { id: 3, name: 'Admin User' },
    changes: {},
    subject: null,
    properties: { email: 'ana@example.test', role: 'member' },
    created_at: '2026-11-08T09:12:00.000000Z',
  },
  {
    id: 1,
    event: 'created',
    description: 'created',
    causer: null,
    changes: { attributes: { name: 'Northwind Studio' } },
    subject: null,
    properties: {},
    created_at: '2026-10-01T09:00:00.000000Z',
  },
]

// ---- Staff ---------------------------------------------------------------------------------
export const staffOverviewFixture: StaffOverview = { users: 42, staff: 2, pending_invites: 3, agencies: 9 }

export const staffUsersFixture: StaffUser[] = [
  { ...staffUserFixture, agencies: [] },
  { ...userFixture, agencies: [{ id: 1, name: 'Northwind Studio', slug: 'northwind-studio', role: 'owner' }] },
  {
    id: 4,
    name: 'Member User',
    email: 'member@mossolabs.example',
    is_staff: false,
    agencies: [
      { id: 1, name: 'Northwind Studio', slug: 'northwind-studio', role: 'member' },
      { id: 2, name: 'Harbour & Pine', slug: 'harbour-pine', role: 'admin' },
    ],
    created_at: '2026-10-03T09:00:00.000000Z',
  },
]

export const staffAgenciesFixture: StaffAgency[] = [
  {
    id: 2,
    name: 'Harbour & Pine',
    slug: 'harbour-pine',
    owners: [{ id: 7, name: 'Hana Pine', email: 'hana@harbourpine.example' }],
    members_count: 12,
    workspaces_count: 1,
    created_at: '2026-11-12T09:00:00.000000Z',
  },
  {
    id: 1,
    name: 'Northwind Studio',
    slug: 'northwind-studio',
    owners: [
      { id: 2, name: 'Owner User', email: 'owner@mossolabs.example' },
      { id: 8, name: 'Nils North', email: 'nils@example.com' },
    ],
    members_count: 3,
    workspaces_count: 3,
    created_at: '2026-10-01T09:00:00.000000Z',
  },
]

// ---- Invites -------------------------------------------------------------------------------
const inviteBase = {
  created_by: { id: 3, name: 'Admin User' },
  created_at: '2026-11-20T10:00:00.000000Z',
  revoked_at: null,
  max_uses: 1,
  uses: 0,
  expires_at: '2026-12-04T10:00:00.000000Z',
} satisfies Partial<Invite>

/** An agency's invites (each grants a role). */
export const invitesFixture: Invite[] = [
  { ...inviteBase, id: 4, url: 'https://mossolabs.localhost/invites/pQ7x', email: 'new.person@example.com', role: 'member', status: 'pending' },
  { ...inviteBase, id: 3, url: 'https://mossolabs.localhost/invites/k2Lm', email: null, role: 'admin', max_uses: 5, uses: 2, status: 'pending' },
  { ...inviteBase, id: 2, url: 'https://mossolabs.localhost/invites/Zr9a', email: 'member@mossolabs.example', role: 'member', uses: 1, status: 'used' },
  { ...inviteBase, id: 1, url: 'https://mossolabs.localhost/invites/c0Ff', email: null, role: 'member', revoked_at: '2026-11-21T10:00:00.000000Z', status: 'revoked' },
]

/** Staff invites (no role: whoever uses one founds a new agency). */
export const staffInvitesFixture: Invite[] = invitesFixture.map((i) => ({ ...i, role: null, created_by: { id: 1, name: 'Staff User' } }))

/** A preview of an agency invite: join Northwind Studio as a member. */
export const invitePreviewFixture: InvitePreview = {
  email: 'new.person@example.com',
  agency: { name: 'Northwind Studio' },
  role: 'member',
  expires_at: '2026-12-04T10:00:00.000000Z',
  valid: true,
}

/** A preview of a staff invite: create a new agency. */
export const staffInvitePreviewFixture: InvitePreview = {
  email: null,
  agency: null,
  role: null,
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
