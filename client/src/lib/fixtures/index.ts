// Sample API payloads for stories (and any test that needs one). Typed from api-client/types, so a
// contract change that breaks them fails `tsc`. Dates are fixed so stories render the same every day.
import { ApiError } from '@/lib/api'
import type {
  Countdown,
  FormSubmission,
  SubmissionsOverview,
  Font,
  Goal,
  GoalLink,
  GoalUpdate,
  PublicGoal,
  Look,
  Activity,
  Agency,
  ApiToken,
  Asset,
  Billing,
  BillingSummary,
  Block,
  Deliverable,
  Doc,
  DocSummary,
  Grant,
  MeteredUsage,
  Invite,
  InvitePreview,
  Member,
  Popup,
  PopupRules,
  PopupStats,
  PopupSummary,
  Person,
  Project,
  ProjectSummary,
  StaffAgency,
  StaffOverview,
  StaffUser,
  UsageInvoice,
  UsageMonth,
  Style,
  Task,
  WorkspaceTask,
  Template,
  TemplateSummary,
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

// ---- Billing -------------------------------------------------------------------------------
/** The summary on every agency: Northwind Studio is comped on Agency (as seeded). */
export const billingSummaryFixture: BillingSummary = {
  status: 'comped',
  plan: 'agency',
  plan_name: 'Agency',
  can_write: true,
  ends_at: null,
}
/** A trial with 3 days left (from FIXED_NOW). */
export const trialSummaryFixture: BillingSummary = {
  status: 'trial',
  plan: 'studio',
  plan_name: 'Studio',
  can_write: true,
  ends_at: '2026-11-28T15:00:00.000000Z',
}
export const pastDueSummaryFixture: BillingSummary = { status: 'past_due', plan: 'studio', plan_name: 'Studio', can_write: true, ends_at: null }
export const lapsedSummaryFixture: BillingSummary = { status: 'lapsed', plan: null, plan_name: null, can_write: false, ends_at: null }

/** The plans on offer (config/billing.php), for an agency with 3 workspaces and 4 people. */
export const billingPlansFixture: Billing['plans'] = [
  { key: 'solo', name: 'Solo', summary: 'One person, up to 3 clients.', limits: { workspaces: 3, members: 1, views: 25_000, submissions: 1_000 }, prices: { month: 1900, year: 19000 }, fits: false },
  { key: 'studio', name: 'Studio', summary: 'Your whole team, up to 10 clients.', limits: { workspaces: 10, members: null, views: 100_000, submissions: 5_000 }, prices: { month: 5900, year: 59000 }, fits: true },
  { key: 'agency', name: 'Agency', summary: 'Your whole team, up to 25 clients.', limits: { workspaces: 25, members: null, views: 500_000, submissions: 25_000 }, prices: { month: 14900, year: 149000 }, fits: true },
  { key: 'scale', name: 'Scale', summary: 'Unlimited clients, on terms agreed with us.', limits: { workspaces: null, members: null, views: null, submissions: null }, prices: null, fits: true },
]

/** The views meter in December 2026 on Studio (100,000 included): under, then over. */
export const meteredFixture: MeteredUsage = {
  meter: 'views', name: 'Views', period: '2026-12', from: '2026-12-01', to: '2026-12-31',
  used: 31_420, billable: 31_420, included: 100_000, overage: 0, per: 1000, unit_amount: 100, units: 0, amount: 0, billed: true, review_at: 300_000,
}
export const meteredOverFixture: MeteredUsage = { ...meteredFixture, used: 112_345, billable: 112_345, overage: 12_345, units: 13, amount: 1300 }

/** Months that went over, newest first. */
export const usageInvoicesFixture: UsageInvoice[] = [
  {
    id: 7, meter: 'views', period: '2026-11', plan: 'studio', used: 108_210, included: 100_000, overage: 8_210, units: 9, amount: 900,
    currency: 'usd', status: 'invoiced', note: null, stripe_invoice_id: 'in_1Q2w3E', decided_by: null, decided_at: null, created_at: '2026-12-01T03:00:04.000000Z',
  },
  {
    id: 4, meter: 'views', period: '2026-09', plan: 'studio', used: 340_000, included: 100_000, overage: 240_000, units: 240, amount: 24_000,
    currency: 'usd', status: 'waived', note: 'A crawler on their staging site.', stripe_invoice_id: null, decided_by: { id: 1, name: 'Staff User' },
    decided_at: '2026-10-02T09:00:00.000000Z', created_at: '2026-10-01T03:00:02.000000Z',
  },
]
/** The same months on the owner's billing page. */
export const usageMonthsFixture: UsageMonth[] = [
  { id: 7, meter: 'views', period: '2026-11', used: 108_210, included: 100_000, overage: 8_210, units: 9, amount: 900, currency: 'usd', status: 'invoiced' },
  { id: 5, meter: 'views', period: '2026-10', used: 121_000, included: 100_000, overage: 21_000, units: 21, amount: 2100, currency: 'usd', status: 'review' },
  { id: 4, meter: 'views', period: '2026-09', used: 340_000, included: 100_000, overage: 240_000, units: 240, amount: 24_000, currency: 'usd', status: 'waived' },
]
/** Waiting for staff, with the agency (the staff list). */
export const heldUsageInvoicesFixture: UsageInvoice[] = [
  {
    ...usageInvoicesFixture[0], id: 9, period: '2026-11', used: 462_900, overage: 362_900, units: 363, amount: 36_300, status: 'held',
    note: 'Over 3× the allowance: check the numbers before invoicing.', stripe_invoice_id: null,
    agency: { id: 2, name: 'Harbour & Co', slug: 'harbour-co' },
  },
  {
    ...usageInvoicesFixture[0], id: 8, period: '2026-11', used: 111_000, overage: 11_000, units: 11, amount: 1100, status: 'failed',
    note: 'Stripe: No such customer: cus_8f2', stripe_invoice_id: null, agency: { id: 3, name: 'Fieldnotes', slug: 'fieldnotes' },
  },
]

/** An owner's billing page during the trial: no subscription, no Stripe customer yet. */
export const billingFixture: Billing = {
  ...trialSummaryFixture,
  ends_at: '2026-12-06T15:00:00.000000Z',
  interval: null,
  cancelled: false,
  has_subscription: false,
  has_customer: false,
  usage: { workspaces: { used: 3, limit: 10 }, members: { used: 4, limit: null }, submissions: { used: 412, limit: 5_000 } },
  metered: [{ ...meteredFixture, used: 0, billable: 0, billed: false }],
  usage_invoices: [],
  currency: 'usd',
  plans: billingPlansFixture,
}
/** Paying for Studio, yearly. */
export const activeBillingFixture: Billing = {
  ...billingFixture,
  status: 'active',
  interval: 'year',
  ends_at: null,
  has_subscription: true,
  has_customer: true,
  metered: [meteredOverFixture],
  usage_invoices: usageMonthsFixture,
}
export const cancelledBillingFixture: Billing = { ...activeBillingFixture, cancelled: true, ends_at: '2027-01-10T15:00:00.000000Z' }
export const pastDueBillingFixture: Billing = { ...activeBillingFixture, status: 'past_due', interval: 'month' }
export const compedBillingFixture: Billing = {
  ...billingFixture,
  ...billingSummaryFixture,
  interval: null,
  usage: { workspaces: { used: 3, limit: 25 }, members: { used: 4, limit: null }, submissions: { used: 1_930, limit: 25_000 } },
  metered: [{ ...meteredOverFixture, included: 500_000, used: 514_000, billable: 0, overage: 0, units: 0, amount: 0, billed: false }],
}
/** The trial ended with no plan: read-only, limits at zero. */
export const lapsedBillingFixture: Billing = {
  ...billingFixture,
  ...lapsedSummaryFixture,
  has_customer: true,
  usage: { workspaces: { used: 3, limit: 0 }, members: { used: 4, limit: 0 }, submissions: { used: 0, limit: 0 } },
  metered: [{ ...meteredFixture, used: 0, included: 0, billed: false }],
}

/** Staff grants on one agency, newest first: the current comp, then a revoked one. */
export const grantsFixture: Grant[] = [
  {
    id: 3,
    plan: 'agency',
    limits: { workspaces: 40 },
    note: 'Design partner through the beta.',
    active: true,
    ends_at: '2027-06-30T23:59:59.000000Z',
    revoked_at: null,
    granted_by: { id: 1, name: 'Staff User' },
    created_at: '2026-11-20T10:00:00.000000Z',
  },
  {
    id: 2,
    plan: null,
    limits: { members: 30 },
    note: 'Extra seats for the agency offsite.',
    active: false,
    ends_at: null,
    revoked_at: '2026-11-20T10:00:00.000000Z',
    granted_by: { id: 1, name: 'Staff User' },
    created_at: '2026-11-02T10:00:00.000000Z',
  },
  {
    id: 1,
    plan: 'studio',
    limits: null,
    note: 'Longer trial while they move from the old tool.',
    active: false,
    ends_at: '2026-10-31T00:00:00.000000Z',
    revoked_at: null,
    granted_by: null,
    created_at: '2026-10-01T10:00:00.000000Z',
  },
]

// ---- Agencies ------------------------------------------------------------------------------
export const agencyFixture: Agency = {
  id: 1,
  name: 'Northwind Studio',
  slug: 'northwind-studio',
  role: 'owner',
  members_count: 3,
  workspaces_count: 3,
  billing: billingSummaryFixture,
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
    billing: trialSummaryFixture,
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
  { id: 1, name: 'Aurora Coffee', slug: 'aurora-coffee', member_ids: [4], image_base_url: null, embed_key: 'k3x9aurora0coffee0embed1', embed_domains: ['auroracoffee.example', '*.auroracoffee.example'], turnstile_site_key: null, preview_data: [], created_at: '2026-10-05T09:00:00.000000Z', updated_at: '2026-10-05T09:00:00.000000Z' },
  { id: 2, name: 'Fjord Outdoor', slug: 'fjord-outdoor', member_ids: [], image_base_url: 'https://cdn.fjord-outdoor.example/email', embed_key: 'f7q2fjord0outdoor0embed2', embed_domains: [], turnstile_site_key: null, preview_data: [{ tag: '{{ first_name }}', value: 'Ada' }], created_at: '2026-10-06T09:00:00.000000Z', updated_at: '2026-11-20T09:00:00.000000Z' },
  { id: 3, name: 'Lumen Bank', slug: 'lumen-bank', member_ids: [4, 5], image_base_url: null, embed_key: 'b5m8lumen0bank0embed0003', embed_domains: [], turnstile_site_key: null, preview_data: [], created_at: '2026-10-07T09:00:00.000000Z', updated_at: '2026-10-07T09:00:00.000000Z' },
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
    billing: trialSummaryFixture,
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
    billing: billingSummaryFixture,
    created_at: '2026-10-01T09:00:00.000000Z',
  },
  {
    id: 3,
    name: 'Quarry Lane',
    slug: 'quarry-lane',
    owners: [{ id: 9, name: 'Quinn Lane', email: 'quinn@quarrylane.example' }],
    members_count: 2,
    workspaces_count: 4,
    billing: lapsedSummaryFixture,
    created_at: '2026-09-01T09:00:00.000000Z',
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

// ---- Email builder (the seeded Aurora Coffee workspace) -------------------------------------
const builderDates = { created_at: '2026-11-20T09:00:00.000000Z', updated_at: '2026-11-24T16:00:00.000000Z' }

/** The brand style (first, `is_base`) and a Holiday overlay that only changes what it needs. */
export const stylesFixture: Style[] = [
  {
    ...builderDates,
    id: 1,
    name: 'Brand',
    is_base: true,
    settings: {
      colors: { background: '#F3EEE7', text: '#2B211B', muted: '#7A6A5E', primary: '#7B3F1D' },
      fonts: { heading: "Georgia, 'Times New Roman', serif" },
      type: { h1: 34 },
      button: { radius: 2 },
      custom: [{ name: 'accent', value: '#C8873A' }],
    },
    css: '.eyebrow { letter-spacing: 2px; text-transform: uppercase; color: var(--accent); }\n',
  },
  {
    ...builderDates,
    id: 2,
    name: 'Holiday',
    is_base: false,
    settings: {
      colors: { background: '#0F3B2E', primary: '#B3261E' },
      custom: [{ name: 'accent', value: '#B3261E' }],
    },
    css: '.eyebrow { letter-spacing: 3px; }\n',
  },
]
export const brandStyleFixture: Style = stylesFixture[0]
export const overlayStyleFixture: Style = stylesFixture[1]

export const blocksFixture: Block[] = [
  {
    ...builderDates,
    id: 3,
    name: 'Footer',
    slug: 'footer',
    description: null,
    mjml: '<mj-section padding="24px 0">\n  <mj-column>\n    <mj-text mj-class="muted" align="center" font-size="13px">Aurora Coffee, 12 Harbour Street, Bergen<br /><a href="https://example.com/unsubscribe">Unsubscribe</a></mj-text>\n  </mj-column>\n</mj-section>\n',
  },
  {
    ...builderDates,
    id: 2,
    name: 'Header',
    slug: 'header',
    description: null,
    mjml: '<mj-section mj-class="surface" padding="24px 0 8px">\n  <mj-column>\n    <mj-include path="wordmark" />\n    <mj-divider border-color="var(--accent)" />\n  </mj-column>\n</mj-section>\n',
  },
  {
    ...builderDates,
    id: 1,
    name: 'Wordmark',
    slug: 'wordmark',
    description: 'The name, set in the heading font. Used by the header.',
    mjml: '<mj-text mj-class="h2" align="center" color="var(--color-primary)">Aurora Coffee</mj-text>\n',
  },
]

export const templateFixture: Template = {
  ...builderDates,
  id: 1,
  name: 'Welcome',
  subject: 'Welcome to Aurora Coffee',
  preheader: 'Your first bag ships this week.',
  style_id: null,
  variables: [],
  utm: {},
  mjml: `<mjml>
  <mj-body>
    <mj-include path="header" />
    <mj-section mj-class="surface" padding="16px 0 32px">
      <mj-column>
        <mj-text css-class="eyebrow" font-size="12px">Welcome</mj-text>
        <mj-text mj-class="h1">Good coffee, on a schedule.</mj-text>
        <mj-text>Thanks for subscribing. Your first bag is roasted on Monday and ships the same day.</mj-text>
        <mj-button href="https://example.com">See your subscription</mj-button>
      </mj-column>
    </mj-section>
    <mj-include path="footer" />
  </mj-body>
</mjml>
`,
}

/** MJML the visual builder must leave alone: a comment, an ESP conditional, odd indentation, an unknown tag. */
export const espTemplateMjmlFixture = `<mjml>
  <mj-body>
    <!-- Header: do not touch -->
    <mj-include path="header" />
    {{#if vip}}
      <mj-section mj-class="surface">
        <mj-column>
            <mj-text mj-class="h2">Hello, VIP</mj-text>
          <mj-button href="https://example.com/vip"   align="left">See your perks</mj-button>
        </mj-column>
      </mj-section>
    {{/if}}
    <mj-section>
      <mj-column width="50%">
        <mj-image src="asset:hero.jpg" alt="Beans" data-tracking="hero" />
      </mj-column>
      <mj-column width="50%">
        <mj-carousel>
          <mj-carousel-image src="https://example.com/a.png" />
        </mj-carousel>
      </mj-column>
    </mj-section>
    <mj-include path="footer" />
  </mj-body>
</mjml>
`

export const templatesFixture: TemplateSummary[] = [
  {
    id: 2,
    name: 'December offer',
    subject: 'A winter roast, for three weeks only',
    preheader: null,
    style_id: 2,
    created_at: '2026-11-21T09:00:00.000000Z',
    updated_at: '2026-11-25T11:30:00.000000Z',
  },
  {
    id: 1,
    name: 'Welcome',
    subject: 'Welcome to Aurora Coffee',
    preheader: 'Your first bag ships this week.',
    style_id: null,
    created_at: '2026-11-20T09:00:00.000000Z',
    updated_at: '2026-11-24T16:00:00.000000Z',
  },
]

// ---- Workspace images ------------------------------------------------------------------------
/** A flat placeholder picture as a data URI, so stories show thumbnails with no network. */
const picture = (w: number, h: number, fill: string, label: string, band = false) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<rect width="100%" height="100%" fill="${fill}"/>` +
      `<text x="50%" y="50%" fill="#F3EEE7" font-family="Georgia,serif" font-size="${Math.round(h / 6)}" text-anchor="middle" dominant-baseline="middle">${label}</text>` +
      (band
        ? `<rect y="${h - Math.round(h / 12)}" width="100%" height="${Math.round(h / 12)}" fill="#000" opacity=".7"/>` +
          `<text x="50%" y="${h - Math.round(h / 24)}" fill="#fff" font-family="monospace" font-size="${Math.round(h / 30)}" text-anchor="middle" dominant-baseline="middle">PREVIEW IMAGE - HOSTED BY MOSSO LABS</text>`
        : '') +
      '</svg>',
  )}`

const asset = (id: number, name: string, mime: string, size: number, width: number, height: number, fill: string, label: string): Asset => ({
  id,
  name,
  mime,
  size,
  width,
  height,
  url: picture(width, height, fill, label),
  url_expires_at: '2026-11-25T16:00:00.000000Z',
  public_url: picture(width, height, fill, label, true),
  created_at: '2026-11-20T09:00:00.000000Z',
  updated_at: '2026-11-24T16:00:00.000000Z',
})

/** The Aurora Coffee images, by name (as the API lists them). */
export const assetsFixture: Asset[] = [
  asset(2, 'beans-close-up.png', 'image/png', 1_482_113, 1600, 1600, '#2B211B', 'Beans'),
  asset(1, 'hero.jpg', 'image/jpeg', 22_630, 1200, 600, '#7B3F1D', 'Aurora Coffee'),
  asset(3, 'logo.gif', 'image/gif', 4_210, 240, 80, '#C8873A', 'Logo'),
]
export const assetFixture: Asset = assetsFixture[1]

/** Builder entries in an agency's log: they record the workspace's id in `properties`. */
export const builderActivitiesFixture: Activity[] = [
  {
    id: 13,
    event: 'updated',
    description: 'updated',
    causer: { id: 3, name: 'Admin User' },
    subject: { type: 'template', id: 2 },
    changes: { attributes: { name: 'December offer' }, old: { name: 'Winter offer' } },
    properties: { workspace_id: 1 },
    created_at: '2026-11-25T11:30:00.000000Z',
  },
  {
    id: 12,
    event: 'created',
    description: 'created',
    causer: { id: 4, name: 'Member User' },
    subject: { type: 'block', id: 3 },
    changes: { attributes: { name: 'Footer' } },
    properties: { workspace_id: 1 },
    created_at: '2026-11-24T10:00:00.000000Z',
  },
  {
    id: 11,
    event: 'deleted',
    description: 'deleted',
    causer: { id: 2, name: 'Owner User' },
    subject: { type: 'style', id: 5 },
    changes: { old: { name: 'Black Friday' } },
    properties: { workspace_id: 1 },
    created_at: '2026-11-23T10:00:00.000000Z',
  },
]

// ---- API tokens ----------------------------------------------------------------------------
/** My API tokens, newest first, as GET /user/tokens lists them (no secret). Relative to FIXED_NOW. */
export const apiTokensFixture: ApiToken[] = [
  {
    id: 14,
    name: 'Claude Code on my laptop',
    agency: { name: 'Northwind Studio', slug: 'northwind-studio' },
    token: null,
    last_used_at: '2026-11-25T13:12:00.000000Z',
    expires_at: '2027-02-23T09:00:00.000000Z',
    created_at: '2026-11-25T09:00:00.000000Z',
  },
  {
    id: 9,
    name: 'Cursor, Harbour & Pine',
    agency: { name: 'Harbour & Pine', slug: 'harbour-pine' },
    token: null,
    last_used_at: null,
    expires_at: '2027-11-12T09:00:00.000000Z',
    created_at: '2026-11-12T09:00:00.000000Z',
  },
  {
    id: 3,
    name: 'CI preview bot',
    agency: { name: 'Northwind Studio', slug: 'northwind-studio' },
    token: null,
    last_used_at: '2026-10-30T16:40:00.000000Z',
    expires_at: '2026-11-01T09:00:00.000000Z',
    created_at: '2026-10-02T09:00:00.000000Z',
  },
]

/** The answer to POST /user/tokens: the only time `token` (the secret) is present. */
export const createdApiTokenFixture: ApiToken = {
  ...apiTokensFixture[0],
  id: 15,
  name: 'Claude Code on my laptop',
  token: '15|q8Zr2LwXk4mYb7NpT1sVd9HcJfA3uE6oGiR0xKnP5e1b2c3d',
  last_used_at: null,
}

/** The MCP server URL stories show. */
export const mcpUrlFixture = 'https://api.mossolabs.localhost/mcp'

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

/** A 403, as a member gets for changing a live countdown's timing. */
export const forbiddenError = new ApiError(403, 'This countdown is on a live pop-up, so only owners and admins change when it ends or what it does then. You can rename it.', {})

// ---- Projects ---------------------------------------------------------------------------------
/** Who work in Aurora Coffee can be given to. */
export const peopleFixture: Person[] = [
  { id: 1, name: 'Ada Owner' },
  { id: 2, name: 'Grace Admin' },
  { id: 3, name: 'Linus Member' },
]
const person = (id: number) => peopleFixture.find((p) => p.id === id)!

/** `state`: true for done, or the open column it is in (To do unless said). */
const task = (
  id: number,
  deliverable_id: number | null,
  title: string,
  stage: Task['stage'],
  due_on: string | null,
  state: boolean | 'in_progress' = false,
  assignee: number | null = null,
): Task => ({
  id,
  deliverable_id,
  title,
  status: state === true ? 'done' : state === 'in_progress' ? 'in_progress' : 'todo',
  stage,
  due_on,
  assignee: assignee ? person(assignee) : null,
  done: state === true,
  done_at: state === true ? '2026-11-24T10:00:00.000000Z' : null,
  done_by: state === true ? person(3) : null,
  waits_on: [],
  blocked: false,
  due_before_blocker: false,
})

/** One of each state worth showing: ready for review, signed off with an open task, no tasks, overdue. */
export const deliverablesFixture: Deliverable[] = [
  {
    id: 1,
    name: 'Welcome email',
    kind: 'email',
    description: 'Sent the moment someone joins the coffee club.',
    status: 'in_progress',
    due_on: '2026-12-08',
    owner: person(3),
    template: { id: 1, name: 'Welcome' },
    approved_by: null,
    approved_at: null,
    flags: ['ready_for_review'],
    tasks: [
      task(1, 1, 'Write the copy', 'copy', '2026-11-27', true, 3),
      task(2, 1, 'Design the email', 'design', '2026-12-01', true, 2),
      task(3, 1, 'Build the email', 'build', '2026-12-04', true, 3),
      task(4, 1, 'QA and internal review', 'review', '2026-12-06', true, 2),
    ],
  },
  {
    id: 2,
    name: 'Donation form',
    kind: 'form',
    description: null,
    status: 'approved',
    due_on: '2026-12-10',
    owner: person(2),
    template: null,
    approved_by: person(1),
    approved_at: '2026-11-25T09:00:00.000000Z',
    flags: ['open_tasks'],
    tasks: [
      task(5, 2, 'Build the form', 'build', '2026-12-04', true, 3),
      // Waits on a task still open, and is due before it: blocked, with a warning.
      { ...task(6, 2, 'Test a submission', 'review', '2026-12-03'), waits_on: [5, 8], blocked: true, due_before_blocker: true },
    ],
  },
  {
    id: 3,
    name: 'Supporter survey',
    kind: 'other',
    description: null,
    status: 'planned',
    due_on: null,
    owner: null,
    template: null,
    approved_by: null,
    approved_at: null,
    flags: ['no_tasks'],
    tasks: [],
  },
  {
    id: 4,
    name: 'Email 2',
    kind: 'email',
    description: null,
    status: 'in_review',
    due_on: '2026-11-20',
    owner: person(3),
    template: null,
    approved_by: null,
    approved_at: null,
    flags: ['overdue'],
    tasks: [
      task(7, 4, 'Write the copy', 'copy', '2026-11-27', true),
      { ...task(8, 4, 'Build the email', 'build', '2026-12-04', false, 3), waits_on: [7, 9], blocked: true },
    ],
  },
]

export const projectFixture: Project = {
  id: 1,
  name: 'Winter appeal',
  code: 'AUR-0142',
  brief: 'Aurora Coffee wants a winter appeal for its growers’ fund.\n\nDeliverables:\n- Welcome email\n- Donation form\n- Supporter survey\n\n  Tone: warm, short sentences.',
  status: 'active',
  due_on: '2026-12-12',
  stage_dates: { copy: '2026-11-27', design: '2026-12-01', build: '2026-12-04', review: '2026-12-06' },
  owner: person(2),
  workspace: { slug: 'aurora-coffee', name: 'Aurora Coffee' },
  progress: { deliverables: 4, deliverables_done: 1, tasks: 9, tasks_done: 6 },
  deliverables: deliverablesFixture,
  tasks: [task(9, null, 'Book the kick-off call', null, '2026-11-26', false, 2)],
  created_at: '2026-11-20T09:00:00.000000Z',
  updated_at: '2026-11-25T11:30:00.000000Z',
}

const summary = (p: Project): ProjectSummary => ({
  id: p.id,
  name: p.name,
  code: p.code,
  status: p.status,
  due_on: p.due_on,
  owner: p.owner,
  workspace: p.workspace,
  progress: p.progress,
  deliverables: p.deliverables.map(({ id, name, kind, status, due_on, flags }) => ({ id, name, kind, status, due_on, flags })),
  updated_at: p.updated_at,
})

/** Across two workspaces (the agency-wide list). */
export const projectSummariesFixture: ProjectSummary[] = [
  summary(projectFixture),
  {
    ...summary(projectFixture),
    id: 2,
    name: 'Spring launch',
    code: null,
    status: 'on_hold',
    due_on: null,
    owner: null,
    progress: { deliverables: 2, deliverables_done: 0, tasks: 0, tasks_done: 0 },
    deliverables: [
      { id: 11, name: 'Launch email', kind: 'email', status: 'planned', due_on: null, flags: ['no_tasks'] },
      { id: 12, name: 'Launch page', kind: 'landing_page', status: 'planned', due_on: null, flags: ['no_tasks'] },
    ],
  },
  {
    ...summary(projectFixture),
    id: 3,
    name: 'Trail guide series',
    code: 'FJO-0007',
    status: 'completed',
    due_on: '2026-10-30',
    workspace: { slug: 'fjord-outdoor', name: 'Fjord Outdoor' },
    progress: { deliverables: 3, deliverables_done: 3, tasks: 12, tasks_done: 12 },
    deliverables: [
      { id: 21, name: 'Email 1', kind: 'email', status: 'delivered', due_on: '2026-10-10', flags: [] },
      { id: 22, name: 'Email 2', kind: 'email', status: 'delivered', due_on: '2026-10-20', flags: [] },
      { id: 23, name: 'Email 3', kind: 'email', status: 'delivered', due_on: '2026-10-30', flags: [] },
    ],
  },
]

// ---- Pop-ups ------------------------------------------------------------------------
export const popupDocumentFixture: Popup['data'] = {
  root: {
    props: { background: '#ffffff', color: '#16171a', font: '', headingFont: '', width: 480, padding: 32, align: 'left', close: true },
  },
  content: [
    { type: 'Heading', props: { id: 'Heading-1', text: 'The winter roast is back', level: 'h2', color: '', align: '' } },
    { type: 'Text', props: { id: 'Text-1', text: 'Dark chocolate, orange peel, a long finish.\nRoasted until 23 December.', size: 16, color: '', align: '' } },
    {
      type: 'Columns',
      props: {
        id: 'Columns-1',
        gap: 12,
        stack: true,
        left: [{ type: 'Button', props: { id: 'Button-1', label: 'Order now', href: 'https://example.com/winter', background: '#c92a18', color: '#ffffff', radius: 0, align: '', full: true } }],
        right: [{ type: 'Button', props: { id: 'Button-2', label: 'See all coffee', href: 'https://example.com/shop', background: '#16171a', color: '#ffffff', radius: 0, align: '', full: true } }],
      },
    },
  ],
}

/** 30 days to 2026-12-23: a launch spike, then a weekly rhythm. */
export const popupStatsFixture: PopupStats = (() => {
  const daily = Array.from({ length: 30 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 10, 24 + i)).toISOString().slice(0, 10)
    const views = i < 9 ? 0 : Math.round(380 + 220 * Math.sin(i / 1.2) + (i === 10 ? 900 : 0) + i * 12)
    return { day, views, clicks: Math.round(views * 0.031), closes: Math.round(views * 0.42), submits: Math.round(views * 0.018) }
  })
  const sum = (k: 'views' | 'clicks' | 'closes' | 'submits') => daily.reduce((n, d) => n + d[k], 0)
  return { days: 30, from: daily[0].day, to: daily[29].day, totals: { views: sum('views'), clicks: sum('clicks'), closes: sum('closes'), submits: sum('submits') }, daily }
})()

export const popupRulesFixture: PopupRules = {
  trigger: 'delay',
  delay: 5,
  scroll: 50,
  pages: 'all',
  paths: [],
  devices: 'all',
  frequency: 'days',
  frequency_days: 7,
  starts_at: null,
  ends_at: null,
}

export const popupFixture: Popup = {
  ...builderDates,
  id: 1,
  name: 'Winter roast',
  kind: 'modal',
  status: 'draft',
  data: popupDocumentFixture,
  rules: popupRulesFixture,
  version: 0,
  published_at: null,
  published_by: null,
  has_unpublished_changes: true,
}

export const livePopupFixture: Popup = {
  ...popupFixture,
  status: 'live',
  version: 3,
  published_at: '2026-12-20T15:30:00.000000Z',
  published_by: { id: 2, name: 'Admin User' },
  has_unpublished_changes: false,
}

export const popupsFixture: PopupSummary[] = [
  { ...builderDates, id: 1, name: 'Winter roast', kind: 'modal', status: 'draft', version: 0, published_at: null, views_30d: 0, clicks_30d: 0, submits_30d: 0 },
  { ...builderDates, id: 2, name: 'Free shipping bar', kind: 'bar_top', status: 'live', version: 2, published_at: '2026-12-18T10:00:00.000000Z', views_30d: 12840, clicks_30d: 391, submits_30d: 0 },
  { ...builderDates, id: 3, name: 'Newsletter nudge', kind: 'slide_in', status: 'paused', version: 1, published_at: '2026-12-01T10:00:00.000000Z', views_30d: 2210, clicks_30d: 0, submits_30d: 46 },
]

// ---- Countdowns and goals ---------------------------------------------------------------
export const gifLookFixture: Countdown['gif'] = {
  width: 480, font: 'sans', units: 'dhms', background: '#FFFFFF', color: '#16171A', label_color: '#6B6F76',
  labels: { d: 'Days', h: 'Hours', m: 'Minutes', s: 'Seconds' },
  layout: 'plain', tile: '#F1F1EE', split: false, radius: 0, border: null, shadow: false, separator: 'colon', gap: null, digit_gap: 4,
}
/** A client's saved looks. */
export const looksFixture: Look[] = [
  { ...builderDates, id: 1, kind: 'countdown', name: 'Holiday flip', settings: { layout: 'digits', size: 44, color: '#c8102e', background: '#ffffff', split: true, radius: 4, shadow: true, gap: 18, labelSize: 12, labelColor: '#ffffff' } },
  { ...builderDates, id: 2, kind: 'countdown', name: 'Slim bar', settings: { layout: 'inline', size: 20, gap: 10 } },
]
/** A client's saved goal looks. */
export const goalLooksFixture: Look<'goal'>[] = [
  { ...builderDates, id: 5, kind: 'goal', name: 'Appeal thermometer', settings: { shape: 'thermometer', milestones: true, barColor: '#c8102e', trackColor: '#f1f1ee', supportersText: '{supporters} donors', length: 220, height: 14 } },
  { ...builderDates, id: 6, kind: 'goal', name: 'Dark ring', settings: { shape: 'ring', size: 140, barColor: '#16171a', color: '#16171a', text: '{percent}% there' } },
]
const gifLinks = (publicId: string) => ({
  gif_url: `https://api.mossolabs.example/c/${publicId}.gif`,
  preview_gif_url: `https://api.mossolabs.example/c/${publicId}.gif?preview=1`,
})

export const countdownsFixture: Countdown[] = [
  {
    id: 3, name: 'Winter sale ends', mode: 'deadline', ends_at: '2027-02-01T04:59:00.000000Z', timezone: 'America/New_York', duration: null,
    after: 'hide_popup', ended_text: null, used_by: [{ id: 2, name: 'Free shipping bar', live: true }, { id: 1, name: 'Winter roast', live: false }],
    slug: 'winter-sale-ends', gif: gifLookFixture, ...gifLinks('k3j9x2m4p7q1w8e5r6t0y2u4'), opens_30d: 18420,
    created_at: '2026-12-01T10:00:00.000000Z', updated_at: '2026-12-10T10:00:00.000000Z',
  },
  {
    id: 4, name: 'First-visit offer', mode: 'evergreen', ends_at: null, timezone: 'UTC', duration: 900,
    after: 'text', ended_text: 'The offer has ended.', used_by: [],
    slug: 'first-visit-offer', gif: gifLookFixture, gif_url: null, preview_gif_url: null, opens_30d: 0,
    created_at: '2026-12-02T10:00:00.000000Z', updated_at: '2026-12-02T10:00:00.000000Z',
  },
  {
    id: 5, name: 'Black Friday', mode: 'deadline', ends_at: '2026-11-28T05:00:00.000000Z', timezone: 'America/New_York', duration: null,
    after: 'zero', ended_text: null, used_by: [],
    slug: 'black-friday', gif: { ...gifLookFixture, background: '#16171A', color: '#FFFFFF', label_color: '#C8102E' }, ...gifLinks('b2n8v4c6x0z1a3s5d7f9g1h3'), opens_30d: 0,
    created_at: '2026-11-01T10:00:00.000000Z', updated_at: '2026-11-01T10:00:00.000000Z',
  },
]
// ---- Fonts ----------------------------------------------------------------------------------

export const fontsFixture: Font[] = [
  {
    id: 3, name: 'Aurora Display', weight: 700, format: 'otf', size: 48_210, web_size: 21_904, family: 'Mosso F3', key: 'u:3',
    url: 'https://api.mossolabs.example/f/a8s7d6f5g4h3j2k1l0z9x8c7.woff2',
    licence_confirmed_by: { id: 2, name: 'Alex Admin' }, licence_confirmed_at: '2026-12-20T10:00:00.000000Z', created_at: '2026-12-20T10:00:00.000000Z',
    used_by: { popups: [{ id: 2, name: 'Free shipping bar', live: true }, { id: 1, name: 'Winter roast', live: false }], countdowns: [{ id: 3, name: 'Winter sale ends' }], goals: [] },
  },
  {
    id: 4, name: 'Aurora Text', weight: 400, format: 'ttf', size: 96_400, web_size: null, family: 'Mosso F4', key: 'u:4',
    url: 'https://api.mossolabs.example/f/q1w2e3r4t5y6u7i8o9p0a1s2.ttf',
    licence_confirmed_by: null, licence_confirmed_at: '2026-12-21T10:00:00.000000Z', created_at: '2026-12-21T10:00:00.000000Z',
    used_by: { popups: [], countdowns: [], goals: [] },
  },
]

/** A goal's email image look: the server's defaults (Goal::IMAGE_DEFAULTS). */
export const goalImageFixture: Goal['image'] = {
  width: 480, shape: 'bar', font: 'sans', background: '#FFFFFF', fill: '#16171A', track: '#E8E8E4', color: '#16171A', label_color: '#6B6F76',
  text: '{current} raised of {target}', supporters_text: '', milestones: false, height: 14, radius: 7, segments: 10, length: 200, size: 120,
}
const goalLinks = (publicId: string) => ({
  image_url: `https://api.mossolabs.example/g/${publicId}.png`,
  preview_image_url: `https://api.mossolabs.example/g/${publicId}.png?preview=1`,
})
export const goalsFixture: Goal[] = [
  {
    id: 7, name: 'Coffee for the food bank', current: 3120, target: 5000, format: 'currency', currency: 'USD',
    start: 0, supporters: 312, milestones: [{ amount: 2500, label: 'Match unlocked' }, { amount: 4000, label: '' }], stretch: [7500],
    slug: 'coffee-for-the-food-bank', image: { ...goalImageFixture, fill: '#C8102E', supporters_text: '{supporters} donors', milestones: true }, ...goalLinks('f4d8s2a6g1h5j9k3l7z0x4c8'), opens_30d: 2210,
    used_by: [{ id: 2, name: 'Free shipping bar', live: true }], created_at: '2026-12-01T10:00:00.000000Z', updated_at: '2026-12-20T10:00:00.000000Z',
  },
  {
    id: 8, name: 'Pledges', current: 412, target: 1000, format: 'number', currency: null, start: 0, supporters: null, milestones: [], stretch: [],
    slug: 'pledges', image: goalImageFixture, ...goalLinks('p1l2e3d4g5e6s7a8b9c0d1e2'), opens_30d: 0,
    used_by: [], created_at: '2026-12-01T10:00:00.000000Z', updated_at: '2026-12-01T10:00:00.000000Z',
  },
]

// ---- Sign-ups (pop-up forms) ------------------------------------------------------------------

const signUp = (id: number, email: string, extra: Partial<FormSubmission> = {}): FormSubmission => ({
  id,
  popup_id: 1,
  popup_name: 'Winter roast',
  email,
  fields: [
    { id: 'EmailField-1', type: 'email', label: 'Email', value: email },
    { id: 'TextField-1', type: 'text', label: 'First name', value: email.split('@')[0].replace(/^./, (c) => c.toUpperCase()) },
    { id: 'SelectField-1', type: 'select', label: 'Brews with', value: 'Pour-over' },
    { id: 'ConsentField-1', type: 'consent', label: 'I agree to receive emails from Aurora Coffee.', value: true },
  ],
  consent_text: 'I agree to receive emails from Aurora Coffee.',
  consented_at: '2026-12-20T14:02:11.000000Z',
  page: '/shop/winter-roast',
  created_at: '2026-12-20T14:02:11.000000Z',
  updated_at: '2026-12-20T14:02:11.000000Z',
  ...extra,
})

export const submissionsFixture: FormSubmission[] = [
  signUp(3, 'maya@example.com', { created_at: '2026-12-22T09:15:00.000000Z' }),
  signUp(2, 'jonas@example.com', {
    popup_id: null,
    popup_name: 'Autumn list (deleted)',
    consent_text: null,
    consented_at: null,
    page: null,
    fields: [
      { id: 'EmailField-1', type: 'email', label: 'Email', value: 'jonas@example.com' },
      { id: 'CheckboxField-1', type: 'checkbox', label: 'Send me the monthly roundup', value: false },
    ],
  }),
  signUp(1, 'ada@example.com'),
]

export const submissionsOverviewFixture: SubmissionsOverview = { visible: 3, held: 0, month: { used: 412, limit: 5000 }, plan_name: 'Studio' }

/** Saw the consent box and left it unticked. */
export const declinedSubmissionFixture: FormSubmission = signUp(4, 'lea@example.com', {
  consent_text: null,
  consented_at: null,
  fields: [
    { id: 'EmailField-1', type: 'email', label: 'Email', value: 'lea@example.com' },
    { id: 'ConsentField-1', type: 'consent', label: 'I agree to receive emails from Aurora Coffee.', value: false },
  ],
})

// ---- A client's tasks, across its projects --------------------------------------------------------
const aurora = { slug: 'aurora-coffee', name: 'Aurora Coffee' }
const listed = (
  t: Task,
  deliverable: string | null,
  project: WorkspaceTask['project'] = { id: 1, name: 'Winter roast launch', code: 'AUR-24' },
  workspace: WorkspaceTask['workspace'] = aurora,
): WorkspaceTask => {
  const { id, title, status, stage, due_on, assignee, done, done_at, done_by, deliverable_id } = t
  const forDeliverable = deliverable_id && deliverable ? { id: deliverable_id, name: deliverable } : null
  return { id, title, status, stage, due_on, assignee, done, done_at, done_by, workspace, project, deliverable: forDeliverable, blocked_by: [] }
}

/** Aurora Coffee's open tasks, soonest due first. */
export const workspaceTasksFixture: WorkspaceTask[] = [
  listed(task(9, null, 'Book the kick-off call', null, '2026-11-26', false, 2), null),
  { ...listed(task(8, 4, 'Build the email', 'build', '2026-12-04', 'in_progress', 3), 'Welcome email'), blocked_by: [{ id: 9, title: 'Book the kick-off call' }] },
  listed(task(6, 2, 'Test a submission', 'review', '2026-12-06'), 'Coffee club form'),
  listed(task(21, null, 'Send the brief to the roaster', 'copy', null, false, 1), null, { id: 2, name: 'Spring menu', code: null }),
]

/** The same client's done tasks. */
export const doneWorkspaceTasksFixture: WorkspaceTask[] = [
  listed(task(5, 2, 'Build the form', 'build', '2026-12-04', true, 3), 'Coffee club form'),
  listed(task(7, 4, 'Write the copy', 'copy', '2026-11-27', true), 'Welcome email'),
]

/** The agency's board: every client's open tasks, and what was done lately. */
export const agencyTasksFixture: WorkspaceTask[] = [
  ...workspaceTasksFixture,
  listed(task(31, 32, 'Shoot the tent range', 'design', '2026-12-02', 'in_progress', 2), 'Winter catalogue', { id: 3, name: 'Winter catalogue', code: 'FJO-07' }, {
    slug: 'fjord-outdoor',
    name: 'Fjord Outdoor',
  }),
  listed(task(32, null, 'Agree the send dates', null, '2026-12-08'), null, { id: 4, name: 'Year-end statements', code: null }, { slug: 'lumen-bank', name: 'Lumen Bank' }),
  ...doneWorkspaceTasksFixture,
]

// ---- Knowledge ------------------------------------------------------------------------------

/** A client's doc, with most of the Markdown a team writes: headings, lists, a table, code, a link. */
export const docFixture: Doc = {
  id: 1,
  title: 'Brand voice',
  body: [
    '## Tone',
    '',
    'Warm, plain and a little dry. Write like the barista who knows your order, not like a bank.',
    '',
    '- Sentence case in subject lines; no exclamation marks.',
    '- Say "coffee", never "beverage". Roasts are named, not numbered.',
    '- Prices always with the currency: **$14 a bag**.',
    '',
    '## Words we avoid',
    '',
    '| Avoid | Say |',
    '| --- | --- |',
    '| Indulge | Enjoy |',
    '| Artisanal | Small-batch |',
    '',
    '### Before a send',
    '',
    '- [x] Subject under 50 characters',
    '- [ ] Preheader set',
    '',
    '> The roast is the hero, not the discount.',
    '',
    'Merge tag for a first name: `{{ first_name|default:"friend" }}`. See the [style guide](https://example.com/guide).',
  ].join('\n'),
  created_at: '2026-11-02T10:00:00.000000Z',
  created_by: { id: 2, name: 'Admin User' },
  updated_at: '2026-11-24T09:30:00.000000Z',
  updated_by: { id: 3, name: 'Member User' },
}

export const docsFixture: DocSummary[] = [
  {
    id: 1,
    title: 'Brand voice',
    excerpt: 'Tone Warm, plain and a little dry. Write like the barista who knows your order, not like a bank. Sentence case in subject lines; no exclamation marks.',
    updated_at: docFixture.updated_at,
    updated_by: docFixture.updated_by,
  },
  { id: 2, title: 'Contacts', excerpt: '', updated_at: '2026-11-25T14:20:00.000000Z', updated_by: { id: 2, name: 'Admin User' } },
  {
    id: 3,
    title: 'Sending details',
    excerpt: 'Aurora sends from Klaviyo. From: Aurora Coffee <hello@auroracoffee.example> Reply-to: support@auroracoffee.example',
    updated_at: '2026-10-01T08:00:00.000000Z',
    updated_by: null,
  },
]

export const goalLinksFixture: GoalLink[] = [
  {
    id: 2, name: 'Food bank office', url: null, created_by: { id: 2, name: 'Admin User' },
    expires_at: '2027-01-31T23:59:59.000000Z', expired: false, last_used_at: '2026-12-24T15:10:00.000000Z', created_at: '2026-12-20T09:00:00.000000Z',
  },
  {
    id: 1, name: 'Giving day volunteers', url: null, created_by: { id: 1, name: 'Owner User' },
    expires_at: '2026-12-01T23:59:59.000000Z', expired: true, last_used_at: null, created_at: '2026-11-20T09:00:00.000000Z',
  },
]

/** A link just made: the only answer with its `url`. */
export const goalLinkCreatedFixture: GoalLink = {
  ...goalLinksFixture[0], id: 3, name: 'Finance team', url: 'https://app.mossolabs.example/u#Jq8w2Lr5Tz0Kc7Vb1Nx4Hd6Fg9Ys3Pm2Qa8We5Rt', last_used_at: null, expires_at: null,
}

export const goalUpdatesFixture: GoalUpdate[] = [
  { id: 4, via: 'app', by: 'Admin User', current_before: 34_000, current_after: 3_400, supporters_before: 41, supporters_after: 41, created_at: '2026-12-24T15:20:00.000000Z' },
  { id: 3, via: 'link', by: 'Food bank office', current_before: 3_400, current_after: 34_000, supporters_before: 40, supporters_after: 41, created_at: '2026-12-24T15:10:00.000000Z' },
  { id: 2, via: 'link', by: 'Food bank office', current_before: 3_120, current_after: 3_400, supporters_before: 40, supporters_after: 40, created_at: '2026-12-23T11:00:00.000000Z' },
]

export const publicGoalFixture: PublicGoal = {
  agency: 'Northwind Studio',
  client: 'Aurora Coffee',
  link: { name: 'Food bank office', expires_at: '2027-01-31T23:59:59.000000Z' },
  goal: { name: 'Coffee for the food bank', current: 3_400, target: 5_000, start: 0, stretch: [], supporters: 41, format: 'currency', currency: 'USD' },
  updates: goalUpdatesFixture.map(({ by, current_before, current_after, supporters_before, supporters_after, created_at }, i) => ({
    by: i === 0 ? 'Northwind Studio' : (by ?? ''), current_before, current_after, supporters_before, supporters_after, created_at,
  })),
}
