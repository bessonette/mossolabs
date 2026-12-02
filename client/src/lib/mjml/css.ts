/**
 * Split a stylesheet into the rules MJML can inline onto elements and the at-rules it
 * cannot (@media, @font-face, @import, …), which have to stay in a <style> tag.
 */
export function splitCss(css: string): { inline: string; rest: string } {
  const inline: string[] = []
  const rest: string[] = []
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '')
  let i = 0
  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i])) i++
    if (i >= src.length) break
    const start = i
    const at = src[i] === '@'
    let depth = 0
    for (; i < src.length; i++) {
      const c = src[i]
      if (c === '"' || c === "'") {
        const close = src.indexOf(c, i + 1)
        i = close === -1 ? src.length : close
      } else if (c === '{') depth++
      else if (c === '}') {
        depth--
        if (depth <= 0) { i++; break }
      } else if (c === ';' && depth === 0) { i++; break }
    }
    const rule = src.slice(start, i).trim()
    if (rule && rule !== '}') (at ? rest : inline).push(rule)
  }
  return { inline: inline.join('\n'), rest: rest.join('\n') }
}
