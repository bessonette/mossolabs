/**
 * The embed script a client puts on their website:
 *
 *   <script src="https://API_HOST/e/loader.js" data-site="EMBED_KEY" async></script>
 *
 * It fetches the client's live pop-ups (GET /e/{key}/config, which answers only pages on the
 * client's listed domains), decides which may show (lib/embed/rules.ts), waits for each one's
 * trigger and draws it in a Shadow root, styled by a constructed stylesheet (a page's CSP may
 * forbid inline styles; it cannot stop these), so the page's CSS and ours never meet.
 *
 * It reports each showing, click and close (POST /e/{key}/events): the pop-up's id, version and
 * what happened, nothing about the visitor or the page.
 *
 * A pop-up with a sign-up form (`data-mp-form`) fetches a form token as it shows and sends the
 * answers with it (POST /e/{key}/forms/{id}). Then the form gives way to its thank-you, and
 * `mosso:s{id}` keeps that visitor from being asked again. What the visitor typed goes only to
 * our server, and the server's messages are shown as text.
 *
 * Countdowns and goals are filled in from the config (their values as they are now) before a
 * pop-up shows; a countdown ticks every second and, at zero, does what its `after` says. An
 * evergreen countdown starts on this visitor's first view of it (`mosso:c{id}` in localStorage).
 *
 * Rules for this file: it runs on pages we do not control. Never throw into the page, never
 * leave a global but the one guard, never read or write cookies. The HTML it inserts is our
 * own server render (text escaped, links checked), never anything from the page or a visitor.
 * Bundled by `npm run build:render` into server/resources/embed/loader.js.
 */
import type { EmbedConfig, EmbedCountdown, EmbedEvent, EmbedFormToken, EmbedGoal, EmbedPopup, EmbedSignUp, EmbedSignUpAnswer } from '@/lib/embed/contract'
import { COUNTDOWN_UNITS, countdownEnd, countdownParts, goalFillCss, goalShare, goalText, pad, type CountdownUnit } from '@/lib/embed/live'
import { eligible, slotOf } from '@/lib/embed/rules'

const STORE = 'mosso:'
/** On touch screens there is no pointer to leave the window: an exit pop-up waits this long instead. */
const EXIT_FALLBACK_MS = 20_000
/**
 * Our host element takes no part in the page's layout and inherits nothing but the page's font
 * (an empty "Font" in the editor means "the site's own"). Everything else is set by the pop-up's
 * stylesheet. `!important` inside the shadow tree wins over the page's own `!important`.
 */
const HOST_CSS = ':host{all:initial!important;display:contents!important;font-family:inherit!important}'
/** Above the page's own fixed headers and banners. After the pop-up's CSS, whose base rule sets z-index 1. */
const TOP_CSS = '.mp-popup{z-index:2147483646!important}'

type Slot = ReturnType<typeof slotOf>

/** What localStorage would hold, for this page view, when it is blocked or full. */
const memory = new Map<string, string>()

const storage = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(STORE + key) ?? memory.get(key) ?? null
    } catch {
      return memory.get(key) ?? null // storage blocked: every rule still works, for this page view
    }
  },
  set(key: string, value: string) {
    memory.set(key, value)
    try {
      window.localStorage.setItem(STORE + key, value)
    } catch {
      /* see get() */
    }
  },
}

function currentScript(): HTMLScriptElement | null {
  const s = document.currentScript
  if (s instanceof HTMLScriptElement) return s
  return document.querySelector<HTMLScriptElement>('script[data-site][src*="/e/loader.js"]')
}

/** Showing now, by place on the page: a second box waits for the first to close. */
const showing = new Map<Slot, () => void>()
const waiting = new Map<Slot, EmbedPopup[]>()

/** The config's countdowns and goals, by id. */
const countdowns = new Map<number, EmbedCountdown>()
const goals = new Map<number, EmbedGoal>()

/** When this visitor first saw an evergreen countdown (ms), or null. */
const firstSeen = (id: number): number | null => Number(storage.get(`c${id}`)) || null

/** When a countdown ends for this visitor; `start` an evergreen one now if it has not begun. */
function endOf(c: EmbedCountdown, start: boolean): number | null {
  if (start && c.mode === 'evergreen' && firstSeen(c.id) === null) storage.set(`c${c.id}`, String(Date.now()))
  return countdownEnd(c, firstSeen(c.id))
}

/** A countdown in it has ended and says the whole pop-up goes. */
function endedOut(p: EmbedPopup): boolean {
  return (p.refs?.countdowns ?? []).some((id) => {
    const c = countdowns.get(id)
    const end = c && c.after === 'hide_popup' ? endOf(c, false) : null
    return end !== null && end <= Date.now()
  })
}

/**
 * Fills in the pop-up's countdowns and goals (text only, and stylesheet rules for the bars) and
 * keeps the countdowns ticking. `onEnded` takes the pop-up away. Returns a stop function.
 */
function fillLive(root: ShadowRoot, sheet: CSSStyleSheet, onEnded: () => void): () => void {
  const ticks: (() => boolean)[] = []

  root.querySelectorAll<HTMLElement>('[data-mp-countdown]').forEach((el) => {
    const c = countdowns.get(Number(el.dataset.mpCountdown))
    if (!c) {
      el.hidden = true // not chosen, or deleted since it was published
      return
    }
    const units = (COUNTDOWN_UNITS as readonly string[]).includes(el.dataset.mpUnits ?? '') ? (el.dataset.mpUnits as (typeof COUNTDOWN_UNITS)[number]) : 'dhms'
    const end = endOf(c, true)
    const nums = el.querySelectorAll<HTMLElement>('[data-mp-unit]')
    /** Draws the countdown now; false once it has ended and need not tick again. */
    const tick = () => {
      const left = end === null ? 0 : end - Date.now()
      const parts = countdownParts(left, units)
      nums.forEach((n) => {
        n.textContent = pad(parts[n.dataset.mpUnit as CountdownUnit] ?? 0)
      })
      // Nothing to count to: zeros, and none of what `after` does at a real end.
      if (end === null) return false
      if (left > 0) return true
      if (c.after === 'hide_popup') onEnded()
      else if (c.after === 'hide') el.hidden = true
      else if (c.after === 'text') {
        el.querySelectorAll<HTMLElement>('.mp-cd-unit').forEach((u) => (u.hidden = true))
        const ended = el.querySelector<HTMLElement>('.mp-cd-ended')
        if (ended) {
          ended.textContent = c.ended_text ?? ''
          ended.hidden = false
        }
      }
      return false
    }
    if (tick()) ticks.push(tick)
  })

  root.querySelectorAll<HTMLElement>('[data-mp-goal]').forEach((el) => {
    const g = goals.get(Number(el.dataset.mpGoal))
    const cls = Array.from(el.classList).find((k) => k.startsWith('mp-n-'))
    if (!g || !cls) {
      el.hidden = true
      return
    }
    try {
      sheet.insertRule(goalFillCss(cls, goalShare(g)), sheet.cssRules.length)
    } catch {
      // a rule the browser refuses: the bar stays empty, the text still shows
    }
    el.querySelectorAll<HTMLElement>('[data-mp-goal-text]').forEach((t) => {
      t.textContent = goalText(t.dataset.mpGoalText ?? '', g, navigator.language)
    })
  })

  if (ticks.length === 0) return () => undefined
  const timer = window.setInterval(() => {
    for (let i = ticks.length - 1; i >= 0; i--) if (!ticks[i]()) ticks.splice(i, 1)
    if (ticks.length === 0) window.clearInterval(timer)
  }, 1000)
  return () => window.clearInterval(timer)
}

/** Set by start(): where to report events. Fire and forget; `keepalive` lets a click's report outlive the page. */
let report: (p: EmbedPopup, t: EmbedEvent['t']) => void = () => undefined
/** Set by start(): `{base}/e/{key}`, where the forms send. */
let site = ''

const NOT_SENT = 'This form could not be sent. Try again in a moment.'

/** Wires the pop-up's sign-up form, if it has one: a token now, the answers on submit. */
function wireForm(root: ShadowRoot, p: EmbedPopup): void {
  const form = root.querySelector<HTMLFormElement>('form[data-mp-form]')
  if (!form || !site) return
  const done = root.querySelector<HTMLElement>('[data-mp-form-done]')
  const error = form.querySelector<HTMLElement>('[data-mp-form-error]')
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')

  const fetchToken = (): Promise<string | null> =>
    fetch(`${site}/forms/${p.id}/token`, { credentials: 'omit', mode: 'cors' })
      .then((r) => (r.ok ? (r.json() as Promise<EmbedFormToken>) : null))
      .then((d) => (d && typeof d.token === 'string' ? d.token : null))
      .catch(() => null)
  let token = fetchToken()
  const say = (message: string) => {
    if (!error) return
    error.textContent = message
    error.hidden = message === ''
  }

  let busy = false
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    if (busy) return
    busy = true
    if (button) button.disabled = true
    say('')
    form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'))

    const fields: EmbedSignUp['fields'] = {}
    let hp = ''
    for (const el of Array.from(form.elements)) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) || !el.name) continue
      if (el.name === 'mp_hp') hp = el.value
      else fields[el.name] = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value
    }

    const send = async () => {
      const t = await token
      if (!t) {
        token = fetchToken()
        return say(NOT_SENT)
      }
      const body: EmbedSignUp = { token: t, fields, hp, page: window.location.pathname }
      const res = await fetch(`${site}/forms/${p.id}`, { method: 'POST', body: JSON.stringify(body), credentials: 'omit', mode: 'cors', headers: { 'Content-Type': 'text/plain' } })
      const answer = (await res.json().catch(() => ({}))) as EmbedSignUpAnswer
      // 409: this token already signed someone up (a second click): that is a sign-up too.
      if (res.ok || res.status === 409) {
        form.hidden = true
        if (done) done.hidden = false
        storage.set(`s${p.id}`, String(Date.now()))
        return
      }
      if (res.status === 422 && answer.errors) {
        const ids = Object.keys(answer.errors)
        ids.forEach((id) => {
          const el = form.elements.namedItem(id)
          if (el instanceof HTMLElement) el.setAttribute('aria-invalid', 'true')
        })
        const first = form.elements.namedItem(ids[0] ?? '')
        if (first instanceof HTMLElement) first.focus()
        return say(typeof answer.errors[ids[0]] === 'string' ? answer.errors[ids[0]] : NOT_SENT)
      }
      // The token was refused (expired, not this pop-up's) or the form is gone: a new one for a retry.
      if (res.status === 403 || res.status === 404) token = fetchToken()
      say(typeof answer.message === 'string' ? answer.message : NOT_SENT)
    }
    send()
      .catch(() => say(NOT_SENT))
      .finally(() => {
        busy = false
        if (button) button.disabled = false
      })
  })
}

function mount(p: EmbedPopup): void {
  const slot = slotOf(p.kind)
  if (showing.has(slot)) {
    waiting.set(slot, [...(waiting.get(slot) ?? []), p])
    return
  }
  // Its countdown ran out while it waited for its trigger (or in line): the next one goes instead.
  if (endedOut(p)) return mountNext(slot)

  const host = document.createElement('mosso-embed')
  host.setAttribute('data-popup', String(p.id))
  const root = host.attachShadow({ mode: 'open' })
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`${HOST_CSS}\n${p.css}\n${TOP_CSS}`)
  root.adoptedStyleSheets = [sheet]
  const wrap = document.createElement('div')
  wrap.innerHTML = p.html // our own server render: see the header
  root.append(...Array.from(wrap.childNodes))

  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const blocking = p.kind === 'modal' || p.kind === 'fullscreen'

  // `reported`: the visitor closed it. A countdown that takes it away is not a close.
  const close = (reported = true) => {
    if (!host.isConnected) return
    if (reported) report(p, 'close')
    stopLive()
    document.removeEventListener('keydown', onKey, true)
    host.remove()
    showing.delete(slot)
    if (blocking) before?.focus?.()
    mountNext(slot)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && blocking) close()
  }

  // A countdown that is over as it is first drawn takes the pop-up away before it shows.
  let endedEarly = false
  const stopLive = fillLive(root, sheet, () => (host.isConnected ? close(false) : (endedEarly = true)))
  if (endedEarly) {
    stopLive()
    return mountNext(slot)
  }

  wireForm(root, p)

  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null
    if (!target) return
    if (target.closest('[data-mp-click]')) report(p, 'click')
    // The close button, or the dimmed page around a modal.
    if (target.closest('[data-mp-close]') || (blocking && target.classList.contains('mp-popup'))) close()
  })
  document.addEventListener('keydown', onKey, true)

  document.body.append(host)
  showing.set(slot, close)
  storage.set(`p${p.id}`, String(Date.now()))
  report(p, 'view')

  if (blocking) {
    const first = root.querySelector<HTMLElement>('input:not([tabindex="-1"]), select, a[href], button')
    first?.focus({ preventScroll: true })
  }
}

/** The next pop-up waiting for this place, if any. */
function mountNext(slot: Slot): void {
  const next = waiting.get(slot)?.shift()
  if (next) mount(next)
}

/** Calls `show` once, when the pop-up's trigger fires. */
function arm(p: EmbedPopup, show: () => void): void {
  let done = false
  const once = () => {
    if (done) return
    done = true
    cleanup()
    show()
  }
  const cleanups: (() => void)[] = []
  const cleanup = () => cleanups.forEach((f) => f())
  const after = (ms: number) => {
    const t = window.setTimeout(once, ms)
    cleanups.push(() => window.clearTimeout(t))
  }

  switch (p.rules.trigger) {
    case 'delay':
      after(Math.max(0, p.rules.delay) * 1000)
      break
    case 'scroll': {
      const onScroll = () => {
        const doc = document.documentElement
        const max = doc.scrollHeight - window.innerHeight
        if (max <= 0 || (window.scrollY / max) * 100 >= p.rules.scroll) once()
      }
      window.addEventListener('scroll', onScroll, { passive: true })
      cleanups.push(() => window.removeEventListener('scroll', onScroll))
      onScroll() // a page too short to scroll counts as read
      break
    }
    case 'exit': {
      if (window.matchMedia('(hover: none)').matches) {
        after(EXIT_FALLBACK_MS)
        break
      }
      const onOut = (e: MouseEvent) => {
        if (!e.relatedTarget && e.clientY <= 0) once()
      }
      document.addEventListener('mouseout', onOut)
      cleanups.push(() => document.removeEventListener('mouseout', onOut))
      break
    }
    default:
      once()
  }
}

async function start(script: HTMLScriptElement | null): Promise<void> {
  const key = script?.dataset.site
  if (!script || !key || !/^[a-z0-9]{8,32}$/.test(key)) return
  const base = new URL(script.src).origin
  site = `${base}/e/${key}`

  report = (p, t) => {
    const body = JSON.stringify({ events: [{ p: p.id, v: p.version, t } satisfies EmbedEvent] })
    try {
      fetch(`${base}/e/${key}/events`, { method: 'POST', body, keepalive: true, credentials: 'omit', mode: 'cors', headers: { 'Content-Type': 'text/plain' } }).catch(() => undefined)
    } catch {
      // never into the page
    }
  }

  const res = await fetch(`${base}/e/${key}/config`, { credentials: 'omit', mode: 'cors' })
  if (!res.ok) return
  const config = (await res.json()) as EmbedConfig
  const now = Date.now()
  for (const c of config.countdowns ?? []) countdowns.set(c.id, c)
  for (const g of config.goals ?? []) goals.set(g.id, g)

  for (const p of config.popups ?? []) {
    const last = Number(storage.get(`p${p.id}`)) || null
    const visit = { path: window.location.pathname, viewportWidth: window.innerWidth, now, lastShown: last, signedUp: storage.get(`s${p.id}`) !== null }
    if (eligible(p, visit) && !endedOut(p)) arm(p, () => mount(p))
  }
}

declare global {
  interface Window {
    __mossoEmbed?: boolean
  }
}

if (!window.__mossoEmbed && 'attachShadow' in Element.prototype && 'adoptedStyleSheets' in Document.prototype) {
  window.__mossoEmbed = true
  // Only while this file first runs does document.currentScript point at our tag.
  const script = currentScript()
  const run = () => start(script).catch(() => undefined)
  if (document.body) void run()
  else document.addEventListener('DOMContentLoaded', () => void run(), { once: true })
}
