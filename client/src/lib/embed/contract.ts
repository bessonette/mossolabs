import type { Popup, PopupKind } from '@/lib/api-client/types'

/**
 * What `GET /e/{key}/config` answers (server/app/Http/Controllers/EmbedController.php, which a
 * PHP test holds to these keys). It is outside /api, so it is not in api.json: this file is its
 * contract. Only live pop-ups, as last published.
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
}

export interface EmbedConfig {
  popups: EmbedPopup[]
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
