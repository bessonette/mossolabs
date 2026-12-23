import type { DeliverableKind } from '@/lib/constants'

// Quick entry for a project's deliverables: one per line, as people write them in a brief.
//
//   Welcome email          → Welcome email (email)
//   3x email / 3 emails    → Email 1, Email 2, Email 3 (email)
//   2 x landing pages      → Landing page 1, Landing page 2 (landing page)
//   Donation form          → Donation form (form)
//   Survey                 → Survey (form)
//   Social banner          → Social banner (graphic)
//   Press kit              → Press kit (other)
//
// Pure: no React, no API. The new-project page turns the result into editable rows.

export interface QuickDeliverable {
  name: string
  kind: DeliverableKind
}

/** The API's caps (ProjectRules): 50 deliverables a project, 160 characters a name. */
export const MAX_DELIVERABLES = 50
export const DELIVERABLE_NAME_MAX = 160

/** First match wins, in this order. Plurals included, so "3 emails" is an email. */
const KINDS: readonly [DeliverableKind, RegExp][] = [
  ['email', /\b(e-?mails?|newsletters?)\b/i],
  ['landing_page', /\b(landing\s+pages?|landing|pages?|microsites?)\b/i],
  ['form', /\b(forms?|surveys?|questionnaires?)\b/i],
  ['graphic', /\b(graphics?|banners?|images?|illustrations?)\b/i],
]

/** The kind a recognisable word in the name sets; `other` when there is none. */
export function detectKind(text: string): DeliverableKind {
  return KINDS.find(([, re]) => re.test(text))?.[0] ?? 'other'
}

/** "emails" → "email", "surveys" → "survey", "batteries" → "battery"; the last word only. */
export function singular(text: string): string {
  return text.replace(/(\w+)$/, (word) => {
    if (/[^aeiou]ies$/i.test(word)) return `${word.slice(0, -3)}y`
    if (/(ss|us|is)$/i.test(word)) return word
    if (/s$/i.test(word) && word.length > 3) return word.slice(0, -1)
    return word
  })
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** A leading list marker: "- ", "* ", "• ", "1. ", "2) ". */
const BULLET = /^\s*(?:[-*•·]|\d+[.)])\s+/
/** "3x email", "3 x email", "3 × email", "3 emails". */
const COUNT_FIRST = /^(\d{1,3})\s*(?:[x×]\s*)?\s+(.+)$|^(\d{1,3})[x×](.+)$/i
/** "email x3", "Email × 3". */
const COUNT_LAST = /^(.+?)\s+[x×]\s*(\d{1,3})$/i

function expandLine(line: string): QuickDeliverable[] {
  const text = line.replace(BULLET, '').replace(/\s+/g, ' ').trim()
  if (!text) return []

  let count = 1
  let base = text
  const first = COUNT_FIRST.exec(text)
  const last = first ? null : COUNT_LAST.exec(text)
  if (first) {
    count = Number(first[1] ?? first[3])
    base = (first[2] ?? first[4]).trim()
  } else if (last) {
    base = last[1].trim()
    count = Number(last[2])
  }
  if (count < 1) return []

  const kind = detectKind(base)
  if (count === 1) return [{ name: capitalise(base).slice(0, DELIVERABLE_NAME_MAX), kind }]

  const name = capitalise(singular(base))
  return Array.from({ length: count }, (_, i) => {
    const suffix = ` ${i + 1}`
    return { name: name.slice(0, DELIVERABLE_NAME_MAX - suffix.length) + suffix, kind }
  })
}

/**
 * Every line of `text` as deliverables, in order, at most MAX_DELIVERABLES. Blank lines and list
 * markers are dropped; a count ("3x", "3 emails") expands to numbered copies.
 */
export function parseDeliverables(text: string): QuickDeliverable[] {
  return text.split(/\r?\n/).flatMap(expandLine).slice(0, MAX_DELIVERABLES)
}

/** A row of the new-project form's deliverables list, before it is saved. */
export interface DeliverableDraft extends QuickDeliverable {
  /** A React key: rows have no id until they are saved. */
  key: string
  /** "YYYY-MM-DD" or "" for none. */
  due_on: string
}

let draftSeq = 0
/** Parsed deliverables as editable rows. */
export const toDrafts = (items: readonly QuickDeliverable[]): DeliverableDraft[] =>
  items.map((item) => ({ ...item, key: `draft-${++draftSeq}`, due_on: '' }))
