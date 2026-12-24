import type { Data, DefaultComponentProps, DefaultComponents } from '@puckeditor/core'
import type { PopupKind, StyleSettings } from '@/lib/api-client/types'
import { COUNTDOWN_STYLE_DEFAULTS } from '@/lib/looks/countdown'
import { GOAL_LOOK_DEFAULTS } from '@/lib/looks/goal'

/**
 * A pop-up's Puck document: `{root: {props}, content: [{type, props: {id, …}}]}`. A slot prop
 * (Columns' `left` and `right`) is a list of the same nodes. The server checks the shape
 * (PuckDocument); sanitize.ts checks the values on their way out.
 */
export type PopupDocument = Data<DefaultComponents, DefaultComponentProps>

/** Every component a pop-up may use. Must match `Popup::COMPONENTS` in server/app/Models/Popup.php (a test checks). */
export const POPUP_COMPONENTS = [
  'Heading',
  'Text',
  'Button',
  'Image',
  'Spacer',
  'Columns',
  'Countdown',
  'Goal',
  'Form',
  'EmailField',
  'TextField',
  'SelectField',
  'CheckboxField',
  'ConsentField',
] as const
export type PopupComponent = (typeof POPUP_COMPONENTS)[number]

/** What a new pop-up and newly added elements start with, taken from the client's brand style. */
export interface PopupDefaults {
  background: string
  color: string
  font: string
  headingFont: string
  buttonBackground: string
  buttonColor: string
  buttonRadius: number
}

export const FALLBACK_DEFAULTS: PopupDefaults = {
  background: '#ffffff',
  color: '#16171a',
  font: '',
  headingFont: '',
  buttonBackground: '#16171a',
  buttonColor: '#ffffff',
  buttonRadius: 0,
}

/** The brand style's colours and fonts as pop-up defaults; anything unset keeps the fallback. */
export function popupDefaults(settings?: StyleSettings | null): PopupDefaults {
  const c = settings?.colors ?? {}
  const f = settings?.fonts ?? {}
  return {
    background: c.surface || c.background || FALLBACK_DEFAULTS.background,
    color: c.text || FALLBACK_DEFAULTS.color,
    font: f.body || FALLBACK_DEFAULTS.font,
    headingFont: f.heading || f.body || FALLBACK_DEFAULTS.headingFont,
    buttonBackground: c.primary || FALLBACK_DEFAULTS.buttonBackground,
    buttonColor: c.on_primary || FALLBACK_DEFAULTS.buttonColor,
    buttonRadius: settings?.button?.radius ?? FALLBACK_DEFAULTS.buttonRadius,
  }
}

const isBar = (kind: PopupKind) => kind === 'bar_top' || kind === 'bar_bottom'

/** A new pop-up's document: a heading, a line of text and a button for boxes; a line and a button for bars. */
export function starterDocument(kind: PopupKind, d: PopupDefaults): PopupDocument {
  const button = {
    type: 'Button',
    props: { id: 'Button-starter', label: 'Shop now', href: 'https://', background: d.buttonBackground, color: d.buttonColor, radius: d.buttonRadius, align: '', full: false },
  }
  const content = isBar(kind)
    ? [{ type: 'Text', props: { id: 'Text-starter', text: 'Free shipping on orders over $40.', size: 15, color: '', align: '' } }, button]
    : [
        { type: 'Heading', props: { id: 'Heading-starter', text: 'Twenty percent off this week', level: 'h2', color: '', align: '' } },
        { type: 'Text', props: { id: 'Text-starter', text: 'Use the code WINTER at checkout.', size: 16, color: '', align: '' } },
        button,
      ]
  return {
    root: {
      props: {
        title: '',
        background: d.background,
        color: d.color,
        font: d.font,
        headingFont: d.headingFont,
        width: kind === 'slide_in' ? 360 : 480,
        padding: isBar(kind) ? 12 : 32,
        align: isBar(kind) ? 'center' : 'left',
        close: true,
      },
    },
    content,
  }
}

/** The document as saved: `{root, content}`. Puck adds an empty `zones`, which pop-ups never use (the server drops it too). */
export function savedForm(doc: PopupDocument): PopupDocument {
  return { root: doc.root, content: doc.content }
}

/** JSON with object keys sorted, so two documents compare by content (Puck reorders keys as it edits). */
const stable = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  )

/**
 * The content with what loading in the editor writes out made explicit: a countdown saved before
 * looks gets the original look (its Puck `resolveData` does the same), and an unused preset picker
 * is dropped, so opening it is no edit.
 */
function comparable(content: readonly unknown[]): unknown[] {
  return content.map((n) => {
    if (!n || typeof n !== 'object' || !('props' in n)) return n
    const node = n as Node
    const props: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node.props ?? {})) props[k] = Array.isArray(v) ? comparable(v) : v
    // A goal saved before shapes gets them on load: the original bar, written out.
    if (node.type === 'Goal') return { ...node, props: { ...GOAL_LOOK_DEFAULTS, ...props } }
    if (node.type !== 'Countdown') return { ...node, props }
    // `preset` is only the picker's state ('' once applied).
    if (!props.preset) delete props.preset
    return { ...node, props: props.layout === undefined ? { ...COUNTDOWN_STYLE_DEFAULTS, ...props } : props }
  })
}

/** Whether two documents say the same thing (ignoring key order, Puck's empty zones and looks written out on load). */
export const sameDocument = (a: PopupDocument, b: PopupDocument): boolean =>
  stable({ root: a.root, content: comparable(a.content ?? []) }) === stable({ root: b.root, content: comparable(b.content ?? []) })

type Node = { type: string; props: Record<string, unknown> }

/** Every node of the document, depth first, slots included. */
export function* nodes(content: readonly unknown[]): Generator<Node> {
  for (const n of content) {
    if (!n || typeof n !== 'object' || !('type' in n) || !('props' in n)) continue
    const node = n as Node
    yield node
    for (const value of Object.values(node.props ?? {})) {
      if (Array.isArray(value)) yield* nodes(value)
    }
  }
}
