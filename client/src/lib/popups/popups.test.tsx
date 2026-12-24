import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { popupDocumentFixture } from '@/lib/fixtures'
import { POPUP_KINDS } from '@/lib/constants'
import { BASE_CSS, FALLBACK_DEFAULTS, POPUP_COMPONENTS, nodes, popupConfig, popupCss, popupDefaults, sameDocument, savedForm, starterDocument, type PopupDocument } from '.'
import { renderPopup } from './render'
import { COUNTDOWN_STYLE_DEFAULTS } from '@/lib/looks/countdown'
import { GOAL_LOOK_DEFAULTS } from '@/lib/looks/goal'
import { color, font, href, idClass, imageSrc, size } from './sanitize'
import type { PopupKind } from '@/lib/api-client/types'

const config = popupConfig()
const render = (data: PopupDocument, kind: PopupKind = 'modal') => renderPopup(data, kind).html
const doc = (content: PopupDocument['content'], root: Record<string, unknown> = {}): PopupDocument => ({ root: { props: { close: true, ...root } }, content })

describe('the component list', () => {
  it('is the config’s, and the server’s (Popup::COMPONENTS)', () => {
    expect(Object.keys(config.components).sort()).toEqual([...POPUP_COMPONENTS].sort())
    const php = readFileSync(fileURLToPath(new URL('../../../../server/app/Models/Popup.php', import.meta.url)), 'utf8')
    const list = php.match(/const COMPONENTS = \[([^\]]*)\]/)?.[1]
    expect(list?.match(/'([A-Za-z]+)'/g)?.map((s) => s.slice(1, -1))).toEqual([...POPUP_COMPONENTS])
  })
})

describe('the markup', () => {
  it('has classes and no inline style (a site’s CSP may forbid it)', () => {
    const html = render(popupDocumentFixture)
    expect(html).toContain('class="mp-popup mp-kind-modal"')
    expect(html).toContain('class="mp-heading mp-h2 mp-n-Heading-1"')
    expect(html).not.toMatch(/\sstyle=/)
    expect(html).not.toContain('<style')
    expect(html).not.toContain('data-puck')
  })

  it('renders slots, tracks clicks by element id and has a close button unless turned off', () => {
    const html = render(popupDocumentFixture)
    expect(html).toMatch(/class="mp-cols mp-stack mp-n-Columns-1"><div class="mp-col"><div class="mp-button-wrap/)
    expect(html).toContain('data-mp-click="Button-1"')
    expect(html).toContain('data-mp-click="Button-2"')
    expect(html).toContain('data-mp-close=""')
    expect(render(doc([], { close: false }))).not.toContain('data-mp-close')
  })

  it('escapes text and keeps unsafe links and images out', () => {
    const html = render(
      doc([
        { type: 'Heading', props: { id: 'H', text: '<script>alert(1)</script>', level: 'h1' } },
        { type: 'Heading', props: { id: 'H2', text: 'x', level: 'h7"><img src=x onerror=alert(1)>' } },
        { type: 'Button', props: { id: 'B', label: 'Go', href: 'javascript:alert(1)' } },
        { type: 'Button', props: { id: 'B2', label: 'Go', href: ' https://example.com' } },
        { type: 'Image', props: { id: 'I', src: 'http://example.com/a.png', alt: 'x', href: 'data:text/html,x' } },
        { type: 'Image', props: { id: 'I2', src: 'https://example.com/a.png" onerror="alert(1)', alt: '"><b>' } },
      ]),
    )
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('<h2 class="mp-heading mp-h2 mp-n-H2">') // an unknown level is h2
    expect(html).not.toContain('javascript:')
    expect(html).toContain('href="https://example.com"') // trimmed
    expect(html).not.toContain('http://example.com/a.png')
    expect(html).not.toContain('data:text')
    expect(html).not.toContain('onerror')
  })
})

describe('the stylesheet', () => {
  it('has the panel, every element and the slots', () => {
    const css = popupCss(popupDocumentFixture, 'modal')
    expect(css).toContain('.mp-kind-modal{')
    expect(css).toContain('.mp-panel{background:#ffffff;color:#16171a;max-width:480px;padding:32px;text-align:left}')
    expect(css).toContain('.mp-n-Button-2{background:#16171a;color:#ffffff;border-radius:0px;display:block}')
  })

  it('drops values that could break out of a rule, and clamps sizes', () => {
    const css = popupCss(
      doc(
        [
          { type: 'Text', props: { id: 'T"}body{display:none}', text: 'x', size: 9999, color: 'red;}body{display:none' } },
          { type: 'Spacer', props: { id: 'S', height: '-50' } },
          { type: 'Countdown', props: { id: 'C', size: '1e9', color: '#fff;}*{display:none', background: 'url(x)' } },
          { type: 'Goal', props: { id: 'G', height: 'tall', barColor: 'javascript:alert(1)', radius: -4 } },
        ],
        { background: 'url(javascript:x)', font: 'Arial;}*{display:none', width: 5, padding: 'a lot' },
      ),
      'slide_in',
    )
    // BASE_CSS is ours (it hides `[hidden]` elements); what the document's values made comes after it.
    expect(css.startsWith(BASE_CSS)).toBe(true)
    expect(css.slice(BASE_CSS.length)).not.toMatch(/display:none|javascript|url\(|Arial/)
    expect(css).toContain('.mp-panel{background:#ffffff;color:#16171a;max-width:240px;padding:24px;text-align:left}')
    expect(css).toContain('.mp-n-Tbodydisplaynone{font-size:48px}')
    expect(css).toContain('.mp-n-S{height:0px}')
  })

  it('leaves the width to bars and full screen', () => {
    expect(popupCss(doc([], { width: 600 }), 'bar_top')).not.toContain('max-width:600px')
    expect(popupCss(doc([], { width: 600 }), 'modal')).toContain('max-width:600px')
  })
})

describe('sanitize', () => {
  it.each([
    [color('#ABC'), '#ABC'],
    [color('#c92a18'), '#c92a18'],
    [color('rgb(0,0,0)'), ''],
    [color('#c92a18;x'), ''],
    [font("'Instrument Sans', Arial, sans-serif"), "'Instrument Sans', Arial, sans-serif"],
    [font('Arial"'), ''],
    [font("'Brandon Grotesque, sans-serif"), ''], // an unclosed quote would swallow the rest of the rule
    [font("Arial'"), ''],
    [font('Helvetica Neue, Arial'), 'Helvetica Neue, Arial'],
    [font(''), ''],
    [href('mailto:a@b.co'), 'mailto:a@b.co'],
    [href('tel:+15551234'), 'tel:+15551234'],
    [href('/relative'), '#'],
    [href('https://a.co/x y'), '#'],
    [imageSrc('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png'],
    [imageSrc('//cdn.example.com/a.png'), ''],
    [idClass('Heading-1a2b'), 'mp-n-Heading-1a2b'],
    [idClass('<>'), 'mp-n-x'],
    [size('12', 0, 10, 5), 10],
    [size(null, 0, 10, 5), 5],
  ])('%s → %s', (got, want) => expect(got).toBe(want))
})

describe('documents', () => {
  it.each(POPUP_KINDS)('a new %s uses known elements with ids', (kind) => {
    const d = starterDocument(kind, FALLBACK_DEFAULTS)
    const all = [...nodes(d.content)]
    expect(all.length).toBeGreaterThan(0)
    for (const n of all) {
      expect(POPUP_COMPONENTS).toContain(n.type)
      expect(n.props.id).toMatch(/^[A-Za-z0-9_-]+$/)
    }
  })

  it('compare by content, not key order or empty zones', () => {
    const a = { root: { props: { title: '', close: true } }, content: [{ type: 'Text', props: { id: 'T', text: 'x' } }] }
    const b = { content: [{ props: { text: 'x', id: 'T' }, type: 'Text' }], root: { props: { close: true, title: '' } }, zones: {} }
    expect(sameDocument(a, b)).toBe(true)
    expect(sameDocument(a, { ...b, content: [] })).toBe(false)
    expect(savedForm(b)).toEqual({ root: b.root, content: b.content })
  })

  it('walks into slots', () => {
    expect([...nodes(popupDocumentFixture.content)].map((n) => n.props.id)).toEqual(['Heading-1', 'Text-1', 'Columns-1', 'Button-1', 'Button-2'])
  })

  it('takes defaults from the brand style', () => {
    expect(popupDefaults({ colors: { surface: '#fafafa', primary: '#c92a18', on_primary: '#fff' }, fonts: { body: 'Georgia, serif' }, button: { radius: 4 } })).toEqual({
      ...FALLBACK_DEFAULTS,
      background: '#fafafa',
      font: 'Georgia, serif',
      headingFont: 'Georgia, serif',
      buttonBackground: '#c92a18',
      buttonColor: '#fff',
      buttonRadius: 4,
    })
    expect(popupDefaults(null)).toEqual(FALLBACK_DEFAULTS)
  })
})

describe('live elements', () => {
  const countdown = { id: 'Countdown-1', countdown: 4, units: 'hms', labels: true, dayLabel: 'Days', hourLabel: '<b>Hours</b>', minuteLabel: 'Min', secondLabel: 'Sec' }
  const goal = { id: 'Goal-1', goal: 7, text: '{current} of {target} "x"', position: 'above' }

  it('publish only their place: the embed script fills in the values', () => {
    const html = render(doc([{ type: 'Countdown', props: countdown }, { type: 'Goal', props: goal }]), 'bar_top')
    expect(html).toContain('data-mp-countdown="4"')
    expect(html).toContain('data-mp-units="hms"')
    expect(html.match(/data-mp-unit="([dhms])"/g)).toEqual(['data-mp-unit="h"', 'data-mp-unit="m"', 'data-mp-unit="s"'])
    expect(html).toContain('&lt;b&gt;Hours&lt;/b&gt;')
    expect(html).toContain('data-mp-goal="7"')
    expect(html).toContain('data-mp-goal-text="{current} of {target} &quot;x&quot;"')
    // The text comes before the bar, and holds no number until the script fills it.
    expect(html).toMatch(/<p class="mp-goal-text"[^>]*><\/p><div class="mp-goal-track">/)
    expect(html).not.toContain('mp-editor-note')
  })

  it('draw a goal saved before shapes as it always was, and load it as no edit', () => {
    const html = render(doc([{ type: 'Goal', props: goal }]))
    expect(html).toContain('<div class="mp-goal mp-n-Goal-1" data-mp-goal="7"><p class="mp-goal-text"')
    expect(html).not.toMatch(/mp-goal-(marks|labels|supporters|tube|dial)|mp-goal-anim/)
    expect(popupCss(doc([{ type: 'Goal', props: goal }]), 'modal').slice(BASE_CSS.length)).not.toMatch(/mask-image|bulb|dial/)
    expect(sameDocument(doc([{ type: 'Goal', props: { ...GOAL_LOOK_DEFAULTS, ...goal } }]), doc([{ type: 'Goal', props: goal }]))).toBe(true)
  })

  it('draw a goal as a thermometer, a ring or segments, with milestones and a supporters line', () => {
    const thermo = render(doc([{ type: 'Goal', props: { ...goal, shape: 'thermometer', milestones: true, animate: true, supportersText: '{supporters} donors' } }]))
    expect(thermo).toContain('class="mp-goal mp-goal-thermo mp-goal-anim mp-n-Goal-1"')
    // Empty boxes for the script to put the milestones in.
    expect(thermo).toContain('<div class="mp-goal-tube"><div class="mp-goal-track"><div class="mp-goal-fill"></div><div class="mp-goal-marks" data-mp-marks=""></div></div><div class="mp-goal-bulb"></div></div><div class="mp-goal-labels" data-mp-mark-labels=""></div>')
    expect(thermo).toContain('<p class="mp-goal-text mp-goal-supporters" data-mp-goal-text="{supporters} donors"></p>')
    const ring = render(doc([{ type: 'Goal', props: { ...goal, shape: 'ring', milestones: true } }]))
    expect(ring).toContain('<circle class="mp-goal-ring-fill" cx="50" cy="50" r="42" pathLength="100"></circle>')
    expect(ring).toContain('data-mp-goal-text="{percent}"')
    expect(ring).not.toContain('data-mp-marks')
    for (const html of [thermo, ring]) expect(html).not.toMatch(/\sstyle=/)

    const css = popupCss(
      doc([
        { type: 'Goal', props: { id: 'S', shape: 'segments', segments: 8 } },
        { type: 'Goal', props: { id: 'T', shape: 'thermometer', height: 10, length: 999, barColor: '#c8102e' } },
        { type: 'Goal', props: { id: 'R', shape: 'ring', height: 12, size: 150, radius: 4, barColor: '#c8102e', trackColor: 'red;}' } },
      ]),
      'modal',
    )
    expect(css).toContain('.mp-n-S .mp-goal-track{-webkit-mask-image:repeating-linear-gradient(90deg,#000 0 calc(12.5% - 3px),transparent 0 12.5%)')
    expect(css).toContain('.mp-n-T .mp-goal-track{width:10px;height:400px}')
    expect(css).toContain('.mp-n-T .mp-goal-bulb{width:22px;height:22px;background:#c8102e}')
    expect(css).toContain('.mp-n-R .mp-goal-dial{width:150px;height:150px}')
    expect(css).toContain('.mp-n-R .mp-goal-ring-fill{stroke:#c8102e;stroke-width:8;stroke-linecap:round}')
    expect(css).toContain('.mp-n-R .mp-goal-ring-track{stroke-width:8}')
  })

  it('keep the original boxes for a countdown saved before looks', () => {
    const html = render(doc([{ type: 'Countdown', props: countdown }]))
    expect(html).toContain('class="mp-countdown mp-cd-boxes mp-n-Countdown-1"')
    expect(html).toContain('<span class="mp-cd-num" data-mp-unit="h">00</span>')
    expect(html).not.toContain('mp-cd-d')
    const css = popupCss(doc([{ type: 'Countdown', props: { ...countdown, background: '#ffffff', color: '#b72f3a', size: 28 } }]), 'modal')
    expect(css).toContain('.mp-n-Countdown-1 .mp-cd-unit{background:#ffffff}')
    expect(css).toContain('.mp-n-Countdown-1 .mp-cd-num,.mp-n-Countdown-1 .mp-cd-sep{color:#b72f3a;font-size:28px}')
    // The same size on phones as it always had.
    expect(css).not.toContain('@media (max-width:480px){.mp-n-Countdown-1')
    // Opened in the editor, its look is written out; that is no edit.
    const saved = doc([{ type: 'Countdown', props: countdown }])
    const loaded = doc([{ type: 'Countdown', props: { ...COUNTDOWN_STYLE_DEFAULTS, ...countdown } }])
    expect(sameDocument(loaded, saved)).toBe(true)
    expect(sameDocument(doc([{ type: 'Countdown', props: { ...countdown, layout: 'digits' } }]), saved)).toBe(false)
  })

  it('draw a tile per digit, split like a flip clock, with colons between units', () => {
    const look = { layout: 'digits', background: '#ffffff', split: true, radius: 4, shadow: true, separator: 'colon', animate: 'flip', size: 44, digitGap: 3, font: "'Brandon Grotesque', sans-serif", weight: 900 }
    const html = render(doc([{ type: 'Countdown', props: { ...countdown, ...look } }]))
    expect(html).toContain('class="mp-countdown mp-cd-digits mp-cd-split mp-cd-anim-flip mp-n-Countdown-1"')
    // Two tiles a unit, and no tick class until a digit changes on the site.
    expect(html).toContain('<span class="mp-cd-num" data-mp-unit="h" data-mp-digits=""><span class="mp-cd-d">0</span><span class="mp-cd-d">0</span></span>')
    expect(html.match(/class="mp-cd-sep"/g)).toHaveLength(2)
    expect(html).not.toMatch(/\sstyle=|mp-tick|mp-fl/)
    // Marked for the script to turn its numbers with this stylesheet's flip.
    expect(html).toContain('data-mp-anim="flip"')
    const css = popupCss(doc([{ type: 'Countdown', props: { ...countdown, ...look } }]), 'modal')
    // On coloured tiles the flap and the halves wear the tile, and the halves stay put.
    expect(css).toContain('.mp-n-Countdown-1 .mp-fl{background:linear-gradient(#ffffff 50%,#ebebeb 50%)}.mp-n-Countdown-1 .mp-fl-nt,.mp-n-Countdown-1 .mp-fl-ob{animation:none}')
    expect(css).toContain('.mp-fl-ot{animation:mp-fl-fold .6s ease-in forwards}')
    // With no tile colour the halves come and go at the midpoint; with no animation, no mark.
    expect(popupCss(doc([{ type: 'Countdown', props: { ...countdown, ...look, background: '' } }]), 'modal')).not.toContain('.mp-n-Countdown-1 .mp-fl{')
    expect(render(doc([{ type: 'Countdown', props: { ...countdown, ...look, animate: 'none' } }]))).not.toContain('data-mp-anim')
    expect(render(doc([{ type: 'Countdown', props: { ...countdown, layout: 'units', animate: 'slide' } }]))).toContain('data-mp-anim="slide"')
    expect(css).toContain('.mp-n-Countdown-1 .mp-cd-d{background:linear-gradient(#ffffff 50%,#ebebeb 50%);border-radius:4px;box-shadow:0 2px 6px rgba(0,0,0,.28)}')
    expect(css).toContain("font-size:44px;font-family:'Brandon Grotesque', sans-serif;font-weight:900")
    expect(css).toContain('.mp-n-Countdown-1 .mp-cd-num{gap:3px}')
    expect(css).toContain('@media (max-width:480px){.mp-n-Countdown-1 .mp-cd-num,.mp-n-Countdown-1 .mp-cd-sep{font-size:33px}}')
  })

  it('apply a preset or a saved look from the countdown’s Preset, then clear it', () => {
    const looks = [{ id: 7, name: 'Holiday flip', settings: { layout: 'digits' as const, background: '#ffffff', color: '#c8102e', split: true, size: 999 } }]
    const config = popupConfig({ looks, defaults: { ...FALLBACK_DEFAULTS, background: '#ffffff' } })
    const resolve = config.components.Countdown.resolveData!
    const data = { props: { ...countdown, ...COUNTDOWN_STYLE_DEFAULTS, id: 'Countdown-1', preset: 'look:7' as const } }
    const fields = config.components.Countdown.fields as Record<string, { options?: { label: string; value: unknown }[] }>
    expect(fields.preset.options?.map((o) => o.label)).toContain('Saved: Holiday flip')
    // Not passed a save control, the editor offers none.
    expect(fields.saveLook).toBeUndefined()

    const applied = resolve(data as never, { changed: { preset: true }, trigger: 'replace' } as never) as { props: Record<string, unknown> }
    // The saved look, guarded (the size clamped), with the preset cleared.
    expect(applied.props).toMatchObject({ layout: 'digits', background: '#ffffff', color: '#c8102e', split: true, size: 96, preset: '' })
    // A preset on a white panel gets pale tiles, so they show.
    const tiles = resolve({ props: { ...data.props, preset: 'tiles' } } as never, { changed: { preset: true }, trigger: 'replace' } as never) as { props: Record<string, unknown> }
    expect(tiles.props.background).toBe('#f1f1ee')
    // A look deleted since leaves the countdown as it was.
    const gone = resolve({ props: { ...data.props, preset: 'look:8' } } as never, { changed: { preset: true }, trigger: 'replace' } as never) as { props: Record<string, unknown> }
    expect(gone.props).toMatchObject({ layout: 'boxes', preset: '' })
  })

  it('guard every look value', () => {
    const css = popupCss(
      doc([{ type: 'Countdown', props: { id: 'C', layout: 'digits"}', background: 'red;}*{x', split: 'yes', font: 'x;}body{display:none', weight: '9999', radius: 500, gap: -3, labelSize: 'huge' } }]),
      'modal',
    )
    expect(css.slice(BASE_CSS.length)).not.toMatch(/display:none|red|linear-gradient|digits/)
    // An unknown layout is the original boxes; a split with no tile colour is no split.
    expect(css).toContain('.mp-n-C{gap:0px}')
    expect(render(doc([{ type: 'Countdown', props: { id: 'C', layout: 'tiles', split: true } }]))).toContain('class="mp-countdown mp-cd-boxes mp-n-C"')
  })

  it('leave an unchosen or bad id empty, for the script to hide', () => {
    const html = render(doc([{ type: 'Countdown', props: { ...countdown, countdown: '4"><script>' } }, { type: 'Goal', props: { ...goal, goal: -1 } }]))
    expect(html).toContain('data-mp-countdown=""')
    expect(html).toContain('data-mp-goal=""')
    expect(html).not.toContain('<script')
  })
})
