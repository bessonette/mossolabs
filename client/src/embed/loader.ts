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
 * Rules for this file: it runs on pages we do not control. Never throw into the page, never
 * leave a global but the one guard, never read or write cookies. The HTML it inserts is our
 * own server render (text escaped, links checked), never anything from the page or a visitor.
 * Bundled by `npm run build:render` into server/resources/embed/loader.js.
 */
import type { EmbedConfig, EmbedEvent, EmbedPopup } from '@/lib/embed/contract'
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

const storage = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(STORE + key)
    } catch {
      return null // storage blocked: every rule still works, frequency just resets
    }
  },
  set(key: string, value: string) {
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

/** Set by start(): where to report events. Fire and forget; `keepalive` lets a click's report outlive the page. */
let report: (p: EmbedPopup, t: EmbedEvent['t']) => void = () => undefined

function mount(p: EmbedPopup): void {
  const slot = slotOf(p.kind)
  if (showing.has(slot)) {
    waiting.set(slot, [...(waiting.get(slot) ?? []), p])
    return
  }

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

  const close = () => {
    report(p, 'close')
    document.removeEventListener('keydown', onKey, true)
    host.remove()
    showing.delete(slot)
    if (blocking) before?.focus?.()
    const next = waiting.get(slot)?.shift()
    if (next) mount(next)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && blocking) close()
  }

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
    const first = root.querySelector<HTMLElement>('a[href], button')
    first?.focus({ preventScroll: true })
  }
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

  for (const p of config.popups ?? []) {
    const last = Number(storage.get(`p${p.id}`)) || null
    const visit = { path: window.location.pathname, viewportWidth: window.innerWidth, now, lastShown: last }
    if (eligible(p, visit)) arm(p, () => mount(p))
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
