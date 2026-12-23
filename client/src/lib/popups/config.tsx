import type { ComponentType } from 'react'
import type { Config, Field, Slot } from '@puckeditor/core'
import type { PopupKind } from '@/lib/api-client/types'
import { ALIGNS } from './css'
import { FALLBACK_DEFAULTS, type PopupDefaults } from './document'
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
 * Data attributes the embed script reads: `data-mp-click` (a tracked click, by element id) and
 * `data-mp-close`.
 */

type Align = '' | (typeof ALIGNS)[number]

export type PopupProps = {
  Heading: { text: string; level: 'h1' | 'h2' | 'h3'; color: string; align: Align }
  Text: { text: string; size: number; color: string; align: Align }
  Button: { label: string; href: string; background: string; color: string; radius: number; align: Align; full: boolean }
  Image: { src: string; alt: string; width: number; align: Align; href: string }
  Spacer: { height: number }
  Columns: { left: Slot; right: Slot; gap: number; stack: boolean }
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
  /**
   * The editor's stylesheet for the canvas (lib/popups/editor-styles.tsx), passed in so the
   * config itself needs nothing of Puck's editor: the published render bundles only `Render`.
   */
  editorStyles?: ComponentType<{ kind: PopupKind }>
}

const alignField = (label = 'Align', withInherit = true) =>
  ({
    type: 'select',
    label,
    options: [...(withInherit ? [{ label: 'Inherit', value: '' }] : []), ...ALIGNS.map((a) => ({ label: a[0].toUpperCase() + a.slice(1), value: a }))],
  }) as const

const yesNo = (label: string) => ({ type: 'radio', label, options: [{ label: 'Yes', value: true }, { label: 'No', value: false }] }) as const
const number = (label: string, min: number, max: number) => ({ type: 'number', label, min, max }) as const

export function popupConfig({ defaults = FALLBACK_DEFAULTS, colorField, editorStyles: EditorStyles }: PopupConfigOptions = {}): Config<{
  components: PopupProps
  root: PopupRootProps
}> {
  const colour = colorField ?? ((label: string) => ({ type: 'text', label, placeholder: '#16171A' }) as Field<string>)

  return {
    categories: {
      content: { title: 'Content', components: ['Heading', 'Text', 'Button', 'Image'] },
      layout: { title: 'Layout', components: ['Columns', 'Spacer'] },
    },
    root: {
      fields: {
        background: colour('Background'),
        color: colour('Text colour'),
        font: { type: 'text', label: 'Font', placeholder: "The site's own" },
        headingFont: { type: 'text', label: 'Heading font', placeholder: 'Same as the text' },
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
          left: { type: 'slot', label: 'Left', disallow: ['Columns'] },
          right: { type: 'slot', label: 'Right', disallow: ['Columns'] },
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
    },
  }
}

