import { Link } from '@tanstack/react-router'
import { CircleAlert, Clock, Lock } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { BillingSummary } from '@/lib/api-client/types'
import { daysLeft, inDays } from '@/lib/billing'
import { TRIAL_WARNING_DAYS } from '@/lib/constants'
import { cn } from '@/lib/utils'

export interface BillingBannerProps {
  /** The agency's billing summary (`agency.billing`). */
  billing: BillingSummary
  agencySlug: string
  /** Owners get a link to Billing; everyone else is told to ask one. */
  isOwner: boolean
  /** For stories and tests; defaults to the clock. */
  now?: Date
  className?: string
}

interface Message {
  icon: React.ComponentType<{ className?: string }>
  title: string
  /** For owners: `link` goes to Billing, `rest` finishes the sentence. */
  owner: { link: string; rest: string }
  other: string
}

function messageFor(billing: BillingSummary, now: Date): Message | null {
  switch (billing.status) {
    case 'trial': {
      const days = daysLeft(billing.ends_at, now)
      if (days === null || days > TRIAL_WARNING_DAYS) return null
      return {
        icon: Clock,
        title: `The trial ends ${inDays(days)}.`,
        owner: { link: 'Choose a plan', rest: ' to keep editing after that.' },
        other: 'Ask an owner to choose a plan.',
      }
    }
    case 'past_due':
      return {
        icon: CircleAlert,
        title: 'A payment failed. Stripe is retrying.',
        owner: { link: 'Update the card', rest: ' to keep the plan.' },
        other: 'Ask an owner to update the card.',
      }
    case 'lapsed':
      return {
        icon: Lock,
        title: 'This agency has no active plan, so it is read-only. You can still open, export and delete.',
        owner: { link: 'Choose a plan', rest: ' to edit again.' },
        other: 'Ask an owner to choose a plan.',
      }
    default:
      return null
  }
}

/**
 * The agency-wide notice under the agency's tabs, for every member: the trial's last days, a failed
 * payment, or a read-only agency. Nothing while the plan is active, comped or the trial is young.
 */
export function BillingBanner({ billing, agencySlug, isOwner, now = new Date(), className }: BillingBannerProps) {
  const message = messageFor(billing, now)
  if (!message) return null
  const Icon = message.icon
  return (
    <Alert role="status" data-billing-status={billing.status} className={cn('border-foreground', className)}>
      <Icon aria-hidden />
      <AlertTitle className="line-clamp-none">{message.title}</AlertTitle>
      <AlertDescription>
        {isOwner ? (
          <p>
            <Link
              to="/a/$agency/billing"
              params={{ agency: agencySlug }}
              className="font-medium text-foreground underline underline-offset-4 hover:no-underline"
            >
              {message.owner.link}
            </Link>
            {message.owner.rest}
          </p>
        ) : (
          <p>{message.other}</p>
        )}
      </AlertDescription>
    </Alert>
  )
}
