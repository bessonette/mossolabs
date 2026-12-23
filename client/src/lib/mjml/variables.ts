import { blockVariableRefs } from './assemble'
import { VARIABLE_NAME, variableRefs, type EmailVariable, type Variables } from './settings'

/**
 * Which variables an email asks for, and where. The Variables panel uses it to offer the ones
 * nothing sets yet (typically a block's `var(--cta-url)`) and to say which set ones go unused.
 */
export type VariableUse = {
  name: string
  /** Times the email's own MJML uses it. */
  inEmail: number
  /**
   * Slugs of the included blocks (directly or through other blocks) that use it and get no
   * value for it from their include (`<mj-include path="cta" cta-url="…" />` gives one).
   */
  blocks: string[]
  /** Every use carries its own fallback, `var(--name, …)`: unset, it still renders. */
  fallback: boolean
}

export function variableUses(mjml: string, blocks: readonly { slug: string; mjml: string }[] = []): VariableUse[] {
  const uses = new Map<string, VariableUse>()
  const note = (name: string, fallback: boolean, slug?: string) => {
    const use = uses.get(name) ?? { name, inEmail: 0, blocks: [], fallback: true }
    if (slug === undefined) use.inEmail++
    else if (!use.blocks.includes(slug)) use.blocks.push(slug)
    use.fallback &&= fallback
    uses.set(name, use)
  }
  for (const ref of variableRefs(mjml)) note(ref.name, ref.fallback)
  for (const ref of blockVariableRefs(mjml, new Map(blocks.map((b) => [b.slug, b.mjml])))) note(ref.name, ref.fallback, ref.slug)
  return [...uses.values()]
}

/** Used without a fallback, and set by neither the email nor the styles: what a warning is about. */
export function unsetVariables(uses: readonly VariableUse[], own: readonly EmailVariable[], styleVariables: Variables): VariableUse[] {
  const set = new Set(own.map((v) => v.name))
  return uses.filter((u) => !u.fallback && !set.has(u.name) && !Object.hasOwn(styleVariables, u.name))
}

/** As the API allows. */
export const MAX_EMAIL_VARIABLES = 50

/** What is wrong with a row before the API says so. */
export function variableProblem(v: EmailVariable, index: number, all: readonly EmailVariable[]): { name?: string; value?: string } {
  const out: { name?: string; value?: string } = {}
  if (v.name && !VARIABLE_NAME.test(v.name)) out.name = 'Lowercase letters, digits and hyphens, starting with a letter.'
  else if (v.name && all.findIndex((o) => o.name === v.name) !== index) out.name = 'This name is already set above.'
  else if (!v.name && v.value) out.name = 'Give it a name.'
  if (/[<>"]/.test(v.value)) out.value = 'A value cannot contain <, > or a double quote.'
  return out
}

/**
 * The variables a block takes: everything it (and the blocks it includes) uses that the
 * styles do not define. These are what an include can pass as parameters.
 */
export function blockParameters(block: string, blocks: readonly { slug: string; mjml: string }[], styleVariables: Variables): VariableUse[] {
  return variableUses(block, blocks).filter((u) => !Object.hasOwn(styleVariables, u.name))
}
