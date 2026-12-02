import { CheckCircle2 } from 'lucide-react'
import { z } from 'zod'
import { CopyButton } from '@/components/copy-button'
import { ErrorAlert } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { isApiError } from '@/lib/api'
import type { Invite, StoreAgencyInviteBody, StoreInviteBody } from '@/lib/api-client/types'
import { AGENCY_ROLE_LABELS, INVITE_ROLES, toOptions } from '@/lib/constants'
import { revalidateLogic, useAppForm } from '@/lib/form'

type InviteRole = StoreAgencyInviteBody['role']

interface Values {
  email: string
  role: InviteRole
  max_uses: string
  expires_in_days: string
}

const intIn = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `Enter a whole number.`)
    .refine((v) => Number(v) >= min && Number(v) <= max, `${label} must be between ${min} and ${max}.`)

const schema = z.object({
  email: z.union([z.literal(''), z.string().trim().email('Enter an email address, or leave it empty.')]),
  role: z.enum(INVITE_ROLES),
  max_uses: intIn(1, 1000, 'Uses'),
  expires_in_days: intIn(1, 90, 'Days'),
})

const FIELDS = ['email', 'role', 'max_uses', 'expires_in_days'] as const

/** What the form submits: a staff invite body, plus `role` when the dialog asks for one. */
export type InviteFormBody = StoreInviteBody & { role?: InviteRole }

export interface CreateInviteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (body: InviteFormBody) => void
  /**
   * Ask for the role the invite grants (an agency's invites: admin or member). Off for staff
   * invites, whose user founds a new agency and owns it.
   */
  withRole?: boolean
  /** Under the title: what using the invite does. */
  description?: React.ReactNode
  error?: unknown
  isPending?: boolean
  /** The invite just created: the dialog switches to showing its link to copy. */
  created?: Invite | null
}

/**
 * New invite (staff portal or an agency's invites page): optional email (only that address can
 * use it), the role when `withRole`, max uses (1), days until it expires (14). The app sends no
 * email, so on success it shows the link to copy.
 */
export function CreateInviteDialog({
  open,
  onOpenChange,
  onSubmit,
  withRole,
  description = 'Create a link and send it yourself.',
  error,
  isPending,
  created,
}: CreateInviteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-muted-foreground" aria-hidden />
                Invite created
              </DialogTitle>
              <DialogDescription>
                Send this link to {created.email ?? 'the person you are inviting'}. No email goes out from the app.
              </DialogDescription>
            </DialogHeader>
            <div className="flex gap-2">
              <Input readOnly value={created.url} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
              <CopyButton value={created.url} label="Copy" />
            </div>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>New invite</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {/* Mounted only while open, so it starts empty every time. */}
            {open && (
              <InviteForm withRole={withRole} onSubmit={onSubmit} error={error} isPending={isPending} onCancel={() => onOpenChange(false)} />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function InviteForm({
  onSubmit,
  onCancel,
  withRole,
  error,
  isPending,
}: Pick<CreateInviteDialogProps, 'onSubmit' | 'withRole' | 'error' | 'isPending'> & { onCancel: () => void }) {
  const form = useAppForm({
    defaultValues: { email: '', role: 'member', max_uses: '1', expires_in_days: '14' } as Values,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) =>
      onSubmit({
        email: value.email.trim() || null,
        ...(withRole ? { role: value.role } : {}),
        max_uses: Number(value.max_uses),
        expires_in_days: Number(value.expires_in_days),
      }),
  })
  const server = (field: string) => (isApiError(error) ? error.fieldError(field) : undefined)
  const otherError = !!error && !FIELDS.some((f) => server(f))

  return (
    <form
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {otherError && <ErrorAlert compact error={error} />}
      <form.AppField name="email">
        {(f) => (
          <f.TextField
            label="Email (optional)"
            type="email"
            autoComplete="off"
            placeholder="new.person@example.com"
            description="Only this address can use it. Leave empty for anyone with the link."
            serverError={server('email')}
          />
        )}
      </form.AppField>
      {withRole && (
        <form.AppField name="role">
          {(f) => (
            <f.SelectField
              label="Role"
              options={toOptions(INVITE_ROLES, AGENCY_ROLE_LABELS)}
              description="Admins manage members, invites and workspaces. Members see the workspaces they are assigned to."
              serverError={server('role')}
            />
          )}
        </form.AppField>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <form.AppField name="max_uses">
          {(f) => <f.TextField label="Max uses" type="number" inputMode="numeric" min={1} max={1000} serverError={server('max_uses')} />}
        </form.AppField>
        <form.AppField name="expires_in_days">
          {(f) => (
            <f.TextField label="Expires in (days)" type="number" inputMode="numeric" min={1} max={90} serverError={server('expires_in_days')} />
          )}
        </form.AppField>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton isPending={isPending} pendingLabel="Creating…">
            Create invite
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
