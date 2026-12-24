import type { CountdownAfter, CountdownMode, GoalFormat, Popup, PopupKind } from '@/lib/api-client/types'

/**
 * What `GET /e/{key}/config` answers (server/app/Http/Controllers/EmbedController.php, which a
 * PHP test holds to these keys). It is outside /api, so it is not in api.json: this file is its
 * contract. Only live pop-ups, as last published, and the countdowns and goals they show as
 * they are now (a published pop-up holds only their place: `data-mp-countdown`, `data-mp-goal`).
 */
export type EmbedRules = Popup['rules']

export interface EmbedPopup {
  id: number
  /** Counts publishes: a visitor's "seen" record is per pop-up, not per version. */
  version: number
  kind: PopupKind
  /** Our server render (lib/popups/render.tsx): classes only, text escaped. */
  html: string
  css: string
  rules: EmbedRules
  /** The live elements it shows, by id (in `countdowns` and `goals` below, unless deleted). */
  refs: { countdowns: number[]; goals: number[] }
  /** The fonts of ours it uses (lib/popups/fonts.ts): the script loads them into the page. Absent from configs cached before fonts. */
  fonts?: EmbedFont[]
}

/** A font file a pop-up uses, as the script loads it: its family in the pop-up's CSS, its address and weight. */
export interface EmbedFont {
  family: string
  url: string
  weight: number
}

export interface EmbedCountdown {
  id: number
  mode: CountdownMode
  /** `deadline`: when it ends, ISO 8601 (UTC). */
  ends_at: string | null
  /** `evergreen`: seconds from this visitor's first view. */
  duration: number | null
  after: CountdownAfter
  /** For `after: text`. */
  ended_text: string | null
}

export interface EmbedGoal {
  id: number
  current: number
  target: number
  format: GoalFormat
  /** ISO 4217, for `format: currency`. */
  currency: string | null
  /** Where the bar starts (0 unless the appeal began part way). */
  start: number
  /** How many have given; null when not counted. */
  supporters: number | null
  /** Marks along the bar, by amount. */
  milestones: { amount: number; label: string }[]
  /** Targets after `target`, ascending: once one is passed the bar runs to the next. */
  stretch: number[]
}

export interface EmbedConfig {
  popups: EmbedPopup[]
  countdowns: EmbedCountdown[]
  goals: EmbedGoal[]
}

/**
 * What the script reports: `POST /e/{key}/events` with `{events: EmbedEvent[]}` as text/plain
 * (a simple request, no preflight). The server adds them to a daily count (PopupStats).
 */
export interface EmbedEvent {
  /** The pop-up's id. */
  p: number
  /** The version shown. */
  v: number
  t: 'view' | 'click' | 'close'
}

/**
 * Sign-up forms (server/app/Http/Controllers/EmbedFormController.php). The script fetches a token
 * when a pop-up with a form shows (`GET /e/{key}/forms/{popup}/token`) and sends it with the
 * sign-up, as text/plain JSON (a simple request): `POST /e/{key}/forms/{popup}`.
 */
export interface EmbedFormToken {
  token: string
  /** The client's Cloudflare Turnstile site key when it turned the check on: the form shows the widget. */
  turnstile: string | null
}

export interface EmbedSignUp {
  token: string
  /** By input name (the field element's id): text, a dropdown's option, or a checkbox's state. */
  fields: Record<string, string | boolean>
  /** The honeypot: always empty from a person. */
  hp: string
  /** The page's path (no query string). */
  page: string
  /** The Turnstile widget's token, when the client turned the check on. */
  turnstile?: string
}

/**
 * 200 `{ok: true}`; otherwise a message for the visitor and, for a 422 about the answers, one per
 * field id (a 422 with no `errors` is a failed Turnstile check: the form token is still good). 409: already sent.
 */
export interface EmbedSignUpAnswer {
  ok?: true
  message?: string
  errors?: Record<string, string>
}
