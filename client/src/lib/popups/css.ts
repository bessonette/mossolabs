import type { PopupKind } from '@/lib/api-client/types'
import { type PopupDocument, nodes } from './document'
import { CD_LIMITS, COUNTDOWN_STYLE_DEFAULTS, countdownStyle, shade, type CountdownStyle } from '@/lib/looks/countdown'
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
  // Countdown layouts (lib/looks/countdown.ts); `boxes` is the rules above as they are.
  '.mp-cd-units .mp-cd-unit,.mp-cd-digits .mp-cd-unit{min-width:0;padding:0}',
  '.mp-cd-units .mp-cd-num{position:relative;min-width:1.5em;padding:.14em .2em;text-align:center}',
  '.mp-cd-digits .mp-cd-num{display:flex;gap:4px}',
  '.mp-cd-d{position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:.82em;padding:.14em .08em;line-height:1}',
  '.mp-cd-units .mp-cd-label,.mp-cd-digits .mp-cd-label{margin-top:6px}',
  '.mp-cd-inline .mp-cd-unit{flex-direction:row;align-items:baseline;gap:.3em;min-width:0;padding:0}',
  '.mp-cd-inline .mp-cd-label{margin:0}',
  '.mp-cd-sep{align-self:flex-start;font-size:28px;font-weight:700;line-height:1;padding-top:.14em}',
  '.mp-cd-inline .mp-cd-sep{align-self:auto;padding:0}',
  // A split tile: the line across its middle (the darker lower half is the element's rule).
  '.mp-cd-split.mp-cd-digits .mp-cd-d::after,.mp-cd-split.mp-cd-units .mp-cd-num::after{content:"";position:absolute;right:0;left:0;top:50%;height:1px;background:rgba(0,0,0,.14)}',
  // A changed digit (the embed script swaps mp-tick-a / mp-tick-b, so each change restarts it).
  '@keyframes mp-flip-a{from{transform:perspective(240px) rotateX(-85deg);opacity:.3}to{transform:none;opacity:1}}',
  '@keyframes mp-flip-b{from{transform:perspective(240px) rotateX(-85deg);opacity:.3}to{transform:none;opacity:1}}',
  '@keyframes mp-slide-a{from{transform:translateY(-35%);opacity:0}to{transform:none;opacity:1}}',
  '@keyframes mp-slide-b{from{transform:translateY(-35%);opacity:0}to{transform:none;opacity:1}}',
  '.mp-cd-anim-flip .mp-tick-a{animation:mp-flip-a .45s ease-out;transform-origin:50% 50%}',
  '.mp-cd-anim-flip .mp-tick-b{animation:mp-flip-b .45s ease-out;transform-origin:50% 50%}',
  '.mp-cd-anim-slide .mp-tick-a{animation:mp-slide-a .35s ease-out}',
  '.mp-cd-anim-slide .mp-tick-b{animation:mp-slide-b .35s ease-out}',
  '@media (prefers-reduced-motion:reduce){.mp-countdown *{animation:none!important}}',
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
type Align = '' | (typeof ALIGNS)[number]
const align = (v: unknown): Align => oneOf(v, ['', ...ALIGNS] as const, '')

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
  Countdown: (p, c) => countdownCss(countdownStyle(p), align(p.align), c),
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

/**
 * A countdown's rules from its look. The tile is the unit's box (`boxes`), the number (`units`) or
 * each digit (`digits`); `inline` has none. Big numbers shrink a quarter on phones (not in `boxes`).
 */
function countdownCss(s: CountdownStyle, a: Align, c: string): string {
  const tile = { boxes: '.mp-cd-unit', units: '.mp-cd-num', digits: '.mp-cd-d', inline: '' }[s.layout]
  const split = s.split && s.background && s.layout !== 'boxes' && s.layout !== 'inline'
  const numbers = `.${c} .mp-cd-num,.${c} .mp-cd-sep`
  const small = Math.max(CD_LIMITS.size[0], Math.round(s.size * 0.75))
  return [
    rule(`.${c}`, { 'justify-content': { left: 'flex-start', center: 'center', right: 'flex-end', '': '' }[a], gap: s.gap !== COUNTDOWN_STYLE_DEFAULTS.gap ? `${s.gap}px` : false }),
    tile
      ? rule(`.${c} ${tile}`, {
          background: split ? `linear-gradient(${s.background} 50%,${shade(s.background)} 50%)` : s.background,
          'border-radius': s.radius ? `${s.radius}px` : false,
          border: s.border ? `1px solid ${s.border}` : false,
          'box-shadow': s.shadow ? '0 2px 6px rgba(0,0,0,.28)' : false,
        })
      : '',
    rule(numbers, { color: s.color, 'font-size': `${s.size}px`, 'font-family': s.font, 'font-weight': s.weight !== 700 ? s.weight : false }),
    // A colon stands on the panel, not on a tile: the labels' colour (or the panel's), except on one line.
    s.separator === 'colon' && s.layout !== 'inline' ? rule(`.${c} .mp-cd-sep`, { color: s.labelColor || 'inherit' }) : '',
    s.layout === 'digits' ? rule(`.${c} .mp-cd-num`, { gap: `${s.digitGap}px` }) : '',
    rule(`.${c} .mp-cd-label`, { color: s.labelColor, 'font-size': s.labelSize !== COUNTDOWN_STYLE_DEFAULTS.labelSize ? `${s.labelSize}px` : false }),
    rule(`.${c} .mp-cd-ended`, { color: s.color }),
    // Not for the original boxes: a countdown saved before looks keeps its size everywhere.
    s.layout !== 'boxes' && s.size > 24 ? `@media (max-width:480px){${rule(numbers, { 'font-size': `${small}px` })}}` : '',
  ].join('')
}

/** One element's rules (the editor shows them beside it). */
export const nodeCss = (type: string, props: Record<string, unknown>): string => NODE_CSS[type]?.(props, idClass(props.id)) ?? ''

/** The whole pop-up's stylesheet: structure, the panel, then every element's rules. */
export function popupCss(doc: PopupDocument, kind: PopupKind): string {
  const parts = [BASE_CSS, rootCss((doc.root?.props ?? {}) as Record<string, unknown>, kind)]
  for (const n of nodes(doc.content ?? [])) parts.push(nodeCss(n.type, n.props))
  return parts.filter(Boolean).join('\n')
}
