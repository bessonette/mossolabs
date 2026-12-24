import type { FormSubmission, SubmissionField } from '@/lib/api-client/types'

/** Sign-ups from pop-up forms, as the app shows them. */

/** An answer as text: a ticked box is "Yes" (as in the CSV export). */
export const answerText = (f: Pick<SubmissionField, 'value'>): string => (typeof f.value === 'boolean' ? (f.value ? 'Yes' : 'No') : f.value)

/** The answers besides the email and the consent, which have their own columns. */
export const otherAnswers = (s: Pick<FormSubmission, 'fields'>): SubmissionField[] => s.fields.filter((f) => f.type !== 'email' && f.type !== 'consent' && answerText(f) !== '')

/** What the visitor said to the consent box: agreed, declined (it was there, left unticked), or not asked. */
export function consentOf(s: Pick<FormSubmission, 'fields' | 'consented_at'>): 'agreed' | 'declined' | 'not_asked' {
  if (s.consented_at) return 'agreed'
  return s.fields.some((f) => f.type === 'consent') ? 'declined' : 'not_asked'
}
