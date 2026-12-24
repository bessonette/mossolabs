import type { Font } from '@/lib/api-client/types'
import { plural } from '@/lib/format'

/** Where a client's font is used (FontResource `used_by`), in a few words: "2 pop-ups (1 live), 1 countdown image". */
export function fontUseText(used: Font['used_by']): string {
  const parts: string[] = []
  const live = used.popups.filter((p) => p.live).length
  if (used.popups.length) parts.push(`${plural(used.popups.length, 'pop-up')}${live ? ` (${live} live)` : ''}`)
  if (used.countdowns.length) parts.push(plural(used.countdowns.length, 'countdown image'))
  if (used.goals.length) parts.push(plural(used.goals.length, 'goal image'))
  return parts.length ? parts.join(', ') : 'Not used'
}

/** What deleting it changes, for the confirmation: by name, live pop-ups first. */
export function fontDeleteText(font: Pick<Font, 'name' | 'used_by'>): string {
  const { popups, countdowns, goals } = font.used_by
  if (!popups.length && !countdowns.length && !goals.length) return `Nothing uses “${font.name}”. This can't be undone.`
  const names = (list: readonly { name: string }[]) => list.map((x) => `“${x.name}”`).join(', ')
  const live = popups.filter((p) => p.live)
  const drafts = popups.filter((p) => !p.live)
  const lines = [
    live.length && `Live on the client’s site in ${names(live)}: visitors will see the next font in its list straight away.`,
    drafts.length && `In the draft of ${names(drafts)}.`,
    countdowns.length && `In the email image of ${names(countdowns)}, including emails already sent: drawn in sans serif from the next open.`,
    goals.length && `In the email image of ${names(goals)}, including emails already sent: drawn in sans serif from the next open.`,
  ].filter(Boolean)
  return `“${font.name}” is in use. ${lines.join(' ')} This can't be undone.`
}
