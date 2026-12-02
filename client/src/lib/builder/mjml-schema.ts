import type { AttrSpec, ElementSpec } from '@codemirror/lang-xml'

/**
 * The standard MJML tags and their common attributes, for the code editor's completion
 * (`xml({ elements, attributes })`). Completion only: nothing here rejects other tags, so HTML
 * inside <mj-text> and attributes not listed still work.
 */

const PADDING = ['padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left']
const BOX = ['background-color', 'border', 'border-radius', ...PADDING]
const TEXT = ['color', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing', 'text-decoration', 'text-transform']
const ALIGN = { name: 'align', values: ['left', 'center', 'right'] }

const el = (name: string, attributes: (string | AttrSpec)[] = [], children?: string[]): ElementSpec => ({
  name,
  attributes,
  ...(children ? { children } : {}),
})

const BODY_LEVEL = ['mj-section', 'mj-wrapper', 'mj-hero', 'mj-include', 'mj-raw']
const COLUMN_LEVEL = ['mj-text', 'mj-button', 'mj-image', 'mj-divider', 'mj-spacer', 'mj-social', 'mj-navbar', 'mj-table', 'mj-accordion', 'mj-carousel', 'mj-include', 'mj-raw']

export const MJML_ELEMENTS: ElementSpec[] = [
  { name: 'mjml', top: true, children: ['mj-head', 'mj-body'], attributes: ['lang', 'dir'] },
  el('mj-head', [], ['mj-attributes', 'mj-breakpoint', 'mj-font', 'mj-preview', 'mj-style', 'mj-title', 'mj-include', 'mj-raw']),
  el('mj-body', ['width', 'background-color'], BODY_LEVEL),
  el('mj-attributes', [], ['mj-all', 'mj-class', ...COLUMN_LEVEL, 'mj-section', 'mj-column']),
  el('mj-all', ['font-family', ...PADDING]),
  el('mj-class', ['name', ...TEXT, ...BOX]),
  el('mj-breakpoint', ['width']),
  el('mj-font', ['name', 'href']),
  el('mj-preview'),
  el('mj-title'),
  el('mj-style', [{ name: 'inline', values: ['inline'] }]),
  el('mj-include', ['path']),
  el('mj-raw'),
  el('mj-wrapper', [...BOX, 'background-url', 'background-size', 'background-repeat', 'full-width', 'text-align'], ['mj-section', 'mj-include', 'mj-raw']),
  el('mj-section', [...BOX, 'background-url', 'background-size', 'background-repeat', { name: 'direction', values: ['ltr', 'rtl'] }, { name: 'full-width', values: ['full-width'] }, 'text-align'], ['mj-column', 'mj-group', 'mj-include', 'mj-raw']),
  el('mj-group', ['width', 'background-color', 'direction', 'vertical-align'], ['mj-column', 'mj-raw']),
  el('mj-column', [...BOX, 'width', 'inner-background-color', { name: 'vertical-align', values: ['top', 'middle', 'bottom'] }], COLUMN_LEVEL),
  el('mj-hero', ['mode', 'height', 'background-url', 'background-width', 'background-height', 'background-position', 'background-color', 'vertical-align', ...PADDING], COLUMN_LEVEL),
  el('mj-text', [...TEXT, ALIGN, 'container-background-color', 'height', ...PADDING]),
  el('mj-button', [...TEXT, ...BOX, ALIGN, 'href', 'target', 'rel', 'width', 'height', 'inner-padding', 'container-background-color', 'vertical-align']),
  el('mj-image', ['src', 'alt', 'href', 'target', 'title', 'width', 'height', ALIGN, 'border', 'border-radius', 'container-background-color', 'fluid-on-mobile', ...PADDING]),
  el('mj-divider', ['border-color', 'border-style', 'border-width', 'width', ALIGN, 'container-background-color', ...PADDING]),
  el('mj-spacer', ['height', 'container-background-color', ...PADDING]),
  el('mj-social', [ALIGN, { name: 'mode', values: ['horizontal', 'vertical'] }, 'icon-size', 'font-size', 'color', 'inner-padding', ...PADDING], ['mj-social-element']),
  el('mj-social-element', [{ name: 'name', values: ['facebook', 'x', 'instagram', 'linkedin', 'youtube', 'pinterest', 'github', 'web'] }, 'href', 'src', 'background-color', 'color', 'icon-size', 'alt']),
  el('mj-navbar', [ALIGN, 'hamburger', 'ico-color'], ['mj-navbar-link']),
  el('mj-navbar-link', ['href', 'target', ...TEXT, ...PADDING]),
  el('mj-table', [ALIGN, 'width', 'cellpadding', 'cellspacing', 'border', ...TEXT, ...PADDING]),
  el('mj-accordion', ['border', 'font-family', 'icon-position'], ['mj-accordion-element']),
  el('mj-accordion-element', ['background-color', 'border', 'font-family'], ['mj-accordion-title', 'mj-accordion-text']),
  el('mj-accordion-title', [...TEXT, 'background-color', ...PADDING]),
  el('mj-accordion-text', [...TEXT, 'background-color', ...PADDING]),
  el('mj-carousel', [ALIGN, 'thumbnails', 'border-radius'], ['mj-carousel-image']),
  el('mj-carousel-image', ['src', 'alt', 'href', 'title']),
]

/** Allowed on every MJML tag. The generated classes (h1, h2, h3, muted, surface, primary) come from the brand style. */
export const MJML_GLOBAL_ATTRIBUTES: AttrSpec[] = [
  { name: 'mj-class', global: true, values: ['h1', 'h2', 'h3', 'muted', 'surface', 'primary'] },
  { name: 'css-class', global: true },
]
