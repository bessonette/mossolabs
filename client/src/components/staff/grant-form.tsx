import { z } from 'zod'
import { ErrorAlert } from '@/components/query-state'
import { isApiError } from '@/lib/api'
import type { StoreGrantBody } from '@/lib/api-client/types'
import { PLAN_LABELS, PLANS, toOptions, type Option } from '@/lib/constants'
import { revalidateLogic, useAppForm } from '@/lib/form'
import { cn } from '@/lib/utils'

interface Values {
  plan: '' | (typeof PLANS)[number]
  workspaces: string
  members: string
  views: string
  submissions: string
  note: string
  ends_on: string
}

const LIMIT_MAX = 10_000
const optionalLimit = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= LIMIT_MAX), `Enter a whole number from 1 to 10,000, or leave it empty.`)

const VIEWS_MAX = 1_000_000_000
const optionalViews = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= VIEWS_MAX), 'Enter a whole number of views, or leave it empty.')

const SUBMISSIONS_MAX = 100_000_000
const optionalSubmissions = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= SUBMISSIONS_MAX), 'Enter a whole number of sign-ups, or leave it empty.')

/** Today as `yyyy-mm-dd` in local time, what a date input gives. */
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const schema = z
  .object({
    plan: z.union([z.literal(''), z.enum(PLANS)]),
    workspaces: optionalLimit,
    members: optionalLimit,
    views: optionalViews,
    submissions: optionalSubmissions,
    note: z.string().trim().min(1, 'Say why. Other staff read it.').max(255, 'Keep the note under 255 characters.'),
    ends_on: z.string().refine((v) => v === '' || v >= today(), 'Pick today or a later date, or leave it empty.'),
  })
  .refine((v) => v.plan !== '' || [v.workspaces, v.members, v.views, v.submissions].some((l) => l.trim() !== ''), {
    message: 'Choose a plan or raise a limit.',
    path: ['plan'],
  })

const PLAN_OPTIONS: Option[] = [{ value: '', label: 'No plan change' }, ...toOptions(PLANS, PLAN_LABELS)]
const FIELDS = ['plan', 'limits', 'limits.workspaces', 'limits.members', 'limits.views', 'limits.submissions', 'note', 'ends_at'] as const

/** The form's values as the API's body: empty limits left out, the end date at the end of that day. */
function toGrantBody(value: Values): StoreGrantBody {
  const raised = {
    ...(value.workspaces.trim() ? { workspaces: Number(value.workspaces.trim()) } : {}),
    ...(value.members.trim() ? { members: Number(value.members.trim()) } : {}),
    ...(value.views.trim() ? { views: Number(value.views.trim()) } : {}),
    ...(value.submissions.trim() ? { submissions: Number(value.submissions.trim()) } : {}),
  }
  const limits = Object.keys(raised).length ? raised : undefined
  return {
    plan: value.plan || null,
    ...(limits ? { limits } : {}),
    note: value.note.trim(),
    ends_at: value.ends_on ? new Date(`${value.ends_on}T23:59:59`).toISOString() : null,
  }
}

export interface GrantFormProps {
  onSubmit: (body: StoreGrantBody) => void
  error?: unknown
  isPending?: boolean
  className?: string
}

/**
 * Grant an agency a plan without Stripe (a comp, a custom deal, a longer trial) and/or raise its
 * limits, with a note saying why and an optional end. It replaces the agency's current grant.
 */
export function GrantForm({ onSubmit, error, isPending, className }: GrantFormProps) {
  const form = useAppForm({
    defaultValues: { plan: '', workspaces: '', members: '', views: '', submissions: '', note: '', ends_on: '' } as Values,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit(toGrantBody(value)),
  })
  const server = (field: string) => (isApiError(error) ? error.fieldError(field) : undefined)
  const otherError = !!error && !FIELDS.some((f) => server(f))

  return (
    <form
      noValidate
      aria-busy={isPending}
      className={cn('flex flex-col gap-5', className)}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {otherError && <ErrorAlert compact error={error} />}
      <form.AppField name="plan">
        {(f) => (
          <f.SelectField
            label="Plan"
            options={PLAN_OPTIONS}
            description="Puts the agency on this plan without Stripe, Scale included. Leave it to only raise limits."
            serverError={server('plan')}
          />
        )}
      </form.AppField>
      <div className="grid gap-5 sm:grid-cols-2">
        <form.AppField name="workspaces">
          {(f) => (
            <f.TextField
              label="Clients (optional)"
              type="number"
              inputMode="numeric"
              min={1}
              max={LIMIT_MAX}
              description="Raises the plan’s limit."
              serverError={server('limits.workspaces') ?? server('limits')}
            />
          )}
        </form.AppField>
        <form.AppField name="members">
          {(f) => (
            <f.TextField
              label="People (optional)"
              type="number"
              inputMode="numeric"
              min={1}
              max={LIMIT_MAX}
              description="Raises the plan’s limit."
              serverError={server('limits.members')}
            />
          )}
        </form.AppField>
        <form.AppField name="views">
          {(f) => (
            <f.TextField
              label="Views a month (optional)"
              type="number"
              inputMode="numeric"
              min={1}
              max={VIEWS_MAX}
              description="Raises the allowance before overage."
              serverError={server('limits.views')}
            />
          )}
        </form.AppField>
        <form.AppField name="submissions">
          {(f) => (
            <f.TextField
              label="Sign-ups a month (optional)"
              type="number"
              inputMode="numeric"
              min={1}
              max={SUBMISSIONS_MAX}
              description="Raises how many the agency sees."
              serverError={server('limits.submissions')}
            />
          )}
        </form.AppField>
      </div>
      <form.AppField name="note">
        {(f) => (
          <f.TextareaField
            label="Note"
            rows={2}
            placeholder="Design partner through the beta."
            description="Why: a comp, a custom deal, a longer trial. Other staff see it."
            serverError={server('note')}
          />
        )}
      </form.AppField>
      <form.AppField name="ends_on">
        {(f) => (
          <f.TextField
            label="Ends on (optional)"
            type="date"
            description="It stops at the end of that day. Leave empty to keep it until revoked."
            serverError={server('ends_at')}
          />
        )}
      </form.AppField>
      <div className="flex justify-end">
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Granting…">
            Grant
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  )
}
