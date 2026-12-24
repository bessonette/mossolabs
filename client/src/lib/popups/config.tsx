import type { ComponentType } from 'react'
import type { Config, Field, Slot } from '@puckeditor/core'
import type { PopupKind } from '@/lib/api-client/types'
import { ALIGNS } from './css'
import { FALLBACK_DEFAULTS, type PopupDefaults } from './document'
import { COUNTDOWN_UNITS, type CountdownUnits } from '@/lib/embed/live'
import { COUNTDOWN_UNIT_LABELS } from '@/lib/live-elements'
import {
  CD_ANIMATION_LABELS,
  CD_ANIMATIONS,
  CD_LAYOUT_LABELS,
  CD_LAYOUTS,
  CD_LIMITS,
  CD_PRESET_LABELS,
  CD_PRESETS,
  COUNTDOWN_STYLE_DEFAULTS,
  countdownPreset,
  countdownStyle,
  type CountdownAnimation,
  type CountdownLayout,
  type CountdownPreset,
  type CountdownSeparator,
  type LookBrand,
  type SavedLook,
} from '@/lib/looks/countdown'
import { FIELD_COMPONENTS, FORM_EXTRAS, TEXT_KINDS, TEXT_KIND_LABELS } from './form-schema'
import { CheckView, EmailView, FormView, SelectView, TextInputView } from './forms'
import { CountdownView, GoalView } from './live'
import { GOAL_LIMITS, GOAL_LOOK_DEFAULTS, GOAL_SHAPE_LABELS, GOAL_SHAPES, goalLookProps, type GoalLook, type GoalSavedLook } from '@/lib/looks/goal'
import { DEFAULT_GOAL_TEXT } from './live-context'
import { href, idClass, imageSrc, oneOf, text } from './sanitize'

/**
 * The Puck config of a pop-up: its elements, their fields and their markup. The same config
 * draws the editor's canvas and (later) the published HTML, so what is built is what ships.
 *
 * Markup rules, for a page we do not control:
 * - classes only, never `style` (see css.ts); the look comes from popupCss();
 * - text is text (React escapes it); links and image addresses pass sanitize.ts;
 * - every element is `inline` (it takes Puck's drag ref itself) so the editor adds no wrapper
 *   the published pop-up does not have.
 * Data attributes the embed script reads: `data-mp-click` (a tracked click, by element id),
 * `data-mp-close`, the places of live elements (`data-mp-countdown`, `data-mp-goal`: live.tsx)
 * and the sign-up form (`data-mp-form`: forms.tsx).
 */

type Align = '' | (typeof ALIGNS)[number]

export type PopupProps = {
  Heading: { text: string; level: 'h1' | 'h2' | 'h3'; color: string; align: Align }
  Text: { text: string; size: number; color: string; align: Align }
  Button: { label: string; href: string; background: string; color: string; radius: number; align: Align; full: boolean }
  Image: { src: string; alt: string; width: number; align: Align; href: string }
  Spacer: { height: number }
  Columns: { left: Slot; right: Slot; gap: number; stack: boolean }
  Countdown: {
    countdown: number | null
    units: CountdownUnits
    labels: boolean
    dayLabel: string
    hourLabel: string
    minuteLabel: string
    secondLabel: string
    /** A preset, or a saved look (`look:{id}`); applied, it goes back to ''. */
    preset: '' | CountdownPreset | `look:${number}`
    /** The "Save this look" control: never set. */
    saveLook?: null
    align: Align
  } & CountdownLookProps
  Goal: {
    goal: number | null
    text: string
    position: 'above' | 'below'
    height: number
    barColor: string
    trackColor: string
    color: string
    radius: number
    align: Align
    /** A saved look (`look:{id}`); applied, it goes back to ''. */
    preset?: '' | `look:${number}`
    /** The "Save this look" control: never set. */
    saveLook?: null
  } & GoalLook
  Form: {
    fields: Slot
    layout: 'stacked' | 'inline'
    labels: 'above' | 'hidden'
    button: string
    buttonBackground: string
    buttonColor: string
    radius: number
    full: boolean
    fieldBackground: string
    fieldColor: string
    fieldBorder: string
    done: string
  }
  EmailField: { label: string; placeholder: string }
  TextField: { label: string; placeholder: string; required: boolean; kind: (typeof TEXT_KINDS)[number] }
  SelectField: { label: string; placeholder: string; options: string; required: boolean }
  CheckboxField: { label: string; required: boolean }
  ConsentField: { text: string; required: boolean }
}

/** A countdown's look, as props (lib/looks/countdown.ts). One saved before looks has none, and keeps its boxes (resolveData below). */
type CountdownLookProps = {
  layout: CountdownLayout
  font: string
  weight: number
  size: number
  color: string
  labelColor: string
  labelSize: number
  background: string
  split: boolean
  radius: number
  border: string
  shadow: boolean
  gap: number
  digitGap: number
  separator: CountdownSeparator
  animate: CountdownAnimation
}

export type PopupRootProps = {
  background: string
  color: string
  font: string
  headingFont: string
  width: number
  padding: number
  align: Exclude<Align, ''>
  close: boolean
}

/** The editor gives fields their controls; `kind` comes in as Puck metadata. */
export type PopupMetadata = { kind: PopupKind }

export interface PopupConfigOptions {
  /** Defaults for newly added elements (the brand's). */
  defaults?: PopupDefaults
  /** A colour control; the editor passes a picker. Without one it is a text field. */
  colorField?: (label: string) => Field<string>
  /** A font control (lib/popups/fonts.ts: bundled, the client's, or the site's by name); `empty` says what '' means. Without one it is a text field. */
  fontField?: (label: string, empty: string) => Field<string>
  /**
   * The editor's stylesheet for the canvas (lib/popups/editor-styles.tsx), passed in so the
   * config itself needs nothing of Puck's editor: the published render bundles only `Render`.
   */
  editorStyles?: ComponentType<{ kind: PopupKind }>
  /** Controls that pick one of the workspace's countdowns or goals; the editor passes them. Without, a number field. */
  countdownField?: (label: string) => Field<number | null>
  goalField?: (label: string) => Field<number | null>
  /** The client's saved countdown looks, offered with the presets. */
  looks?: readonly SavedLook[]
  /** The client's saved goal looks, offered in a goal's Look. */
  goalLooks?: readonly GoalSavedLook[]
  /** A control that saves the selected countdown's or goal's look; the editor passes it. Without, none. */
  saveLookField?: (label: string, kind: 'countdown' | 'goal') => Field<null | undefined>
}

const alignField = (label = 'Align', withInherit = true) =>
  ({
    type: 'select',
    label,
    options: [...(withInherit ? [{ label: 'Inherit', value: '' }] : []), ...ALIGNS.map((a) => ({ label: a[0].toUpperCase() + a.slice(1), value: a }))],
  }) as const

const yesNo = (label: string) => ({ type: 'radio', label, options: [{ label: 'Yes', value: true }, { label: 'No', value: false }] }) as const
const number = (label: string, min: number, max: number) => ({ type: 'number', label, min, max }) as const

const UNIT_OPTIONS: { label: string; value: CountdownUnits }[] = COUNTDOWN_UNITS.map((value) => ({ label: COUNTDOWN_UNIT_LABELS[value], value }))

export function popupConfig({ defaults = FALLBACK_DEFAULTS, colorField, fontField, editorStyles: EditorStyles, countdownField, goalField, looks = [], goalLooks = [], saveLookField }: PopupConfigOptions = {}): Config<{
  components: PopupProps
  root: PopupRootProps
}> {
  const colour = colorField ?? ((label: string) => ({ type: 'text', label, placeholder: '#16171A' }) as Field<string>)
  const fontPicker = fontField ?? ((label: string, empty: string) => ({ type: 'text', label, placeholder: empty }) as Field<string>)
  const pick = (label: string) => ({ type: 'number', label, min: 1 }) as Field<number | null>
  const countdownPicker = countdownField ?? pick
  const goalPicker = goalField ?? pick
  const brand: LookBrand = { accent: defaults.buttonBackground, text: defaults.color, surface: defaults.background }
  const lookOf = (preset: string) => {
    if (preset.startsWith('look:')) {
      const saved = looks.find((l) => `look:${l.id}` === preset)
      return saved ? countdownStyle(saved.settings) : null
    }
    return (CD_PRESETS as readonly string[]).includes(preset) ? countdownPreset(preset as CountdownPreset, brand) : null
  }

  return {
    categories: {
      content: { title: 'Content', components: ['Heading', 'Text', 'Button', 'Image'] },
      live: { title: 'Live data', components: ['Countdown', 'Goal'] },
      form: { title: 'Sign-up form', components: ['Form', ...FIELD_COMPONENTS] },
      layout: { title: 'Layout', components: ['Columns', 'Spacer'] },
    },
    root: {
      fields: {
        background: colour('Background'),
        color: colour('Text colour'),
        font: fontPicker('Font', "The site's own"),
        headingFont: fontPicker('Heading font', 'Same as the text'),
        width: number('Width (px, boxes only)', 240, 960),
        padding: number('Padding (px)', 0, 96),
        align: alignField('Align', false),
        close: yesNo('Close button'),
      },
      defaultProps: {
        background: defaults.background,
        color: defaults.color,
        font: defaults.font,
        headingFont: defaults.headingFont,
        width: 480,
        padding: 32,
        align: 'left',
        close: true,
      },
      render: ({ children, close, puck }) => {
        const kind = oneOf((puck.metadata as Partial<PopupMetadata>).kind, ['modal', 'slide_in', 'bar_top', 'bar_bottom', 'fullscreen'] as const, 'modal')
        return (
          <div className={`mp-popup mp-kind-${kind}`}>
            {puck.isEditing && EditorStyles && <EditorStyles kind={kind} />}
            <div className="mp-panel" role="dialog" aria-modal={kind === 'modal' || kind === 'fullscreen' ? true : undefined}>
              <div className="mp-body">{children}</div>
              {close !== false && (
                <button type="button" className="mp-close" data-mp-close="" aria-label="Close">
                  ×
                </button>
              )}
            </div>
          </div>
        )
      },
    },
    components: {
      Heading: {
        label: 'Heading',
        inline: true,
        fields: {
          text: { type: 'textarea', label: 'Text' },
          level: { type: 'select', label: 'Size', options: [{ label: 'Large', value: 'h1' }, { label: 'Medium', value: 'h2' }, { label: 'Small', value: 'h3' }] },
          color: colour('Colour'),
          align: alignField(),
        },
        defaultProps: { text: 'Heading', level: 'h2', color: '', align: '' },
        render: ({ id, text: t, level, puck }) => {
          const Tag = oneOf(level, ['h1', 'h2', 'h3'] as const, 'h2')
          return (
            <Tag ref={puck.dragRef} className={`mp-heading mp-${Tag} ${idClass(id)}`}>
              {text(t)}
            </Tag>
          )
        },
      },
      Text: {
        label: 'Text',
        inline: true,
        fields: { text: { type: 'textarea', label: 'Text' }, size: number('Size (px)', 10, 48), color: colour('Colour'), align: alignField() },
        defaultProps: { text: 'Some text.', size: 16, color: '', align: '' },
        render: ({ id, text: t, puck }) => (
          <p ref={puck.dragRef} className={`mp-text ${idClass(id)}`}>
            {text(t)}
          </p>
        ),
      },
      Button: {
        label: 'Button',
        inline: true,
        fields: {
          label: { type: 'text', label: 'Label' },
          href: { type: 'text', label: 'Link', placeholder: 'https://' },
          background: colour('Background'),
          color: colour('Text colour'),
          radius: number('Corner radius (px)', 0, 48),
          align: alignField(),
          full: yesNo('Full width'),
        },
        defaultProps: {
          label: 'Shop now',
          href: 'https://',
          background: defaults.buttonBackground,
          color: defaults.buttonColor,
          radius: defaults.buttonRadius,
          align: '',
          full: false,
        },
        render: ({ id, label, href: link, puck }) => (
          <div ref={puck.dragRef} className={`mp-button-wrap ${idClass(id)}-wrap`}>
            <a
              className={`mp-button ${idClass(id)}`}
              href={href(link)}
              data-mp-click={id}
              // In the editor a click selects; it never leaves the page.
              onClick={puck.isEditing ? (e) => e.preventDefault() : undefined}
            >
              {text(label) || 'Button'}
            </a>
          </div>
        ),
      },
      Image: {
        label: 'Image',
        inline: true,
        fields: {
          src: { type: 'text', label: 'Image address', placeholder: 'https://…' },
          alt: { type: 'text', label: 'Alt text' },
          width: number('Width (px, 0 = full)', 0, 960),
          align: alignField('Align', false),
          href: { type: 'text', label: 'Link (optional)', placeholder: 'https://' },
        },
        defaultProps: { src: '', alt: '', width: 0, align: 'left', href: '' },
        render: ({ id, src, alt, href: link, puck }) => {
          const url = imageSrc(src)
          const img = url ? (
            <img className={`mp-image ${idClass(id)}`} src={url} alt={text(alt)} />
          ) : (
            <span className="mp-image-empty">{puck.isEditing ? 'Add an https image address' : ''}</span>
          )
          const to = href(link)
          return (
            <div ref={puck.dragRef} className="mp-image-wrap">
              {to !== '#' ? (
                <a href={to} data-mp-click={id} onClick={puck.isEditing ? (e) => e.preventDefault() : undefined}>
                  {img}
                </a>
              ) : (
                img
              )}
            </div>
          )
        },
      },
      Spacer: {
        label: 'Spacer',
        inline: true,
        fields: { height: number('Height (px)', 0, 160) },
        defaultProps: { height: 16 },
        render: ({ id, puck }) => <div ref={puck.dragRef} className={`mp-spacer ${idClass(id)}`} aria-hidden />,
      },
      Columns: {
        label: 'Columns',
        inline: true,
        fields: {
          left: { type: 'slot', label: 'Left', disallow: ['Columns', ...FIELD_COMPONENTS] },
          right: { type: 'slot', label: 'Right', disallow: ['Columns', ...FIELD_COMPONENTS] },
          gap: number('Gap (px)', 0, 64),
          stack: yesNo('Stack on phones'),
        },
        defaultProps: { left: [], right: [], gap: 16, stack: true },
        render: ({ id, left: Left, right: Right, stack, puck }) => (
          <div ref={puck.dragRef} className={`mp-cols ${stack === false ? '' : 'mp-stack '}${idClass(id)}`}>
            <Left className="mp-col" />
            <Right className="mp-col" />
          </div>
        ),
      },
      Countdown: {
        label: 'Countdown',
        inline: true,
        fields: {
          countdown: countdownPicker('Countdown'),
          units: { type: 'select', label: 'Show', options: UNIT_OPTIONS },
          labels: yesNo('Labels'),
          dayLabel: { type: 'text', label: 'Days label' },
          hourLabel: { type: 'text', label: 'Hours label' },
          minuteLabel: { type: 'text', label: 'Minutes label' },
          secondLabel: { type: 'text', label: 'Seconds label' },
          preset: {
            type: 'select',
            label: 'Preset (sets the look below)',
            options: [
              { label: 'Choose a preset…', value: '' },
              ...CD_PRESETS.map((value) => ({ label: CD_PRESET_LABELS[value], value })),
              ...looks.map((l) => ({ label: `Saved: ${l.name}`, value: `look:${l.id}` as const })),
            ],
          },
          ...(saveLookField ? { saveLook: saveLookField('Save this look', 'countdown') } : {}),
          layout: { type: 'select', label: 'Layout', options: CD_LAYOUTS.map((value) => ({ label: CD_LAYOUT_LABELS[value], value })) },
          font: fontPicker('Number font', 'Inherit'),
          weight: { type: 'select', label: 'Number weight', options: [400, 500, 600, 700, 800, 900].map((w) => ({ label: String(w), value: w })) },
          size: number('Number size (px)', CD_LIMITS.size[0], CD_LIMITS.size[1]),
          color: colour('Number colour'),
          background: colour('Box or tile colour'),
          split: yesNo('Split tiles (flip clock)'),
          radius: number('Corner radius (px)', CD_LIMITS.radius[0], CD_LIMITS.radius[1]),
          border: colour('Border colour'),
          shadow: yesNo('Shadow'),
          gap: number('Space between units (px)', CD_LIMITS.gap[0], CD_LIMITS.gap[1]),
          digitGap: number('Space between digits (px)', CD_LIMITS.digitGap[0], CD_LIMITS.digitGap[1]),
          separator: { type: 'radio', label: 'Between units', options: [{ label: 'Space', value: 'none' }, { label: 'Colon', value: 'colon' }] },
          animate: { type: 'radio', label: 'Changing numbers', options: CD_ANIMATIONS.map((value) => ({ label: CD_ANIMATION_LABELS[value], value })) },
          labelSize: number('Label size (px)', CD_LIMITS.labelSize[0], CD_LIMITS.labelSize[1]),
          labelColor: colour('Label colour'),
          align: alignField(),
        },
        defaultProps: {
          countdown: null,
          units: 'dhms',
          labels: true,
          dayLabel: 'Days',
          hourLabel: 'Hours',
          minuteLabel: 'Minutes',
          secondLabel: 'Seconds',
          align: '',
          // The look and `preset` are left out on purpose (see resolveData): Puck would write
          // them into every countdown it loads. Hence the cast.
        } as PopupProps['Countdown'],
        // No look in defaultProps: Puck fills a loaded element's missing props from them, and a
        // countdown saved before looks must keep its boxes. Instead, here: a newly added countdown
        // starts on tiles in the brand's colour, one loaded without a look gets the original boxes
        // written out (so its controls show what it is), and choosing a preset writes that look.
        resolveData: (data, { changed, trigger }) => {
          // A look deleted since changes nothing, but the choice still clears.
          if (changed.preset && data.props.preset) return { ...data, props: { ...data.props, ...lookOf(data.props.preset), preset: '' } }
          if (data.props.layout !== undefined) return data
          if (trigger === 'insert') return { ...data, props: { ...data.props, ...countdownPreset('tiles', brand) } }
          return { ...data, props: { ...COUNTDOWN_STYLE_DEFAULTS, ...data.props } }
        },
        render: ({ id, puck, ...p }) => <CountdownView id={id} {...p} dragRef={puck.dragRef} editing={puck.isEditing} />,
      },
      Goal: {
        label: 'Goal',
        inline: true,
        fields: {
          goal: goalPicker('Goal'),
          ...(goalLooks.length
            ? {
                preset: {
                  type: 'select' as const,
                  label: 'Saved look (sets the look below)',
                  options: [{ label: 'Choose a saved look…', value: '' as const }, ...goalLooks.map((l) => ({ label: l.name, value: `look:${l.id}` as const }))],
                },
              }
            : {}),
          ...(saveLookField ? { saveLook: saveLookField('Save this look', 'goal') } : {}),
          shape: { type: 'select', label: 'Shape', options: GOAL_SHAPES.map((value) => ({ label: GOAL_SHAPE_LABELS[value], value })) },
          text: { type: 'text', label: 'Text ({current}, {target}, {percent}, {left}, {supporters})' },
          position: { type: 'radio', label: 'Text (bar and ring)', options: [{ label: 'Above', value: 'above' }, { label: 'Below', value: 'below' }] },
          supportersText: { type: 'text', label: 'Second line', placeholder: '{supporters} donors' },
          height: number('Thickness (px)', 4, 40),
          segments: number('Segments', ...GOAL_LIMITS.segments),
          length: number('Thermometer height (px)', ...GOAL_LIMITS.length),
          size: number('Ring width (px)', ...GOAL_LIMITS.size),
          milestones: yesNo('Milestones (not on a ring)'),
          animate: yesNo('Fill grows in as it shows'),
          barColor: colour('Bar colour'),
          trackColor: colour('Track colour'),
          color: colour('Text colour'),
          radius: number('Corner radius (px)', 0, 20),
          align: alignField(),
        },
        defaultProps: {
          goal: null,
          text: DEFAULT_GOAL_TEXT,
          position: 'below',
          height: 12,
          barColor: defaults.buttonBackground,
          trackColor: '',
          color: '',
          radius: 0,
          align: '',
          // The original bar: a goal saved before shapes loads as what it was (document.ts compares alike).
          ...GOAL_LOOK_DEFAULTS,
        },
        // Choosing a saved look copies it onto the element (a look deleted since changes nothing).
        resolveData: (data, { changed }) => {
          if (!changed.preset || !data.props.preset) return data
          const saved = goalLooks.find((l) => `look:${l.id}` === data.props.preset)
          return { ...data, props: { ...data.props, ...(saved ? goalLookProps(saved.settings) : {}), preset: '' } }
        },
        render: ({ id, goal, text: t, position, shape, milestones, supportersText, animate, puck }) => (
          <GoalView
            id={id}
            goal={goal}
            text={t}
            position={position}
            shape={shape}
            milestones={milestones}
            supportersText={supportersText}
            animate={animate}
            dragRef={puck.dragRef}
            editing={puck.isEditing}
          />
        ),
      },
      Form: {
        label: 'Form',
        inline: true,
        fields: {
          fields: { type: 'slot', label: 'Fields', allow: [...FIELD_COMPONENTS, ...FORM_EXTRAS] },
          layout: { type: 'radio', label: 'Layout', options: [{ label: 'Stacked', value: 'stacked' }, { label: 'One row', value: 'inline' }] },
          labels: { type: 'radio', label: 'Labels', options: [{ label: 'Above', value: 'above' }, { label: 'Hidden', value: 'hidden' }] },
          button: { type: 'text', label: 'Button' },
          buttonBackground: colour('Button background'),
          buttonColor: colour('Button text colour'),
          radius: number('Corner radius (px)', 0, 48),
          full: yesNo('Full-width button'),
          fieldBackground: colour('Field background'),
          fieldColor: colour('Field text colour'),
          fieldBorder: colour('Field border'),
          done: { type: 'textarea', label: 'Thank-you message' },
        },
        defaultProps: {
          fields: [
            // No id: Puck gives each inserted element its own.
            { type: 'EmailField', props: { label: 'Email', placeholder: 'you@example.com' } },
          ] as unknown as Slot,
          layout: 'stacked',
          labels: 'above',
          button: 'Sign up',
          buttonBackground: defaults.buttonBackground,
          buttonColor: defaults.buttonColor,
          radius: defaults.buttonRadius,
          full: true,
          fieldBackground: '',
          fieldColor: '',
          fieldBorder: '',
          done: 'Thanks. You are on the list.',
        },
        render: ({ id, fields: Fields, layout, labels, button, done, puck }) => (
          <FormView id={id} Fields={Fields} layout={layout} labels={labels} button={button} done={done} dragRef={puck.dragRef} editing={puck.isEditing} />
        ),
      },
      EmailField: {
        label: 'Email',
        inline: true,
        fields: { label: { type: 'text', label: 'Label' }, placeholder: { type: 'text', label: 'Placeholder' } },
        defaultProps: { label: 'Email', placeholder: 'you@example.com' },
        render: ({ id, label, placeholder, puck }) => <EmailView id={id} label={label} placeholder={placeholder} required dragRef={puck.dragRef} editing={puck.isEditing} />,
      },
      TextField: {
        label: 'Text field',
        inline: true,
        fields: {
          label: { type: 'text', label: 'Label' },
          placeholder: { type: 'text', label: 'Placeholder' },
          kind: { type: 'select', label: 'Asks for', options: TEXT_KINDS.map((value) => ({ label: TEXT_KIND_LABELS[value], value })) },
          required: yesNo('Required'),
        },
        defaultProps: { label: 'First name', placeholder: '', required: false, kind: 'given-name' },
        render: ({ id, label, placeholder, required, kind, puck }) => (
          <TextInputView id={id} label={label} placeholder={placeholder} required={required} kind={kind} dragRef={puck.dragRef} editing={puck.isEditing} />
        ),
      },
      SelectField: {
        label: 'Dropdown',
        inline: true,
        fields: {
          label: { type: 'text', label: 'Label' },
          options: { type: 'textarea', label: 'Options (one per line)' },
          placeholder: { type: 'text', label: 'Placeholder' },
          required: yesNo('Required'),
        },
        defaultProps: { label: 'Interested in', options: 'Coffee\nTea', placeholder: 'Choose…', required: false },
        render: ({ id, label, options, placeholder, required, puck }) => (
          <SelectView id={id} label={label} options={options} placeholder={placeholder} required={required} dragRef={puck.dragRef} editing={puck.isEditing} />
        ),
      },
      CheckboxField: {
        label: 'Checkbox',
        inline: true,
        fields: { label: { type: 'text', label: 'Label' }, required: yesNo('Required') },
        defaultProps: { label: 'Send me the monthly roundup', required: false },
        render: ({ id, label, required, puck }) => <CheckView id={id} label={label} required={required} dragRef={puck.dragRef} editing={puck.isEditing} />,
      },
      ConsentField: {
        label: 'Consent',
        inline: true,
        fields: { text: { type: 'textarea', label: 'Wording (stored with each sign-up)' }, required: yesNo('Required') },
        defaultProps: { text: 'I agree to receive emails. I can unsubscribe at any time.', required: true },
        render: ({ id, text: t, required, puck }) => <CheckView id={id} label={t} required={required} consent dragRef={puck.dragRef} editing={puck.isEditing} />,
      },
    },
  }
}

