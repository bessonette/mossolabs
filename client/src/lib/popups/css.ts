import type { PopupKind } from '@/lib/api-client/types'
import { type PopupDocument, nodes } from './document'
import { CD_LIMITS, COUNTDOWN_STYLE_DEFAULTS, countdownStyle, shade, type CountdownStyle } from '@/lib/looks/countdown'
import { GOAL_LIMITS, GOAL_LOOK_DEFAULTS, GOAL_SHAPES } from '@/lib/looks/goal'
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
  // Slide: a changed number or digit drops in (the script swaps mp-tick-a / mp-tick-b, so each change restarts it).
  '@keyframes mp-slide-a{from{transform:translateY(-35%);opacity:0}to{transform:none;opacity:1}}',
  '@keyframes mp-slide-b{from{transform:translateY(-35%);opacity:0}to{transform:none;opacity:1}}',
  '.mp-cd-anim-slide .mp-tick-a{animation:mp-slide-a .35s ease-out}',
  '.mp-cd-anim-slide .mp-tick-b{animation:mp-slide-b .35s ease-out}',
  // Flip: a split-flap clock (FLIP_LAYERS in lib/embed/live.ts). While it turns, the number's own
  // text is hidden and four copies, each clipped to a half, show the turn. On a tile with no colour
  // the halves under the flap appear and go at the midpoint; on a coloured one (countdownCss) they
  // stay, and the flap covers them as a real one does.
  // Each flap goes just before it would stand edge-on (a dark line wider than the tile).
  '@keyframes mp-fl-fold{0%{transform:perspective(10em) rotateX(0);filter:brightness(1)}48%{transform:perspective(10em) rotateX(-86deg);filter:brightness(.75)}48.1%,100%{visibility:hidden}}',
  '@keyframes mp-fl-unfold{0%,51.9%{visibility:hidden}52%{transform:perspective(10em) rotateX(86deg);filter:brightness(.75)}100%{transform:perspective(10em) rotateX(0);filter:brightness(1)}}',
  '@keyframes mp-fl-late{0%,49%{visibility:hidden}50%,100%{visibility:visible}}',
  '@keyframes mp-fl-early{0%,49%{visibility:visible}50%,100%{visibility:hidden}}',
  '.mp-flipping{position:relative;-webkit-text-fill-color:transparent}',
  '.mp-fl{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;border-radius:inherit;-webkit-text-fill-color:currentcolor;backface-visibility:hidden;pointer-events:none}',
  '.mp-fl-nt,.mp-fl-ot{clip-path:inset(0 0 50% 0)}',
  '.mp-fl-ob,.mp-fl-nb{clip-path:inset(50% 0 0 0)}',
  '.mp-fl-nt{animation:mp-fl-late .6s forwards}',
  '.mp-fl-ob{animation:mp-fl-early .6s forwards}',
  '.mp-fl-ot{animation:mp-fl-fold .6s ease-in forwards}',
  '.mp-fl-nb{animation:mp-fl-unfold .6s ease-out forwards}',
  '@media (prefers-reduced-motion:reduce){.mp-countdown *{animation:none!important}.mp-countdown .mp-fl{display:none}.mp-countdown .mp-flipping{-webkit-text-fill-color:currentcolor}}',
  '.mp-goal{display:flex;flex-direction:column;gap:6px;width:100%}',
  '.mp-kind-bar_top .mp-goal,.mp-kind-bar_bottom .mp-goal{width:auto;flex:0 1 320px;min-width:160px}',
  '.mp-goal-track{height:12px;overflow:hidden;background:rgba(22,23,26,.12)}',
  '.mp-goal-fill{width:0;height:100%;background:currentColor;transition:width .6s ease}',
  '.mp-goal-text{margin:0;font-size:14px}',
  // Shapes, milestones and the supporters line (goals published before them have none of these classes).
  '.mp-goal-track{position:relative}',
  '.mp-goal-mark{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:rgba(22,23,26,.45)}',
  '.mp-goal-mark.mp-reached{background:rgba(255,255,255,.9)}',
  '.mp-goal-labels{position:relative;height:1.4em;font-size:12px}',
  '.mp-goal-mlabel{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap;opacity:.65}',
  '.mp-goal-mlabel.mp-reached{opacity:1;font-weight:700}',
  '.mp-goal-supporters{font-size:13px;opacity:.8}',
  '.mp-goal-thermo{flex-direction:row;align-items:flex-end;gap:14px}',
  '.mp-goal-tube{position:relative;display:flex;flex-direction:column;align-items:center;flex:none}',
  '.mp-goal.mp-goal-thermo .mp-goal-track .mp-goal-fill{position:absolute;left:0;right:0;bottom:0;width:auto;height:calc(var(--mp-p,0)*1%);transition:height .6s ease}',
  '.mp-goal-thermo .mp-goal-track{width:12px;height:200px}',
  '.mp-goal-bulb{width:26px;height:26px;margin-top:-3px;border-radius:50%;background:currentColor}',
  '.mp-goal-thermo .mp-goal-mark{top:auto;left:0;right:0;width:auto;height:2px;margin:0 0 -1px}',
  // Beside the tube, as tall as it, wide enough for short labels; the texts come after.
  '.mp-goal-thermo .mp-goal-labels{flex:none;align-self:flex-start;width:7em;height:200px}',
  '.mp-goal-thermo .mp-goal-mlabel{top:auto;transform:translateY(50%)}',
  '.mp-goal-side{display:flex;flex-direction:column;gap:4px;padding-bottom:4px}',
  '.mp-goal-ring{align-items:center}',
  '.mp-goal-dial{position:relative;width:120px;height:120px}',
  '.mp-goal-svg{display:block;width:100%;height:100%;transform:rotate(-90deg)}',
  '.mp-goal-ring-track,.mp-goal-ring-fill{fill:none;stroke-width:10}',
  '.mp-goal-ring-track{stroke:rgba(22,23,26,.12)}',
  '.mp-goal-ring-fill{stroke:currentColor;stroke-dasharray:100;stroke-dashoffset:calc(100 - var(--mp-t,0));transition:stroke-dashoffset .6s ease}',
  '.mp-goal-centre{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;margin:0;font-size:22px;font-weight:700}',
  '@keyframes mp-goal-in{from{width:0}}',
  '@keyframes mp-goal-up{from{height:0}}',
  '@keyframes mp-goal-ring-in{from{stroke-dashoffset:100}}',
  '.mp-goal-anim .mp-goal-fill{animation:mp-goal-in 1.2s ease-out backwards}',
  '.mp-goal-anim.mp-goal-thermo .mp-goal-fill{animation-name:mp-goal-up}',
  '.mp-goal-anim .mp-goal-ring-fill{animation:mp-goal-ring-in 1.2s ease-out backwards}',
  '@media (prefers-reduced-motion:reduce){.mp-goal-fill,.mp-goal-ring-fill{animation:none!important;transition:none!important}}',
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

/** A goal: the original bar's rules, then its shape's (segments, thermometer, ring). */
function goalCss(p: Record<string, unknown>, c: string): string {
  const shape = oneOf(p.shape, GOAL_SHAPES, 'bar')
  const h = size(p.height, 4, 40, 12)
  const r = size(p.radius, 0, 20, 0)
  const fill = color(p.barColor)
  const track = color(p.trackColor)
  const out = [
    rule(`.${c} .mp-goal-track`, { height: `${h}px`, background: track, 'border-radius': `${r}px` }),
    rule(`.${c} .mp-goal-fill`, { background: fill, 'border-radius': `${r}px` }),
    rule(`.${c} .mp-goal-text`, { color: color(p.color), 'text-align': align(p.align) }),
  ]
  if (shape === 'segments') {
    const w = Math.round(10000 / size(p.segments, ...GOAL_LIMITS.segments, GOAL_LOOK_DEFAULTS.segments)) / 100
    const mask = `repeating-linear-gradient(90deg,#000 0 calc(${w}% - 3px),transparent 0 ${w}%)`
    out.push(rule(`.${c} .mp-goal-track`, { '-webkit-mask-image': mask, 'mask-image': mask }))
  } else if (shape === 'thermometer') {
    const len = size(p.length, ...GOAL_LIMITS.length, GOAL_LOOK_DEFAULTS.length)
    const bulb = Math.round(h * 2.2)
    out.push(
      rule(`.${c} .mp-goal-track`, { width: `${h}px`, height: `${len}px` }),
      rule(`.${c} .mp-goal-labels`, { height: `${len}px` }),
      rule(`.${c} .mp-goal-bulb`, { width: `${bulb}px`, height: `${bulb}px`, background: fill }),
    )
  } else if (shape === 'ring') {
    const d = size(p.size, ...GOAL_LIMITS.size, GOAL_LOOK_DEFAULTS.size)
    // The stroke in the ring's own units (it is drawn 100 across), at most a sixth of it.
    const sw = Math.min(16, Math.max(2, Math.round((h * 1000) / d) / 10))
    out.push(
      rule(`.${c} .mp-goal-dial`, { width: `${d}px`, height: `${d}px` }),
      rule(`.${c} .mp-goal-ring-track`, { stroke: track, 'stroke-width': sw }),
      rule(`.${c} .mp-goal-ring-fill`, { stroke: fill, 'stroke-width': sw, 'stroke-linecap': r > 0 ? 'round' : false }),
      rule(`.${c} .mp-goal-centre`, { color: color(p.color), 'font-size': `${Math.round(d * 0.2)}px` }),
    )
  }
  return out.join('')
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
  Goal: (p, c) => goalCss(p, c),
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
    // A flip on a coloured tile: the flap and the halves wear the tile, and the halves stay put.
    s.animate === 'flip' && tile && s.background
      ? rule(`.${c} .mp-fl`, { background: split ? `linear-gradient(${s.background} 50%,${shade(s.background)} 50%)` : s.background }) +
        `.${c} .mp-fl-nt,.${c} .mp-fl-ob{animation:none}` +
        // In boxes the flap is the number, not the whole box: no shading, or it shows as a patch.
        (s.layout === 'boxes' ? `.${c} .mp-fl-ot,.${c} .mp-fl-nb{filter:none!important}` : '')
      : '',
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
