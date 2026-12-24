import type { EmbedPopup, EmbedRules } from './contract'

/**
 * Whether a published pop-up may show to this visitor on this page now: pure functions of the
 * rules and what the embed script reads from the page, so they are tested here and the script
 * (src/embed/loader.ts) only wires them to the DOM.
 */

/** Phones: the width at or below which `devices: mobile` applies. */
export const MOBILE_MAX_WIDTH = 767

/** `/shop/*` style patterns: `*` is any run of characters; a trailing slash never matters. */
export function pathMatches(pattern: string, path: string): boolean {
  const trim = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p)
  const re = new RegExp(`^${trim(pattern).split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`)
  return re.test(trim(path || '/'))
}

export function onPage(rules: Pick<EmbedRules, 'pages' | 'paths'>, path: string): boolean {
  if (rules.pages === 'all') return true
  const hit = (rules.paths ?? []).some((p) => pathMatches(p, path))
  return rules.pages === 'include' ? hit : !hit
}

export function onDevice(rules: Pick<EmbedRules, 'devices'>, viewportWidth: number): boolean {
  if (rules.devices === 'all') return true
  const mobile = viewportWidth <= MOBILE_MAX_WIDTH
  return rules.devices === 'mobile' ? mobile : !mobile
}

export function inWindow(rules: Pick<EmbedRules, 'starts_at' | 'ends_at'>, now: number): boolean {
  const start = rules.starts_at ? Date.parse(rules.starts_at) : NaN
  const end = rules.ends_at ? Date.parse(rules.ends_at) : NaN
  return !(now < start) && !(now >= end)
}

const DAY = 86_400_000

/** `lastShown`: when this visitor last saw it (ms), from their browser's storage; null if never. */
export function dueByFrequency(rules: Pick<EmbedRules, 'frequency' | 'frequency_days'>, lastShown: number | null, now: number): boolean {
  if (lastShown === null || rules.frequency === 'always') return true
  if (rules.frequency === 'once') return false
  return now - lastShown >= Math.max(1, rules.frequency_days ?? 1) * DAY
}

export interface VisitContext {
  path: string
  viewportWidth: number
  now: number
  lastShown: number | null
  /** This visitor signed up through its form (their browser keeps that): it never asks again. */
  signedUp?: boolean
}

export const eligible = (p: Pick<EmbedPopup, 'rules'>, v: VisitContext): boolean =>
  !v.signedUp && onPage(p.rules, v.path) && onDevice(p.rules, v.viewportWidth) && inWindow(p.rules, v.now) && dueByFrequency(p.rules, v.lastShown, v.now)

/** Where a pop-up sits: at most one box (modal, slide-in, full screen) and one bar per edge at a time. */
export const slotOf = (kind: EmbedPopup['kind']): 'box' | 'top' | 'bottom' => (kind === 'bar_top' ? 'top' : kind === 'bar_bottom' ? 'bottom' : 'box')
