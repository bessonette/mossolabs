/**
 * Short names for the API's response types. EVERY API type the client uses comes from here.
 *
 * The pipeline (see CLAUDE.md "Type safety pipeline"):
 *
 *   PHP Resource (@scramble-return array{...})
 *     → server/api.json            php artisan scramble:clear && php artisan scramble:export
 *     → ./schema.d.ts              cd server && npm run apigen   (openapi-typescript; generated, never hand-edited)
 *     → this file                  export type Foo = Schemas['FooResource']
 *     → src/hooks/useFoo.ts        apiFetch<Foo[]>('/foos'), re-exports the type
 *     → routes / components
 *
 * Prefer a plain alias. Only `Omit<…> & { … }` a field after checking it is really wrong in
 * schema.d.ts, and prefer fixing the PHP docblock instead. Never declare a response type inline
 * in a hook or route.
 */
import type { components, paths } from './schema'

export type Schemas = components['schemas']
export type { paths }

// ---- Enums ------------------------------------------------------------------------------
export type AgencyRole = Schemas['AgencyRole']
export type InviteStatus = Schemas['InviteStatus']

// ---- Responses --------------------------------------------------------------------------
export type User = Schemas['UserResource']
export type AuthToken = Schemas['AuthTokenResource']
export type ApiMessage = Schemas['MessageResource']
export type Activity = Schemas['ActivityResource']
export type Agency = Schemas['AgencyResource']
export type Member = Schemas['MemberResource']
export type Workspace = Schemas['WorkspaceResource']
export type Invite = Schemas['InviteResource']
export type InvitePreview = Schemas['InvitePreviewResource']
export type StaffOverview = Schemas['StaffOverviewResource']
export type StaffUser = Schemas['StaffUserResource']
export type StaffAgency = Schemas['StaffAgencyResource']

// ---- Request bodies (Form Requests) -----------------------------------------------------
export type LoginBody = Schemas['LoginRequest']
export type RegisterBody = Schemas['RegisterRequest']
export type AcceptInviteBody = Schemas['AcceptInviteRequest']
export type ForgotPasswordBody = Schemas['ForgotPasswordRequest']
export type ResetPasswordBody = Schemas['ResetPasswordRequest']
export type UpdateProfileBody = Schemas['UpdateProfileRequest']
export type UpdatePasswordBody = Schemas['UpdatePasswordRequest']
export type UpdateAgencyBody = Schemas['UpdateAgencyRequest']
export type UpdateMemberBody = Schemas['UpdateMemberRequest']
export type StoreWorkspaceBody = Schemas['StoreWorkspaceRequest']
export type UpdateWorkspaceBody = Schemas['UpdateWorkspaceRequest']
export type SyncWorkspaceMembersBody = Schemas['SyncWorkspaceMembersRequest']
export type StoreAgencyInviteBody = Schemas['StoreAgencyInviteRequest']
export type StoreInviteBody = Schemas['StoreInviteRequest']
export type UpdateStaffUserBody = Schemas['UpdateStaffUserRequest']
