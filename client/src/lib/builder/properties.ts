import type { ElementSpec, Field } from '@/lib/mjml/catalog'
import type { Variables } from '@/lib/mjml/settings'
import type { ElementNode } from '@/lib/mjml/tree'

/** What the properties panel offers for a field: the brand's variables, classes, and how values read. */

/** The mj-classes every brand style generates (lib/mjml/assemble.ts, generateHead). */
export const BRAND_CLASSES = ['h1', 'h2', 'h3', 'muted', 'surface', 'primary'] as const

export type VariableOption = { name: string; value: string }

/** How MJML refers to a variable. */
export const varRef = (name: string) => `var(--${name})`

const COLOR_VALUE = /^\s*(#[0-9a-f]{3,8}|(rgb|hsl)a?\(.*\)|transparent)\s*$/i

/** The brand's colours (`color-*`), then custom variables whose value is a colour. */
export function colorVariables(vars: Variables): VariableOption[] {
  const named = Object.entries(vars).filter(([n]) => n.startsWith('color-'))
  const custom = Object.entries(vars).filter(([n, v]) => !n.startsWith('color-') && COLOR_VALUE.test(v))
  return [...named, ...custom].map(([name, value]) => ({ name, value }))
}

/** The length variables that suit a field: font sizes for a size, the gutter for padding, … */
export function lengthVariables(vars: Variables, field: Pick<Field, 'name' | 'type'>): VariableOption[] {
  const names = Object.keys(vars)
  const pick =
    field.type === 'spacing' ? ['gutter']
    : /font-size/.test(field.name) ? names.filter((n) => n.startsWith('size-'))
    : /radius/.test(field.name) ? ['button-radius']
    : /width/.test(field.name) ? ['width', 'gutter']
    : ['gutter', ...names.filter((n) => n.startsWith('size-'))]
  return pick.filter((n) => n in vars).map((name) => ({ name, value: vars[name] }))
}

/** An attribute value as a person reads it (the source keeps it escaped). */
export const readAttr = (value: string | undefined) =>
  (value ?? '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

/** The attributes this element has that its spec has no control for, in source order. */
export function otherAttributes(node: ElementNode, spec: ElementSpec | undefined): string[] {
  const known = new Set(spec?.fields.map((f) => f.name) ?? [])
  return [...new Set(node.attrs.map((a) => a.name))].filter((n) => !known.has(n))
}
