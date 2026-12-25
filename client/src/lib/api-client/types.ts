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
import type { CountdownStyle } from '@/lib/looks/countdown'
import type { GoalLookSettings } from '@/lib/looks/goal'
import type { PopupDocument } from '@/lib/popups/document'
import type { components, paths } from './schema'

export type Schemas = components['schemas']
export type { paths }

// ---- Enums ------------------------------------------------------------------------------
export type AgencyRole = Schemas['AgencyRole']
export type InviteStatus = Schemas['InviteStatus']
export type BillingStatus = Schemas['BillingStatus']
export type PopupKind = Schemas['PopupKind']
export type PopupStatus = Schemas['PopupStatus']
export type PopupTrigger = Schemas['PopupTrigger']
export type PopupPages = Schemas['PopupPages']
export type PopupDevices = Schemas['PopupDevices']
export type PopupFrequency = Schemas['PopupFrequency']

// ---- Responses --------------------------------------------------------------------------
export type User = Schemas['UserResource']
export type AuthToken = Schemas['AuthTokenResource']
export type ApiMessage = Schemas['MessageResource']
export type Activity = Schemas['ActivityResource']
export type Agency = Schemas['AgencyResource']
export type Member = Schemas['MemberResource']
export type Workspace = Schemas['WorkspaceResource']
export type Template = Schemas['TemplateResource']
export type TemplateSummary = Schemas['TemplateSummaryResource']
export type Block = Schemas['BlockResource']
export type Style = Schemas['StyleResource']
export type Asset = Schemas['AssetResource']
// `data` is a Puck document (a recursive tree), which PHP can only call an array: Scramble
// writes `{[key: string]: unknown}` / `string[]`. Its shape is checked by the server's
// PuckDocument rule; its values by lib/popups/sanitize.ts.
export type Popup = Omit<Schemas['PopupResource'], 'data'> & { data: PopupDocument }
export type PopupSummary = Schemas['PopupSummaryResource']
export type PopupRules = Schemas['PopupResource']['rules']
export type PopupStats = Schemas['PopupStatsResource']
export type FormSubmission = Schemas['FormSubmissionResource']
export type SubmissionField = FormSubmission['fields'][number]
export type SubmissionsOverview = Schemas['SubmissionsOverviewResource']
export type SubmissionsDeleted = Schemas['SubmissionsDeletedResource']
export type LinkCheck = Schemas['LinkCheckResource']
export type StyleSettings = Style['settings']
export type Invite = Schemas['InviteResource']
export type ApiToken = Schemas['ApiTokenResource']
export type InvitePreview = Schemas['InvitePreviewResource']
export type StaffOverview = Schemas['StaffOverviewResource']
export type StaffUser = Schemas['StaffUserResource']
export type StaffAgency = Schemas['StaffAgencyResource']
/** The few billing facts every member gets on the agency (banners, what is switched off). */
export type BillingSummary = Agency['billing']
/** GET /agencies/{agency}/billing: owners only. */
export type Billing = Schemas['BillingResource']
export type BillingPlan = Billing['plans'][number]
export type BillingUsage = Billing['usage']
export type Grant = Schemas['GrantResource']
export type MeteredUsage = Billing['metered'][number]
/** A month over the allowance, as its owners see it (the billing page). */
export type UsageMonth = Billing['usage_invoices'][number]
export type UsageMonthStatus = Schemas['UsageMonthStatus']
/** The same month as staff see it (/staff/usage-invoices): notes, who decided, held or failed. */
export type UsageInvoice = Schemas['UsageInvoiceResource']
export type UsageInvoiceStatus = Schemas['UsageInvoiceStatus']
/** Live elements: data pop-ups show that changes without a publish. */
export type Countdown = Schemas['CountdownResource']
export type CountdownMode = Schemas['CountdownMode']
export type CountdownAfter = Schemas['CountdownAfter']
/** A countdown's email image: its look (`labels` null draws none). */
export type CountdownLook = Countdown['gif']
export type Goal = Schemas['GoalResource']
export type GoalImageLook = Goal['image']
export type Font = Schemas['FontResource']
export type GoalFormat = Schemas['GoalFormat']
export type GoalLink = Schemas['GoalLinkResource']
export type GoalUpdate = Schemas['GoalUpdateResource']
export type PublicGoal = Schemas['PublicGoalResource']
export type StoreGoalLinkBody = Schemas['StoreGoalLinkRequest']
export type GoalLinkUpdateBody = Schemas['GoalLinkUpdateRequest']
/**
 * A client's saved look. Its settings are lib/looks' schema, set keys only (the server checks each
 * key by kind with rules Scramble cannot read, so they are typed here).
 */
/** A saved look's settings, by kind (lib/looks: countdown.ts, goal.ts). */
type LookSettings = { countdown: Partial<CountdownStyle>; goal: Partial<GoalLookSettings> }
export type Look<K extends Schemas['LookKind'] = 'countdown'> = Omit<Schemas['LookResource'], 'settings' | 'kind'> & { kind: K; settings: LookSettings[K] }
export type LookKind = Schemas['LookKind']
/** A pop-up that uses a countdown or goal (`live`: a live pop-up shows it). */
export type LiveElementUse = Countdown['used_by'][number]
/** A URL to send the browser to (Stripe Checkout, the billing portal). */
export type Redirect = Schemas['RedirectResource']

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
export type StoreTemplateBody = Schemas['StoreTemplateRequest']
export type UpdateTemplateBody = Schemas['UpdateTemplateRequest']
export type CheckLinksBody = Schemas['CheckLinksRequest']
export type UpdatePreviewDataBody = Schemas['UpdatePreviewDataRequest']
export type UpdateTurnstileBody = Schemas['UpdateTurnstileRequest']
/**
 * A list endpoint with `?per_page=` (Laravel's paginator envelope). Scramble documents such a
 * route by its plain array, so the envelope is declared here; `meta` is what we read of it.
 */
export type Paginated<T> = { data: T[]; meta: { current_page: number; last_page: number; per_page: number; total: number } }
export type StorePopupBody = Omit<Schemas['StorePopupRequest'], 'data'> & { data?: PopupDocument | null }
export type UpdatePopupBody = Omit<Schemas['UpdatePopupRequest'], 'data'> & { data?: PopupDocument }
// Scramble drops `nullable` inside the `gif` array: `gif.labels` may be null (no labels).
export type StoreCountdownBody = Omit<Schemas['StoreCountdownRequest'], 'gif'> & { gif?: Partial<CountdownLook> | null }
export type UpdateCountdownBody = Omit<Schemas['UpdateCountdownRequest'], 'gif'> & { gif?: Partial<CountdownLook> | null }
export type StoreLookBody =
  | (Omit<Schemas['StoreLookRequest'], 'settings' | 'kind'> & { kind: 'countdown'; settings: Partial<CountdownStyle> })
  | (Omit<Schemas['StoreLookRequest'], 'settings' | 'kind'> & { kind: 'goal'; settings: Partial<GoalLookSettings> })
export type UpdateLookBody = { name?: string; settings?: Partial<CountdownStyle> | Partial<GoalLookSettings> }
export type StoreGoalBody = Omit<Schemas['StoreGoalRequest'], 'image'> & { image?: Partial<GoalImageLook> | null }
export type UpdateGoalBody = Omit<Schemas['UpdateGoalRequest'], 'image'> & { image?: Partial<GoalImageLook> | null }
export type StoreBlockBody = Schemas['StoreBlockRequest']
export type UpdateBlockBody = Schemas['UpdateBlockRequest']
// Scramble marks `settings` required as soon as a rule beneath it is (`settings.custom.*.name`);
// the rule on `settings` itself is `sometimes`. Verified against StyleRules.php.
type OptionalSettings<T extends { settings: unknown }> = Omit<T, 'settings'> & { settings?: T['settings'] }
export type StoreStyleBody = OptionalSettings<Schemas['StoreStyleRequest']>
export type UpdateStyleBody = OptionalSettings<Schemas['UpdateStyleRequest']>
// Scramble types Rule::in([30, 90, 365]) as the strings "30" | "90" | "365"; the rule is `integer`.
// Verified against StoreApiTokenRequest.php.
export type StoreApiTokenBody = Omit<Schemas['StoreApiTokenRequest'], 'expires_in_days'> & { expires_in_days?: 30 | 90 | 365 | null }
export type StoreAgencyInviteBody = Schemas['StoreAgencyInviteRequest']
export type StoreInviteBody = Schemas['StoreInviteRequest']
export type UpdateStaffUserBody = Schemas['UpdateStaffUserRequest']
export type CheckoutBody = Schemas['CheckoutRequest']
export type StoreGrantBody = Schemas['StoreGrantRequest']

// ---- Projects (deliverables apart from tasks) ---------------------------------------------
export type ProjectStatus = Schemas['ProjectStatus']
export type DeliverableKind = Schemas['DeliverableKind']
export type DeliverableStatus = Schemas['DeliverableStatus']
export type DeliverableFlag = Schemas['DeliverableFlag']
export type WorkStage = Schemas['WorkStage']
export type TaskStatus = Schemas['TaskStatus']
export type Project = Schemas['ProjectResource']
export type ProjectSummary = Schemas['ProjectSummaryResource']
export type ProjectProgress = Project['progress']
export type StageDates = Project['stage_dates']
export type Deliverable = Schemas['DeliverableResource']
export type Task = Schemas['TaskResource']
export type WorkspaceTask = Schemas['WorkspaceTaskResource']
export type Person = Schemas['PersonResource']
export type StoreProjectBody = Schemas['StoreProjectRequest']
export type UpdateProjectBody = Schemas['UpdateProjectRequest']
export type CloneProjectBody = Schemas['CloneProjectRequest']
export type StoreDeliverableBody = Schemas['StoreDeliverableRequest']
export type UpdateDeliverableBody = Schemas['UpdateDeliverableRequest']
export type StoreTaskBody = Schemas['StoreTaskRequest']
export type UpdateTaskBody = Schemas['UpdateTaskRequest']

// ---- Knowledge (a client's notes and docs, Markdown) -------------------------------------
export type Doc = Schemas['DocResource']
export type DocSummary = Schemas['DocSummaryResource']
export type StoreDocBody = Schemas['StoreDocRequest']
export type UpdateDocBody = Schemas['UpdateDocRequest']
