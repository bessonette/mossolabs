import type { PopupKind } from '@/lib/api-client/types'
import { type PopupDocument, nodes } from './document'
import { color, font, idClass, oneOf, size } from './sanitize'

/**
 * A pop-up's look as CSS, never as inline `style=""` (a site's CSP may forbid inline styles;
 * a stylesheet we hand the browser is not affected). The markup carries classes only: fixed
 * ones for structure (BASE_CSS) and `mp-n-{id}` for each element, whose rules are made here
 * from its props after sanitize.ts has checked every value.
 *
 * The editor puts each element's rules beside it in a <style> (config.tsx); publishing will
 * collect them all with popupCss() for the embed's stylesheet.
 */

/**
 * A container's layout rules apply to `[data-puck-dropzone]` inside it too: in the editor Puck
 * puts its drop area between the container and its elements; a published pop-up has none.
 */
const zone = (selector: string) => `${selector},${selector}>[data-puck-dropzone]`

export const BASE_CSS = [
  '.mp-popup{position:fixed;z-index:1;display:flex;box-sizing:border-box;font-size:16px;line-height:1.45;-webkit-font-smoothing:antialiased}',
  '.mp-popup *,.mp-popup *::before,.mp-popup *::after{box-sizing:border-box}',
  '.mp-panel{position:relative;width:100%}',
  `${zone('.mp-body')}{display:flex;flex-direction:column;gap:12px}`,
  // Kinds: where the panel sits.
  '.mp-kind-modal{inset:0;align-items:center;justify-content:center;padding:16px;background:rgba(22,23,26,.55)}',
  '.mp-kind-fullscreen{inset:0}',
  '.mp-kind-fullscreen .mp-panel{max-width:none;height:100%;overflow:auto;display:flex;flex-direction:column;justify-content:center}',
  '.mp-kind-slide_in{right:16px;bottom:16px;left:16px;justify-content:flex-end;pointer-events:none}',
  '.mp-kind-slide_in .mp-panel{pointer-events:auto;box-shadow:0 8px 32px rgba(22,23,26,.25)}',
  '.mp-kind-bar_top{top:0;right:0;left:0}',
  '.mp-kind-bar_bottom{right:0;bottom:0;left:0}',
  '.mp-kind-bar_top .mp-panel,.mp-kind-bar_bottom .mp-panel{max-width:none;padding-right:48px}',
  `${zone('.mp-kind-bar_top .mp-body')},${zone('.mp-kind-bar_bottom .mp-body')}{flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 16px}`,
  '.mp-close{position:absolute;top:6px;right:6px;display:flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;background:transparent;color:inherit;font:inherit;font-size:24px;line-height:1;cursor:pointer;opacity:.7}',
  '.mp-kind-bar_top .mp-close,.mp-kind-bar_bottom .mp-close{top:50%;transform:translateY(-50%)}',
  '.mp-close:hover,.mp-close:focus-visible{opacity:1}',
  // Elements.
  '.mp-heading{margin:0;line-height:1.15}',
  '.mp-h1{font-size:32px}.mp-h2{font-size:26px}.mp-h3{font-size:20px}',
  '.mp-text{margin:0;white-space:pre-line}',
  '.mp-button{display:inline-block;padding:12px 20px;font-weight:600;line-height:1.2;text-align:center;text-decoration:none;cursor:pointer}',
  '.mp-button-wrap{display:block}',
  '.mp-image{display:block;max-width:100%;height:auto}',
  '.mp-spacer{display:block}',
  `${zone('.mp-cols')}{display:flex;gap:16px;align-items:flex-start}`,
  `${zone('.mp-col')}{display:flex;flex-direction:column;gap:12px;flex:1 1 0;min-width:0}`,
  `@media (max-width:480px){${zone('.mp-cols.mp-stack')}{flex-direction:column;align-items:stretch}}`,
  // Live elements (live.tsx): the embed script fills the numbers, and hides what has ended.
  '.mp-popup [hidden]{display:none!important}',
  '.mp-countdown{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
  '.mp-cd-unit{display:flex;flex-direction:column;align-items:center;min-width:2.6em;padding:6px 8px}',
  '.mp-cd-num{font-size:28px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}',
  '.mp-cd-label{margin-top:4px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.8}',
  '.mp-goal{display:flex;flex-direction:column;gap:6px;width:100%}',
  '.mp-kind-bar_top .mp-goal,.mp-kind-bar_bottom .mp-goal{width:auto;flex:0 1 320px;min-width:160px}',
  '.mp-goal-track{height:12px;overflow:hidden;background:rgba(22,23,26,.12)}',
  '.mp-goal-fill{width:0;height:100%;background:currentColor;transition:width .6s ease}',
  '.mp-goal-text{margin:0;font-size:14px}',
  // Sign-up forms (forms.tsx). Inputs at 16px so phones do not zoom in on them.
  '.mp-form-wrap{display:block}',
  '.mp-kind-bar_top .mp-form-wrap,.mp-kind-bar_bottom .mp-form-wrap{flex:0 1 520px}',
  '.mp-form{position:relative;display:flex;flex-direction:column;gap:10px;margin:0}',
  `${zone('.mp-form-fields')}{display:flex;flex-direction:column;gap:10px}`,
  '.mp-form-inline{flex-direction:row;flex-wrap:wrap;align-items:flex-end}',
  `${zone('.mp-form-inline .mp-form-fields')}{flex:1 1 220px;flex-direction:row;flex-wrap:wrap}`,
  '.mp-form-inline .mp-field{flex:1 1 180px}',
  '.mp-field{display:flex;flex-direction:column;gap:4px;margin:0;font-size:14px;text-align:left}',
  '.mp-field-label{font-weight:600}',
  '.mp-labels-hidden .mp-field-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
  '.mp-input{display:block;width:100%;min-height:44px;margin:0;padding:10px 12px;border:1px solid rgba(22,23,26,.35);border-radius:0;background:#ffffff;color:#16171a;font:inherit;font-size:16px;line-height:1.2}',
  '.mp-input:focus{outline:2px solid currentColor;outline-offset:1px}',
  '.mp-input[aria-invalid=true]{border-color:#9b2c1f}',
  '.mp-check{display:flex;gap:8px;align-items:flex-start;margin:0;font-size:14px;text-align:left;cursor:pointer}',
  '.mp-check input{flex:none;width:18px;height:18px;margin:1px 0 0}',
  '.mp-consent{font-size:12px;opacity:.85}',
  '.mp-hp{position:absolute!important;left:-10000px!important;width:1px!important;height:1px!important;opacity:0!important}',
  '.mp-form-submit{border:0;font:inherit;font-weight:600}',
  '.mp-form-submit[disabled]{opacity:.6;cursor:progress}',
  '.mp-form-error{margin:0;font-size:13px;color:#9b2c1f}',
  '.mp-form-done{margin:0;font-size:16px;white-space:pre-line}',
  // Editor only (never in a published pop-up): what an element still needs.
  '.mp-editor-note{flex-basis:100%;font:12px/1.4 system-ui,sans-serif;color:#9b2c1f}',
].join('\n')

export const ALIGNS = ['left', 'center', 'right'] as const
const align = (v: unknown) => oneOf(v, ['', ...ALIGNS] as const, '')

/** `selector{…}` from the declarations that have a value; '' when none do. */
function rule(selector: string, decls: Record<string, string | number | false | null | undefined>): string {
  const body = Object.entries(decls)
    .filter(([, v]) => v !== '' && v !== false && v !== null && v !== undefined)
    .map(([k, v]) => `${k}:${v}`)
    .join(';')
  return body ? `${selector}{${body}}` : ''
}

/** The panel: colours, fonts, width, padding, alignment. Fonts empty = the site's own. */
export function rootCss(props: Record<string, unknown>, kind: PopupKind): string {
  const boxed = kind === 'modal' || kind === 'slide_in'
  const f = font(props.font)
  const hf = font(props.headingFont)
  return [
    rule('.mp-panel', {
      background: color(props.background, '#ffffff'),
      color: color(props.color, '#16171a'),
      'font-family': f,
      'max-width': boxed ? `${size(props.width, 240, 960, 480)}px` : false,
      padding: `${size(props.padding, 0, 96, 24)}px`,
      'text-align': oneOf(props.align, ALIGNS, 'left'),
    }),
    hf ? rule('.mp-heading', { 'font-family': hf }) : '',
  ]
    .filter(Boolean)
    .join('\n')
}

type NodeCss = (props: Record<string, unknown>, cls: string) => string

const NODE_CSS: Record<string, NodeCss> = {
  Heading: (p, c) => rule(`.${c}`, { color: color(p.color), 'text-align': align(p.align) }),
  Text: (p, c) => rule(`.${c}`, { color: color(p.color), 'text-align': align(p.align), 'font-size': `${size(p.size, 10, 48, 16)}px` }),
  Button: (p, c) =>
    [
      rule(`.${c}`, {
        background: color(p.background, '#16171a'),
        color: color(p.color, '#ffffff'),
        'border-radius': `${size(p.radius, 0, 48, 0)}px`,
        display: p.full === true ? 'block' : false,
      }),
      rule(`.${c}-wrap`, { 'text-align': align(p.align) }),
    ].join(''),
  Image: (p, c) => rule(`.${c}`, { width: size(p.width, 0, 960, 0) ? `${size(p.width, 0, 960, 0)}px` : false, margin: oneOf(p.align, ALIGNS, 'left') === 'center' ? '0 auto' : oneOf(p.align, ALIGNS, 'left') === 'right' ? '0 0 0 auto' : false }),
  Spacer: (p, c) => rule(`.${c}`, { height: `${size(p.height, 0, 160, 16)}px` }),
  Columns: (p, c) => rule(`${zone(`.${c}`)}`, { gap: `${size(p.gap, 0, 64, 16)}px` }),
  Countdown: (p, c) =>
    [
      rule(`.${c}`, { 'justify-content': { left: 'flex-start', center: 'center', right: 'flex-end', '': '' }[align(p.align)] }),
      rule(`.${c} .mp-cd-unit`, { background: color(p.background) }),
      rule(`.${c} .mp-cd-num`, { color: color(p.color), 'font-size': `${size(p.size, 12, 96, 28)}px` }),
      rule(`.${c} .mp-cd-label`, { color: color(p.labelColor) }),
      rule(`.${c} .mp-cd-ended`, { color: color(p.color) }),
    ].join(''),
  Goal: (p, c) =>
    [
      rule(`.${c} .mp-goal-track`, { height: `${size(p.height, 4, 40, 12)}px`, background: color(p.trackColor), 'border-radius': `${size(p.radius, 0, 20, 0)}px` }),
      rule(`.${c} .mp-goal-fill`, { background: color(p.barColor), 'border-radius': `${size(p.radius, 0, 20, 0)}px` }),
      rule(`.${c} .mp-goal-text`, { color: color(p.color), 'text-align': align(p.align) }),
    ].join(''),
  Form: (p, c) =>
    [
      rule(`.${c}-submit`, {
        background: color(p.buttonBackground, '#16171a'),
        color: color(p.buttonColor, '#ffffff'),
        'border-radius': `${size(p.radius, 0, 48, 0)}px`,
        display: p.full === true && p.layout !== 'inline' ? 'block' : false,
        width: p.full === true && p.layout !== 'inline' ? '100%' : false,
      }),
      rule(`.${c} .mp-input`, {
        background: color(p.fieldBackground),
        color: color(p.fieldColor),
        'border-color': color(p.fieldBorder),
        'border-radius': `${size(p.radius, 0, 48, 0)}px`,
      }),
    ].join(''),
}

/** One element's rules (the editor shows them beside it). */
export const nodeCss = (type: string, props: Record<string, unknown>): string => NODE_CSS[type]?.(props, idClass(props.id)) ?? ''

/** The whole pop-up's stylesheet: structure, the panel, then every element's rules. */
export function popupCss(doc: PopupDocument, kind: PopupKind): string {
  const parts = [BASE_CSS, rootCss((doc.root?.props ?? {}) as Record<string, unknown>, kind)]
  for (const n of nodes(doc.content ?? [])) parts.push(nodeCss(n.type, n.props))
  return parts.filter(Boolean).join('\n')
}
