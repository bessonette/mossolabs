/**
 * What the preview iframe is given: the compiled email (untrusted: any member of the workspace
 * writes the MJML) behind a prelude of ours. Nothing here touches what is exported.
 *
 * The prelude goes at the very START of the document, never at a `<head>` found by a pattern:
 * a pattern can be made to match inside an attribute or a comment of the email, and the policy
 * would then be inert. At position 0 it is parsed before anything the email says (a srcdoc
 * document without a leading doctype still renders in standards mode), and a policy only ever
 * adds to the ones before it, so the email cannot take it back.
 *
 * Two modes:
 *   - plain: the iframe is `sandbox=""` and the policy allows no script at all.
 *   - pick (the Build view): the iframe is `sandbox="allow-scripts"`, still without
 *     `allow-same-origin`, and the policy allows ONE script, ours, by its hash. That script
 *     tells the app which element was clicked. The email's own scripts, handlers and
 *     `javascript:` links stay refused by the policy; if that ever failed they would run in an
 *     opaque origin, with no token and no API.
 *
 * Navigating the frame somewhere else (a link, a `<meta http-equiv="refresh">`, which
 * `allow-scripts` lets through) is refused by the app's own `frame-src 'none'` (index.html):
 * no policy inside the frame can do that. A refused navigation leaves the frame empty until
 * the next render, so two COURTESIES keep an ordinary email from getting that far: refreshes
 * are taken out of the markup, and links take no clicks (plain) or have them stopped (pick).
 * Both are patterns an author can get round; neither is what keeps the frame safe.
 */

/** A class on every element of the preview that the Build view can select: `mosso-n-0-2-1` is the tree path. */
export const NODE_CLASS_PREFIX = 'mosso-n-'
export const HOVER_CLASS = 'mosso-builder-hover'
export const PICK_MESSAGE = 'mosso:pick'

/**
 * The one script the pick mode runs. Keep it tiny and dependency-free: it reads a class, posts a
 * string, and stops every click, so a link in the email never navigates. Changing a character
 * changes PICK_SCRIPT_HASH (the test prints the new one; deploy/serve.mjs lists it too).
 */
export const PICK_SCRIPT = `(function(){var P=${JSON.stringify(NODE_CLASS_PREFIX)},H=${JSON.stringify(HOVER_CLASS)},last=null;function hit(t){for(var e=t&&t.nodeType===1?t:t&&t.parentElement;e;e=e.parentElement){var c=e.classList;for(var i=0;i<c.length;i++){if(c[i].indexOf(P)===0)return{el:e,id:c[i].slice(P.length)}}}return null}function hover(el){if(el===last)return;if(last)last.classList.remove(H);last=el;if(el)el.classList.add(H)}function stop(ev){ev.preventDefault()}document.addEventListener('click',function(ev){ev.preventDefault();var h=hit(ev.target);if(h)parent.postMessage({type:${JSON.stringify(PICK_MESSAGE)},node:h.id},'*')},true);document.addEventListener('auxclick',stop,true);document.addEventListener('submit',stop,true);document.addEventListener('mouseover',function(ev){var h=hit(ev.target);hover(h?h.el:null)},true);document.documentElement.addEventListener('mouseleave',function(){hover(null)})})()`

/** sha256 of PICK_SCRIPT, base64. `preview-frame.test.ts` fails when it is stale. */
export const PICK_SCRIPT_HASH = 'sha256-wt8f/68O4zcU+N+gjMNxeHLUIE6AJ4GGQ/V40fM1lG4='

// Emails load images from anywhere, web fonts as a stylesheet <link> (mj-font) that pulls font
// files from another host, and style everything inline. Nothing else: no frames, objects,
// forms, connections, media, or a <base> of their own.
const policy = (script: string, images: boolean) =>
  [
    "default-src 'none'",
    `script-src ${script}`,
    "style-src 'unsafe-inline' http: https:",
    images ? 'img-src http: https: data: blob:' : "img-src 'none'",
    'font-src http: https: data:',
    "frame-src 'none'",
    "object-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ')

const meta = (csp: string) => `<meta http-equiv="Content-Security-Policy" content="${csp}">`
// A link opens a new window, which the sandbox refuses: a click on it does nothing.
const BASE = '<base target="_blank">'
// Rosso, as the selection's outline (highlight.ts), dashed while only pointed at.
const PICK_STYLE = `<style>.${HOVER_CLASS} { outline: 1px dashed #C92A18 !important; outline-offset: -1px !important; cursor: pointer !important; }</style>`

const PLAIN_STYLE = '<style>a, area, button, input { pointer-events: none !important; }</style>'

/** MJML's own `<meta http-equiv>`s stay; any other (a refresh, a policy of the email's) goes. */
const PRAGMA = /<meta\b[^>]*\bhttp-equiv\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*))[^>]*>/gi
const KEPT_PRAGMAS = new Set(['content-type', 'x-ua-compatible'])
const withoutPragmas = (html: string) =>
  html.replace(PRAGMA, (tag, a?: string, b?: string, c?: string) => (KEPT_PRAGMAS.has((a ?? b ?? c ?? '').trim().toLowerCase()) ? tag : ''))

export type FrameMode = 'plain' | 'pick'

/** The iframe's `sandbox` for a mode. Never `allow-same-origin`, in either. */
export const frameSandbox = (mode: FrameMode) => (mode === 'pick' ? 'allow-scripts' : '')

/**
 * The document for the preview iframe: our policy first, then the email. `images: false` is
 * the "images off" view: the policy refuses every image, backgrounds included.
 */
export function previewDocument(html: string, mode: FrameMode = 'plain', { images = true }: { images?: boolean } = {}): string {
  const email = withoutPragmas(html)
  if (mode === 'pick') return `${meta(policy(`'${PICK_SCRIPT_HASH}'`, images))}${BASE}${PICK_STYLE}<script>${PICK_SCRIPT}</script>${email}`
  return `${meta(policy("'none'", images))}${BASE}${PLAIN_STYLE}${email}`
}

/**
 * Compiled HTML without the Build view's classes, for showing as source (the HTML tab). What is
 * exported is compiled from the unmarked source and never needs this.
 */
export function withoutBuildMarks(html: string): string {
  return html.replace(/\sclass="([^"]*)"/g, (whole, value: string) => {
    const tokens = value.split(/\s+/).filter(Boolean)
    const kept = tokens.filter((t) => !BUILD_MARK.test(t))
    if (kept.length === tokens.length) return whole
    // MJML writes an empty class on its Outlook tables, and none elsewhere.
    return kept.length || tokens.some((t) => t.endsWith('-outlook')) ? ` class="${kept.join(' ')}"` : ''
  })
}

const BUILD_MARK = /^mosso-(?:n-[\d-]+|builder-selected)(?:-outlook)?$/

/** A tree path as the class the preview carries. */
export const nodeClass = (path: readonly number[]) => `${NODE_CLASS_PREFIX}${path.join('-')}`

const NODE_ID = /^\d{1,4}(?:-\d{1,4}){0,31}$/

/**
 * The path a message from the preview asks to select, or null. The frame runs untrusted
 * markup: take nothing from it but a short list of small numbers, and let the caller check
 * that the path exists in the tree.
 */
export function pickedPath(data: unknown): number[] | null {
  if (typeof data !== 'object' || data === null) return null
  const { type, node } = data as { type?: unknown; node?: unknown }
  if (type !== PICK_MESSAGE || typeof node !== 'string' || !NODE_ID.test(node)) return null
  return node.split('-').map(Number)
}
