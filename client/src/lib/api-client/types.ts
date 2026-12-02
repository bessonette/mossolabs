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
export type ProjectStatus = Schemas['ProjectStatus']
export type Role = Schemas['Role']
export type InviteStatus = Schemas['InviteStatus']

// ---- Responses --------------------------------------------------------------------------
export type User = Schemas['UserResource']
export type AuthToken = Schemas['AuthTokenResource']
export type ApiMessage = Schemas['MessageResource']
export type Project = Schemas['ProjectResource']
export type Activity = Schemas['ActivityResource']
export type Invite = Schemas['InviteResource']
export type InvitePreview = Schemas['InvitePreviewResource']
export type StaffOverview = Schemas['StaffOverviewResource']
export type StaffUser = Schemas['StaffUserResource']

// ---- Request bodies (Form Requests) -----------------------------------------------------
export type LoginBody = Schemas['LoginRequest']
export type RegisterBody = Schemas['RegisterRequest']
export type ForgotPasswordBody = Schemas['ForgotPasswordRequest']
export type ResetPasswordBody = Schemas['ResetPasswordRequest']
export type UpdateProfileBody = Schemas['UpdateProfileRequest']
export type UpdatePasswordBody = Schemas['UpdatePasswordRequest']
export type StoreProjectBody = Schemas['StoreProjectRequest']
export type UpdateProjectBody = Schemas['UpdateProjectRequest']
export type StoreInviteBody = Schemas['StoreInviteRequest']
export type UpdateStaffUserBody = Schemas['UpdateStaffUserRequest']

// ---- Query parameters -------------------------------------------------------------------
/** `GET /projects` filters (`q`, `status`). */
export type ProjectListQuery = NonNullable<paths['/projects']['get']['parameters']['query']>
