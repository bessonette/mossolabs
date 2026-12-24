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
 * When the client turned on Cloudflare Turnstile (the token's answer names its site key), the
 * form also gets Cloudflare's widget: its script is loaded from challenges.cloudflare.com once
 * per page, the widget drawn in our shadow root (seen only when Cloudflare wants the visitor to
 * tick it), and its token sent with the answers. Nothing loads from Cloudflare otherwise.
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
import type { EmbedConfig, EmbedCountdown, EmbedEvent, EmbedFont, EmbedFormToken, EmbedGoal, EmbedPopup, EmbedSignUp, EmbedSignUpAnswer } from '@/lib/embed/contract'
import { COUNTDOWN_UNITS, countdownEnd, countdownParts, FLIP_LAYERS, FLIP_MS, goalFillCss, goalMarks, goalMarksCss, goalText, pad, type CountdownUnit } from '@/lib/embed/live'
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
/**
 * The Turnstile widget's place, after the form's button. Hidden, it has no height: its negative
 * margin takes back the form's 10px gap. Shown (Cloudflare wants a tick), it gets the gap back.
 * Here, not in the pop-up's CSS, because it is the client's setting, not part of the snapshot.
 */
const TURNSTILE_CSS = '.mp-turnstile{margin-top:-10px;max-width:100%}.mp-turnstile-shown{margin-top:0}.mp-form-inline .mp-turnstile{flex:1 0 100%}'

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

/** What each number or digit shows (its text also holds a flip's layers while it turns). */
const shownValue = new WeakMap<HTMLElement, string>()
const flipTimers = new WeakMap<HTMLElement, number>()

/**
 * A number or digit changed under a look that turns it (pop-ups published since the flip clock:
 * `data-mp-anim`). Slide swaps mp-tick-a / mp-tick-b so the animation starts again; flip lays the
 * four halves over it for FLIP_MS (lib/embed/live.ts; the editor's `Turning` makes the same).
 */
function turn(el: HTMLElement, from: string, to: string, anim: string): void {
  if (anim === 'slide') {
    const was = el.classList.contains('mp-tick-a')
    el.classList.remove('mp-tick-a', 'mp-tick-b')
    el.classList.add(was ? 'mp-tick-b' : 'mp-tick-a')
    return
  }
  if (anim !== 'flip') return
  for (const [cls, which] of FLIP_LAYERS) {
    const layer = document.createElement('span')
    layer.className = `mp-fl ${cls}`
    layer.setAttribute('aria-hidden', 'true')
    layer.textContent = which === 'new' ? to : from
    el.append(layer)
  }
  el.classList.add('mp-flipping')
  window.clearTimeout(flipTimers.get(el))
  flipTimers.set(
    el,
    window.setTimeout(() => {
      el.textContent = shownValue.get(el) ?? to
      el.classList.remove('mp-flipping')
    }, FLIP_MS + 50),
  )
}

/** Shows `value` in a number or digit, turning it if it changed (`anim`) and this is not the first fill. */
function setValue(el: HTMLElement, value: string, anim: string | undefined, tick: boolean): void {
  const was = shownValue.get(el) ?? el.textContent ?? ''
  if (was === value && shownValue.has(el)) return
  shownValue.set(el, value)
  el.textContent = value // also clears a turn still on it
  el.classList.remove('mp-flipping')
  if (tick && anim && was !== value) turn(el, was, value, anim)
}

/**
 * One unit's digits, a tile each (`.mp-cd-d`): as many tiles as the value has digits (days can
 * run to three or more). Not on the first fill: nothing turns as it shows. Snapshots before the
 * flip clock (no `anim`) get the tick classes their stylesheet animates.
 */
function setDigits(num: HTMLElement, value: string, tick: boolean, anim: string | undefined): void {
  const tiles = num.getElementsByClassName('mp-cd-d')
  while (tiles.length < value.length) {
    const t = document.createElement('span')
    t.className = 'mp-cd-d'
    num.insertBefore(t, num.firstChild)
  }
  while (tiles.length > value.length) tiles[0].remove()
  for (let i = 0; i < value.length; i++) {
    const t = tiles[i] as HTMLElement
    if (anim) {
      setValue(t, value[i], anim, tick)
      continue
    }
    if (t.textContent === value[i]) continue
    t.textContent = value[i]
    if (!tick) continue
    const was = t.classList.contains('mp-tick-a')
    t.classList.remove('mp-tick-a', 'mp-tick-b')
    t.classList.add(was ? 'mp-tick-b' : 'mp-tick-a')
  }
}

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
    // Turns its numbers in any layout (published since the flip clock); else digits tick as before.
    const anim = el.dataset.mpAnim === 'flip' || el.dataset.mpAnim === 'slide' ? el.dataset.mpAnim : undefined
    let first = true
    /** Draws the countdown now; false once it has ended and need not tick again. */
    const tick = () => {
      const left = end === null ? 0 : end - Date.now()
      const parts = countdownParts(left, units)
      nums.forEach((n) => {
        const value = pad(parts[n.dataset.mpUnit as CountdownUnit] ?? 0)
        // A tile per digit (pop-ups published since looks); earlier snapshots hold the number as text.
        if (n.hasAttribute('data-mp-digits')) setDigits(n, value, !first, anim)
        else if (anim) setValue(n, value, anim, !first)
        else n.textContent = value
      })
      first = false
      // Nothing to count to: zeros, and none of what `after` does at a real end.
      if (end === null) return false
      if (left > 0) return true
      if (c.after === 'hide_popup') onEnded()
      else if (c.after === 'hide') el.hidden = true
      else if (c.after === 'text') {
        el.querySelectorAll<HTMLElement>('.mp-cd-unit,.mp-cd-sep').forEach((u) => (u.hidden = true))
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
    // Milestones: a mark on the bar and a label under it (beside a thermometer) for each, placed by rules.
    const box = el.querySelector<HTMLElement>('[data-mp-marks]')
    const marks = box ? goalMarks(g) : []
    const labels = el.querySelector<HTMLElement>('[data-mp-mark-labels]')
    marks.forEach((m, i) => {
      const reached = m.reached ? ' mp-reached' : ''
      const mark = document.createElement('span')
      mark.className = `mp-goal-mark mp-goal-mark-${i}${reached}`
      box?.append(mark)
      if (m.label && labels) {
        const label = document.createElement('span')
        label.className = `mp-goal-mlabel mp-goal-mark-${i}${reached}`
        label.textContent = m.label
        labels.append(label)
      }
    })
    for (const rule of [...goalFillCss(cls, g), ...goalMarksCss(cls, marks, el.classList.contains('mp-goal-thermo'))]) {
      try {
        sheet.insertRule(rule, sheet.cssRules.length)
      } catch {
        // a rule the browser refuses: the bar stays empty, the text still shows
      }
    }
    el.querySelectorAll<HTMLElement>('[data-mp-goal-text]').forEach((t) => {
      t.textContent = goalText(t.dataset.mpGoalText ?? '', g, navigator.language)
      // A supporters line for a goal that does not count them.
      if (t.textContent === '') t.hidden = true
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
const CHECK = 'Complete the security check, then send it again.'
const CHECK_PROMPT = 'Complete the security check to send the form.'
const CHECK_BLOCKED = 'The security check could not load. Turn off any blocker for this site, or try another browser.'

const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
/** How long a sign-up waits for the check's answer: the visitor may have to tick it first. */
const CHECK_WAIT_MS = 60_000

/** The part of Cloudflare's `window.turnstile` we use. */
interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string | null | undefined
  reset(widget: string): void
}

let turnstileApi: Promise<TurnstileApi | null> | undefined

/** Cloudflare's script, once per page (the page's own copy if it has one), or null when it cannot load. */
function loadTurnstile(): Promise<TurnstileApi | null> {
  const loaded = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile ?? null
  turnstileApi ??= loaded()
    ? Promise.resolve(loaded())
    : new Promise((resolve) => {
        const script = document.createElement('script')
        script.src = TURNSTILE_SRC
        script.async = true
        script.onload = () => resolve(loaded())
        script.onerror = () => resolve(null)
        document.head.append(script)
      })
  return turnstileApi
}

interface HumanCheck {
  /** A token for one sign-up, or null: the check could not load, or was not done in time. */
  answer(onPrompt: () => void): Promise<string | null>
  /** A fresh check, after a refusal: Cloudflare takes each token once. */
  reset(): void
  blocked(): boolean
}

/** Cloudflare Turnstile in the form, placed after `after` (its button). */
function humanCheck(form: HTMLFormElement, after: Element | null, siteKey: string): HumanCheck {
  const box = document.createElement('div')
  box.className = 'mp-turnstile'
  form.insertBefore(box, after ? after.nextSibling : null)

  let token: string | null = null
  let failed = false
  let widget: string | null | undefined
  let waiting: ((t: string | null) => void) | null = null
  let prompt: (() => void) | null = null
  const give = (t: string | null) => {
    token = t
    if (waiting && (t || failed)) waiting(t)
  }
  const api = loadTurnstile().then((ts) => {
    try {
      widget = ts?.render(box, {
        sitekey: siteKey,
        appearance: 'interaction-only',
        size: 'flexible',
        // No hidden input in the form: the token goes into the sign-up's body.
        'response-field': false,
        callback: (t: string) => {
          failed = false
          give(t)
        },
        'expired-callback': () => (token = null),
        'error-callback': () => {
          failed = true
          give(null)
        },
        'before-interactive-callback': () => {
          box.classList.add('mp-turnstile-shown')
          prompt?.()
        },
        'after-interactive-callback': () => box.classList.remove('mp-turnstile-shown'),
      })
    } catch {
      widget = undefined
    }
    if (widget == null) {
      failed = true
      give(null)
    }
    return ts
  })

  return {
    blocked: () => failed,
    answer(onPrompt) {
      const ready = token
      token = null
      if (ready) return Promise.resolve(ready)
      if (failed) return Promise.resolve(null)
      prompt = onPrompt
      if (box.classList.contains('mp-turnstile-shown')) onPrompt()
      return new Promise((resolve) => {
        const timer = window.setTimeout(() => finish(null), CHECK_WAIT_MS)
        const finish = (t: string | null) => {
          window.clearTimeout(timer)
          waiting = prompt = null
          token = null
          resolve(t)
        }
        waiting = finish
      })
    },
    reset() {
      token = null
      void api.then((ts) => {
        try {
          if (ts && widget) ts.reset(widget)
        } catch {
          // Cloudflare's widget is gone: the next send says so.
        }
      })
    },
  }
}

/** Wires the pop-up's sign-up form, if it has one: a token now, the answers on submit. */
function wireForm(root: ShadowRoot, p: EmbedPopup): void {
  const form = root.querySelector<HTMLFormElement>('form[data-mp-form]')
  if (!form || !site) return
  const done = root.querySelector<HTMLElement>('[data-mp-form-done]')
  const error = form.querySelector<HTMLElement>('[data-mp-form-error]')
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')

  let check: HumanCheck | null = null
  const fetchToken = (): Promise<string | null> =>
    fetch(`${site}/forms/${p.id}/token`, { credentials: 'omit', mode: 'cors' })
      .then((r) => (r.ok ? (r.json() as Promise<EmbedFormToken>) : null))
      .then((d) => {
        if (!d || typeof d.token !== 'string') return null
        if (typeof d.turnstile === 'string' && d.turnstile && !check && form.isConnected) check = humanCheck(form, button, d.turnstile)
        return d.token
      })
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
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) || !el.name || el.name.startsWith('cf-')) continue
      if (el.name === 'mp_hp') hp = el.value
      else fields[el.name] = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value
    }

    const send = async () => {
      const t = await token
      if (!t) {
        token = fetchToken()
        return say(NOT_SENT)
      }
      let human: string | undefined
      if (check) {
        const answer = await check.answer(() => say(CHECK_PROMPT))
        if (!answer) {
          check.reset()
          return say(check.blocked() ? CHECK_BLOCKED : CHECK)
        }
        human = answer
        say('')
      }
      const body: EmbedSignUp = { token: t, fields, hp, page: window.location.pathname, ...(human ? { turnstile: human } : {}) }
      const res = await fetch(`${site}/forms/${p.id}`, { method: 'POST', body: JSON.stringify(body), credentials: 'omit', mode: 'cors', headers: { 'Content-Type': 'text/plain' } })
      const answer = (await res.json().catch(() => ({}))) as EmbedSignUpAnswer
      // 409: this token already signed someone up (a second click): that is a sign-up too.
      if (res.ok || res.status === 409) {
        form.hidden = true
        if (done) done.hidden = false
        storage.set(`s${p.id}`, String(Date.now()))
        return
      }
      // Refused, for any reason: the check's token may have been spent.
      check?.reset()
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
      // A check refused with no widget here: the client turned Turnstile on since this page asked; the
      // new token's answer brings the widget.
      if (res.status === 403 || res.status === 404 || (res.status === 422 && !check)) token = fetchToken()
      say(typeof answer.message === 'string' ? answer.message : NOT_SENT)
    }
    send()
      .catch(() => {
        // Not sent (the network): the check's token may be spent, so a fresh one for the retry.
        check?.reset()
        say(NOT_SENT)
      })
      .finally(() => {
        busy = false
        if (button) button.disabled = false
      })
  })
}

/** The font files already added to the page: one each, whichever pop-ups use it. */
const fontsAdded = new Set<string>()

/**
 * Adds a pop-up's fonts to the page's font set (a shadow root's own @font-face is ignored by
 * browsers; the document's fonts reach it). Through the FontFace API, so the page's style policy
 * is not involved; a font policy that refuses our host, an old browser or a failed load leaves the
 * pop-up in its fallback fonts. Never throws.
 */
function addFonts(fonts: readonly EmbedFont[] | undefined): void {
  if (!fonts?.length || typeof FontFace === 'undefined' || !document.fonts) return
  for (const f of fonts) {
    const key = `${f.family}|${f.url}`
    if (fontsAdded.has(key) || !/^Mosso [A-Za-z0-9 -]+$/.test(f.family) || !/^https?:\/\/[^\s"'()\\]+$/.test(f.url)) continue
    fontsAdded.add(key)
    try {
      // Each family of ours is one file, so it answers every weight: no faked bold on a heading
      // (the email images draw it as it is, too).
      const face = new FontFace(f.family, `url("${f.url}")`, { weight: '100 900', display: 'swap' })
      document.fonts.add(face)
      face.load().catch(() => undefined)
    } catch {
      // a font this browser cannot take: the fallback shows
    }
  }
}

function mount(p: EmbedPopup): void {
  const slot = slotOf(p.kind)
  if (showing.has(slot)) {
    waiting.set(slot, [...(waiting.get(slot) ?? []), p])
    return
  }
  // Its countdown ran out while it waited for its trigger (or in line): the next one goes instead.
  if (endedOut(p)) return mountNext(slot)

  addFonts(p.fonts)
  const host = document.createElement('mosso-embed')
  host.setAttribute('data-popup', String(p.id))
  const root = host.attachShadow({ mode: 'open' })
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`${HOST_CSS}\n${p.css}\n${TOP_CSS}\n${TURNSTILE_CSS}`)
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
