import type { BadgeVariant } from '@/components/ui/badge'
import type * as Api from '@/lib/api-client/types'

// Enums, labels and badge variants live here, in ONE place. Never redeclare a
// STATUS_STYLES / LABELS map in a route or component; read these (or <StatusBadge>).
// Values must match the server's validation rules (and the Resource's `@scramble-return`).

export type Option<T extends string = string> = { value: T; label: string }

// ---- Agency roles -----------------------------------------------------------------
/** Highest first: the members list is sorted this way too. */
export const AGENCY_ROLES = ['owner', 'admin', 'member'] as const satisfies readonly Api.AgencyRole[]
export type AgencyRole = (typeof AGENCY_ROLES)[number]
export const AGENCY_ROLE_LABELS: Record<AgencyRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
}
export const AGENCY_ROLE_STYLES: Record<AgencyRole, BadgeVariant> = {
  owner: 'default',
  admin: 'secondary',
  member: 'outline',
}
/** The roles an agency invite can grant (ownership is handed over on the members page). */
export const INVITE_ROLES = ['admin', 'member'] as const satisfies readonly AgencyRole[]
/** Owners and admins manage the agency: members, invites, workspaces, settings. */
export const canManage = (role: AgencyRole | null | undefined): boolean => role === 'owner' || role === 'admin'
/** Only owners see and change the agency's plan (AgencyPolicy::manageBilling). */
export const isOwner = (role: AgencyRole | null | undefined): boolean => role === 'owner'

// ---- Invites ----------------------------------------------------------------
export const INVITE_STATUSES = ['pending', 'used', 'expired', 'revoked'] as const satisfies readonly Api.InviteStatus[]
export type InviteStatus = (typeof INVITE_STATUSES)[number]
export const INVITE_STATUS_LABELS: Record<InviteStatus, string> = {
  pending: 'Pending',
  used: 'Used',
  expired: 'Expired',
  revoked: 'Revoked',
}
export const INVITE_STATUS_STYLES: Record<InviteStatus, BadgeVariant> = {
  pending: 'default',
  used: 'secondary',
  expired: 'outline',
  revoked: 'destructive',
}

// ---- Billing ----------------------------------------------------------------------
export const BILLING_STATUSES = ['trial', 'active', 'comped', 'past_due', 'lapsed'] as const satisfies readonly Api.BillingStatus[]
export type BillingStatus = (typeof BILLING_STATUSES)[number]
/** What happened to a month over its allowance. Staff see these; owners see `held` and `failed` as one "under review". */
export const USAGE_INVOICE_STATUSES = ['held', 'invoiced', 'waived', 'failed'] as const satisfies readonly Api.UsageInvoiceStatus[]
export type UsageInvoiceStatus = (typeof USAGE_INVOICE_STATUSES)[number]
export const USAGE_INVOICE_STATUS_LABELS: Record<UsageInvoiceStatus, string> = { held: 'Held', invoiced: 'Invoiced', waived: 'Waived', failed: 'Failed' }
export const USAGE_INVOICE_STATUS_STYLES: Record<UsageInvoiceStatus, BadgeVariant> = { held: 'secondary', invoiced: 'default', waived: 'outline', failed: 'destructive' }

export const BILLING_STATUS_LABELS: Record<BillingStatus, string> = {
  trial: 'Trial',
  active: 'Active',
  comped: 'Comped',
  past_due: 'Past due',
  lapsed: 'Lapsed',
}
export const BILLING_STATUS_STYLES: Record<BillingStatus, BadgeVariant> = {
  trial: 'secondary',
  active: 'default',
  comped: 'default',
  past_due: 'destructive',
  lapsed: 'destructive',
}
/** Every plan staff can grant (config/billing.php). Only the ones with prices can be bought. */
export const PLANS = ['solo', 'studio', 'agency', 'scale'] as const satisfies readonly NonNullable<Api.StoreGrantBody['plan']>[]
export type Plan = (typeof PLANS)[number]
export const PLAN_LABELS: Record<Plan, string> = { solo: 'Solo', studio: 'Studio', agency: 'Agency', scale: 'Scale' }
/** The plan the picker leads with (and the trial's plan). */
export const RECOMMENDED_PLAN: Plan = 'studio'
export const BILLING_INTERVALS = ['month', 'year'] as const satisfies readonly Api.CheckoutBody['interval'][]
export type BillingInterval = (typeof BILLING_INTERVALS)[number]
export const BILLING_INTERVAL_LABELS: Record<BillingInterval, string> = { month: 'Monthly', year: 'Yearly' }
/** A staff grant's state (derived from `active` / `revoked_at`: see `grantState`). */
export const GRANT_STATES = ['active', 'ended', 'revoked'] as const
export type GrantState = (typeof GRANT_STATES)[number]
export const GRANT_STATE_LABELS: Record<GrantState, string> = { active: 'Active', ended: 'Ended', revoked: 'Revoked' }
export const GRANT_STATE_STYLES: Record<GrantState, BadgeVariant> = { active: 'default', ended: 'outline', revoked: 'outline' }
/** The trial banner shows from this many days before the trial ends. */
export const TRIAL_WARNING_DAYS = 5

// ---- Projects -----------------------------------------------------------------------
export const PROJECT_STATUSES = ['active', 'on_hold', 'completed'] as const satisfies readonly Api.ProjectStatus[]
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = { active: 'Active', on_hold: 'On hold', completed: 'Completed' }
export const PROJECT_STATUS_STYLES: Record<ProjectStatus, BadgeVariant> = { active: 'default', on_hold: 'secondary', completed: 'outline' }

/** In the order the work goes. `approved` and `delivered` are a sign-off (owners and admins). */
export const DELIVERABLE_STATUSES = ['planned', 'in_progress', 'in_review', 'approved', 'delivered'] as const satisfies readonly Api.DeliverableStatus[]
export type DeliverableStatus = (typeof DELIVERABLE_STATUSES)[number]
export const DELIVERABLE_STATUS_LABELS: Record<DeliverableStatus, string> = {
  planned: 'Planned',
  in_progress: 'In progress',
  in_review: 'In review',
  approved: 'Approved',
  delivered: 'Delivered',
}
export const DELIVERABLE_STATUS_STYLES: Record<DeliverableStatus, BadgeVariant> = {
  planned: 'outline',
  in_progress: 'secondary',
  in_review: 'secondary',
  approved: 'default',
  delivered: 'default',
}
/** Signed off: counts as done in the project's headline number. */
export const SIGNED_OFF_STATUSES: readonly DeliverableStatus[] = ['approved', 'delivered']
export const isSignedOff = (status: DeliverableStatus): boolean => SIGNED_OFF_STATUSES.includes(status)

export const DELIVERABLE_KINDS = ['email', 'landing_page', 'form', 'graphic', 'other'] as const satisfies readonly Api.DeliverableKind[]
export type DeliverableKind = (typeof DELIVERABLE_KINDS)[number]
export const DELIVERABLE_KIND_LABELS: Record<DeliverableKind, string> = {
  email: 'Email',
  landing_page: 'Landing page',
  form: 'Form',
  graphic: 'Graphic',
  other: 'Other',
}
export const DELIVERABLE_KIND_STYLES: Record<DeliverableKind, BadgeVariant> = {
  email: 'outline',
  landing_page: 'outline',
  form: 'outline',
  graphic: 'outline',
  other: 'outline',
}

/** Where a deliverable's tasks and its status disagree (Deliverable::flags on the server). */
export const DELIVERABLE_FLAGS = ['ready_for_review', 'open_tasks', 'overdue', 'no_tasks'] as const satisfies readonly Api.DeliverableFlag[]
export type DeliverableFlag = (typeof DELIVERABLE_FLAGS)[number]
export const DELIVERABLE_FLAG_LABELS: Record<DeliverableFlag, string> = {
  ready_for_review: 'Ready for review',
  open_tasks: 'Open tasks',
  no_tasks: 'No tasks',
  overdue: 'Overdue',
}
export const DELIVERABLE_FLAG_STYLES: Record<DeliverableFlag, BadgeVariant> = {
  ready_for_review: 'default',
  open_tasks: 'destructive',
  no_tasks: 'outline',
  overdue: 'destructive',
}
/** What each flag asks someone to do. */
export const DELIVERABLE_FLAG_HINTS: Record<DeliverableFlag, string> = {
  ready_for_review: 'Every task is done. Put it in review.',
  open_tasks: 'Signed off with tasks still open.',
  no_tasks: 'No task says how it gets made.',
  overdue: 'The due date has passed.',
}

export const WORK_STAGES = ['copy', 'design', 'build', 'review'] as const satisfies readonly Api.WorkStage[]
export type WorkStage = (typeof WORK_STAGES)[number]
export const WORK_STAGE_LABELS: Record<WorkStage, string> = { copy: 'Copy', design: 'Design', build: 'Build', review: 'Review' }

/** The task board's columns, in order (App\Enums\TaskStatus). */
export const TASK_STATUSES = ['todo', 'in_progress', 'done'] as const satisfies readonly Api.TaskStatus[]
export type TaskStatus = (typeof TASK_STATUSES)[number]
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = { todo: 'To do', in_progress: 'In progress', done: 'Done' }
/** How far back the board's Done column reaches, in days (`done_days`). */
export const BOARD_DONE_DAYS = 14

// ---- API tokens ---------------------------------------------------------------------
/** How long a new API token lasts, in days (StoreApiTokenRequest::LIFETIMES). */
export const TOKEN_LIFETIMES = ['30', '90', '365'] as const
export type TokenLifetime = (typeof TOKEN_LIFETIMES)[number]
export const TOKEN_LIFETIME_LABELS: Record<TokenLifetime, string> = {
  '30': '30 days',
  '90': '90 days',
  '365': '1 year',
}
export const DEFAULT_TOKEN_LIFETIME: TokenLifetime = '90'

// ---- Helpers ----------------------------------------------------------------------
/** `<NativeSelect options={toOptions(AGENCY_ROLES, AGENCY_ROLE_LABELS)} />` */
export const toOptions = <T extends string>(values: readonly T[], labels: Record<T, string>): Option<T>[] =>
  values.map((value) => ({ value, label: labels[value] }))

/** Fallback label for a value no map knows: "in_progress" → "In progress". */
export const humanize = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

// ---- Workspace images -------------------------------------------------------------------
// Must match config/builder.php (asset_max_kb, asset_quota_mb) and StoreAssetRequest.
/** The image types an upload accepts (by content on the server; by the file's type here). */
export const ASSET_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const
export const ASSET_TYPE_LABEL = 'JPEG, PNG, GIF or WebP'
/** Largest image, in bytes (2 MB). */
export const ASSET_MAX_BYTES = 2 * 1024 * 1024
/** Largest side of an image, in pixels. */
export const ASSET_MAX_SIDE = 4000
/** What a workspace's images may add up to, in bytes (50 MB). */
export const ASSET_QUOTA_BYTES = 50 * 1024 * 1024

// ---- Pop-ups ------------------------------------------------------------------------
export const POPUP_KINDS = ['modal', 'slide_in', 'bar_top', 'bar_bottom', 'fullscreen'] as const satisfies readonly Api.PopupKind[]
export type PopupKind = (typeof POPUP_KINDS)[number]
export const POPUP_KIND_LABELS: Record<PopupKind, string> = {
  modal: 'Pop-up',
  slide_in: 'Slide-in',
  bar_top: 'Top bar',
  bar_bottom: 'Bottom bar',
  fullscreen: 'Full screen',
}
export const POPUP_KIND_DESCRIPTIONS: Record<PopupKind, string> = {
  modal: 'Centred over the page, which is dimmed behind it.',
  slide_in: 'A box in the bottom corner. The page stays usable.',
  bar_top: 'A strip across the top of the page.',
  bar_bottom: 'A strip across the bottom of the page.',
  fullscreen: 'Covers the whole page.',
}
export const POPUP_KIND_STYLES: Record<PopupKind, BadgeVariant> = {
  modal: 'outline',
  slide_in: 'outline',
  bar_top: 'outline',
  bar_bottom: 'outline',
  fullscreen: 'outline',
}
/** Only publishing (a manager) moves a pop-up off draft. */
export const POPUP_STATUSES = ['draft', 'live', 'paused'] as const satisfies readonly Api.PopupStatus[]
export type PopupStatus = (typeof POPUP_STATUSES)[number]
export const POPUP_STATUS_LABELS: Record<PopupStatus, string> = { draft: 'Draft', live: 'Live', paused: 'Paused' }
export const POPUP_STATUS_STYLES: Record<PopupStatus, BadgeVariant> = { draft: 'outline', live: 'default', paused: 'secondary' }

// Display rules (Popup::DEFAULT_RULES; the embed script applies them, lib/embed/rules.ts).
export const POPUP_TRIGGERS = ['load', 'delay', 'scroll', 'exit'] as const satisfies readonly Api.PopupTrigger[]
export const POPUP_TRIGGER_LABELS: Record<Api.PopupTrigger, string> = {
  load: 'As the page loads',
  delay: 'After a delay',
  scroll: 'After scrolling',
  exit: 'When leaving the page',
}
export const POPUP_PAGES = ['all', 'include', 'exclude'] as const satisfies readonly Api.PopupPages[]
export const POPUP_PAGES_LABELS: Record<Api.PopupPages, string> = {
  all: 'Every page',
  include: 'Only these pages',
  exclude: 'Every page except these',
}
export const POPUP_DEVICES = ['all', 'desktop', 'mobile'] as const satisfies readonly Api.PopupDevices[]
export const POPUP_DEVICES_LABELS: Record<Api.PopupDevices, string> = { all: 'Phones and desktops', desktop: 'Desktops only', mobile: 'Phones only' }
export const POPUP_FREQUENCIES = ['always', 'once', 'days'] as const satisfies readonly Api.PopupFrequency[]
export const POPUP_FREQUENCY_LABELS: Record<Api.PopupFrequency, string> = {
  always: 'On every page view',
  once: 'Once per visitor',
  days: 'Again after some days',
}
