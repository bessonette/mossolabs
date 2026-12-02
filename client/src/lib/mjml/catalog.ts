import { getAttr, type ElementNode, type TreeNode } from './tree'

/**
 * What the visual builder knows about MJML: the elements it offers, where each may go, what
 * a new one starts as, and which attributes get a control. It is a curated subset. An element
 * or attribute that is not listed still works: it shows in the outline, can be moved and
 * deleted, and is edited in the code view.
 */

export type FieldType =
  | 'text' // free text
  | 'color' // a colour: brand variables first, then any value
  | 'size' // a length: 16px, 50%, a size variable
  | 'spacing' // padding: 1 to 4 lengths
  | 'url'
  | 'image' // an image: asset:name from the workspace, or a URL
  | 'align' // left | center | right
  | 'select'
  | 'class' // mj-class: the brand's classes
  | 'block' // a block slug (mj-include path)

export type Field = { name: string; label: string; type: FieldType; options?: readonly string[]; placeholder?: string }

export type ElementSpec = {
  tag: string
  label: string
  group: 'layout' | 'content'
  description: string
  /** What dropping a new one inserts. */
  snippet: string
  /** Parent tags it may sit in. */
  parents: readonly string[]
  fields: readonly Field[]
  /** Its inside is HTML edited as text (mj-text, mj-button, …). */
  content?: { label: string; multiline: boolean }
  /** Offered in the palette. Others (mj-social-element) are only added inside their parent. */
  palette: boolean
}

const BODY = ['mj-body', 'mj-wrapper'] as const
const COLUMN = ['mj-column', 'mj-hero'] as const

const align: Field = { name: 'align', label: 'Align', type: 'align' }
const padding: Field = { name: 'padding', label: 'Padding', type: 'spacing', placeholder: '10px 25px' }
const background: Field = { name: 'background-color', label: 'Background', type: 'color' }
const mjClass: Field = { name: 'mj-class', label: 'Brand class', type: 'class' }
const cssClass: Field = { name: 'css-class', label: 'CSS class', type: 'text' }
const text: Field[] = [
  { name: 'color', label: 'Colour', type: 'color' },
  { name: 'font-size', label: 'Size', type: 'size', placeholder: '16px' },
  { name: 'font-weight', label: 'Weight', type: 'select', options: ['400', '500', '600', '700'] },
  { name: 'line-height', label: 'Line height', type: 'text', placeholder: '1.5' },
]

export const ELEMENTS: readonly ElementSpec[] = [
  {
    tag: 'mj-section', label: 'Section', group: 'layout', palette: true, parents: BODY,
    description: 'A row. Holds columns.',
    snippet: '<mj-section>\n  <mj-column>\n  </mj-column>\n</mj-section>',
    fields: [mjClass, background, { name: 'background-url', label: 'Background image', type: 'image' }, padding,
      { name: 'full-width', label: 'Full width', type: 'select', options: ['full-width'] }, cssClass],
  },
  {
    tag: 'mj-column', label: 'Column', group: 'layout', palette: true, parents: ['mj-section', 'mj-group'],
    description: 'Columns share a section side by side and stack on a phone.',
    snippet: '<mj-column>\n</mj-column>',
    fields: [{ name: 'width', label: 'Width', type: 'size', placeholder: '50%' }, background, padding,
      { name: 'vertical-align', label: 'Vertical align', type: 'select', options: ['top', 'middle', 'bottom'] },
      { name: 'border-radius', label: 'Radius', type: 'size' }, cssClass],
  },
  {
    tag: 'mj-group', label: 'Group', group: 'layout', palette: true, parents: ['mj-section'],
    description: 'Columns inside a group stay side by side on a phone.',
    snippet: '<mj-group>\n  <mj-column>\n  </mj-column>\n  <mj-column>\n  </mj-column>\n</mj-group>',
    fields: [{ name: 'width', label: 'Width', type: 'size' }, background, cssClass],
  },
  {
    tag: 'mj-wrapper', label: 'Wrapper', group: 'layout', palette: true, parents: ['mj-body'],
    description: 'Wraps several sections in one background or border.',
    snippet: '<mj-wrapper>\n  <mj-section>\n    <mj-column>\n    </mj-column>\n  </mj-section>\n</mj-wrapper>',
    fields: [mjClass, background, { name: 'background-url', label: 'Background image', type: 'image' }, padding, cssClass],
  },
  {
    tag: 'mj-hero', label: 'Hero', group: 'layout', palette: true, parents: BODY,
    description: 'Content over a background image.',
    snippet: '<mj-hero background-color="var(--color-primary)" padding="48px 0">\n  <mj-text mj-class="h1" color="var(--color-on-primary)" align="center">A headline</mj-text>\n</mj-hero>',
    fields: [{ name: 'background-url', label: 'Background image', type: 'image' }, background,
      { name: 'height', label: 'Height', type: 'size' }, { name: 'background-position', label: 'Image position', type: 'text', placeholder: 'center center' },
      padding, cssClass],
  },
  {
    tag: 'mj-text', label: 'Text', group: 'content', palette: true, parents: COLUMN,
    description: 'A paragraph or a headline.',
    snippet: '<mj-text>Text</mj-text>',
    content: { label: 'Text (HTML allowed)', multiline: true },
    fields: [mjClass, align, ...text, padding, cssClass],
  },
  {
    tag: 'mj-image', label: 'Image', group: 'content', palette: true, parents: COLUMN,
    description: 'A picture, optionally linked.',
    snippet: '<mj-image src="" alt="" />',
    fields: [{ name: 'src', label: 'Image', type: 'image' }, { name: 'alt', label: 'Alt text', type: 'text' },
      { name: 'href', label: 'Link', type: 'url' }, { name: 'width', label: 'Width', type: 'size', placeholder: '600px' },
      align, { name: 'border-radius', label: 'Radius', type: 'size' }, padding, cssClass],
  },
  {
    tag: 'mj-button', label: 'Button', group: 'content', palette: true, parents: COLUMN,
    description: 'A call to action.',
    snippet: '<mj-button href="https://">Button</mj-button>',
    content: { label: 'Label', multiline: false },
    fields: [{ name: 'href', label: 'Link', type: 'url' }, mjClass, align, background,
      { name: 'color', label: 'Text colour', type: 'color' }, { name: 'border-radius', label: 'Radius', type: 'size' },
      { name: 'font-size', label: 'Size', type: 'size' }, { name: 'inner-padding', label: 'Inner padding', type: 'spacing', placeholder: '10px 25px' },
      padding, cssClass],
  },
  {
    tag: 'mj-divider', label: 'Divider', group: 'content', palette: true, parents: COLUMN,
    description: 'A horizontal line.',
    snippet: '<mj-divider />',
    fields: [{ name: 'border-color', label: 'Colour', type: 'color' }, { name: 'border-width', label: 'Thickness', type: 'size', placeholder: '1px' },
      { name: 'border-style', label: 'Style', type: 'select', options: ['solid', 'dashed', 'dotted'] },
      { name: 'width', label: 'Width', type: 'size', placeholder: '100%' }, padding],
  },
  {
    tag: 'mj-spacer', label: 'Spacer', group: 'content', palette: true, parents: COLUMN,
    description: 'Empty vertical space.',
    snippet: '<mj-spacer height="24px" />',
    fields: [{ name: 'height', label: 'Height', type: 'size', placeholder: '24px' }],
  },
  {
    tag: 'mj-social', label: 'Social links', group: 'content', palette: true, parents: COLUMN,
    description: 'A row of social network icons.',
    snippet: '<mj-social mode="horizontal" icon-size="24px">\n  <mj-social-element name="instagram" href="https://" />\n  <mj-social-element name="linkedin" href="https://" />\n</mj-social>',
    fields: [align, { name: 'mode', label: 'Layout', type: 'select', options: ['horizontal', 'vertical'] },
      { name: 'icon-size', label: 'Icon size', type: 'size', placeholder: '24px' }, padding],
  },
  {
    tag: 'mj-social-element', label: 'Social link', group: 'content', palette: false, parents: ['mj-social'],
    description: 'One network.',
    snippet: '<mj-social-element name="facebook" href="https://" />',
    content: { label: 'Label', multiline: false },
    fields: [{ name: 'name', label: 'Network', type: 'select', options: ['facebook', 'instagram', 'linkedin', 'x', 'youtube', 'pinterest', 'github', 'web'] },
      { name: 'href', label: 'Link', type: 'url' }, { name: 'src', label: 'Custom icon', type: 'image' }, background],
  },
  {
    tag: 'mj-raw', label: 'Raw HTML', group: 'content', palette: true, parents: ['mj-body', 'mj-wrapper', 'mj-section', 'mj-column', 'mj-hero'],
    description: 'HTML passed through untouched, or an ESP conditional.',
    snippet: '<mj-raw>\n</mj-raw>',
    content: { label: 'HTML', multiline: true },
    fields: [],
  },
  {
    tag: 'mj-include', label: 'Block', group: 'layout', palette: false,
    parents: ['mj-body', 'mj-wrapper', 'mj-section', 'mj-group', 'mj-column', 'mj-hero'],
    description: 'A reusable block of this workspace.',
    snippet: '<mj-include path="" />',
    fields: [{ name: 'path', label: 'Block', type: 'block' }],
  },
]

const BY_TAG = new Map(ELEMENTS.map((e) => [e.tag, e]))

export const specOf = (tag: string): ElementSpec | undefined => BY_TAG.get(tag)

/** The snippet that includes a block. */
export const includeSnippet = (slug: string) => `<mj-include path="${slug}" />`

/**
 * May `child` go directly inside `parent`? `null` is the top level of a block (a fragment),
 * where anything goes. Unknown tags are never refused: the builder does not police MJML it
 * does not know, the validator does. Raw nodes (comments, ESP tags) go anywhere.
 */
export function canContain(parent: string | null, child: string | null): boolean {
  if (parent === null || child === null) return true
  const spec = BY_TAG.get(child)
  const parentKnown = BY_TAG.has(parent) || parent === 'mj-body'
  if (!spec || !parentKnown) return !['mjml', 'mj-head'].includes(parent) || !spec
  return spec.parents.includes(parent)
}

/** Whether anything can be dropped inside this element at all. */
export function isContainer(node: TreeNode): node is ElementNode {
  if (node.kind !== 'element' || node.content) return false
  if (node.tag === 'mj-include') return false
  const known = BY_TAG.has(node.tag) || node.tag === 'mj-body'
  return known ? ELEMENTS.some((e) => e.parents.includes(node.tag)) : !node.selfClosing
}

const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
const clip = (s: string, n = 48) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

/** One line for the outline: what this node is, in the email's own words. */
export function describeNode(src: string, node: TreeNode): { label: string; detail: string } {
  if (node.kind === 'raw') {
    const raw = src.slice(node.start, node.end)
    return node.what === 'comment'
      ? { label: 'Comment', detail: clip(raw.replace(/^<!--\s*|\s*-->$/g, '')) }
      : { label: 'Text', detail: clip(raw.replace(/\s+/g, ' ')) }
  }
  const label = BY_TAG.get(node.tag)?.label ?? node.tag
  const inner = node.content ? plain(src.slice(node.content.start, node.content.end)) : ''
  const detail =
    node.tag === 'mj-include' ? (getAttr(node, 'path') ?? '')
    : node.tag === 'mj-image' ? (getAttr(node, 'src') ?? '').replace(/^asset:/, '').split('/').pop()!.split('?')[0]
    : node.tag === 'mj-social-element' ? (getAttr(node, 'name') ?? '')
    : node.tag === 'mj-column' ? (getAttr(node, 'width') ?? '')
    : node.tag === 'mj-spacer' ? (getAttr(node, 'height') ?? '')
    : inner || (getAttr(node, 'mj-class') ?? getAttr(node, 'css-class') ?? '')
  return { label, detail: clip(detail) }
}
