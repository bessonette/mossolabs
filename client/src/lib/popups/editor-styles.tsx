import { useContext, useEffect, useMemo, useRef } from 'react'
import { createUsePuck } from '@puckeditor/core'
import type { PopupKind } from '@/lib/api-client/types'
import { goalFillCss, goalMarks, goalMarksCss } from '@/lib/embed/live'
import { popupCss } from './css'
import { nodes, type PopupDocument } from './document'
import { fontsUsed, fontUrl, siteFonts } from './fonts'
import { FontsContext } from './fonts-context'
import { LiveContext, liveId, type LiveData } from './live-context'
import { idClass } from './sanitize'

/** Puck's typed hook, for the editor's stylesheet. */
const usePopup = createUsePuck()

/**
 * The canvas stands in for a client's page: a plain sans-serif (an empty Font means "the site's
 * own"), a pale background with a few grey lines of "content" behind the pop-up. Editor only.
 */
const STAND_IN_PAGE = [
  'html,body{margin:0;min-height:100%}',
  'body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#16171a;background:#ecece7}',
  'body::before{content:"";position:fixed;inset:48px 10%;background:repeating-linear-gradient(#d9d9d3 0 14px,transparent 14px 36px);opacity:.7}',
].join('\n')

/** The editor's stylesheet for the whole pop-up as it is now (published pop-ups get theirs from popupCss() too). */
export function EditorStyles({ kind }: { kind: PopupKind }) {
  const data = usePopup((s) => s.appState.data)
  const live = useContext(LiveContext)
  const ref = useCanvasFonts(data)
  return <style ref={ref}>{`${STAND_IN_PAGE}\n${popupCss(data, kind)}\n${goalFills(data, live)}`}</style>
}

/** Each family of ours is one file, so it answers every weight: no faked bold (the embed script does the same). */
const ONE_FACE = '100 900'

/**
 * Loads the fonts of ours the pop-up names into the canvas's document (the iframe the style sits
 * in), as the embed script does on a site: each once, through the FontFace API.
 */
function useCanvasFonts(doc: PopupDocument) {
  const ref = useRef<HTMLStyleElement>(null)
  const fonts = useContext(FontsContext)
  const families = fontsUsed(doc).join('|')
  const wanted = useMemo(() => (fonts && families ? siteFonts(families.split('|'), fonts.origin, fonts.uploads) : []), [fonts, families])
  useEffect(() => {
    const canvas = ref.current?.ownerDocument
    const win = canvas?.defaultView as (Window & typeof globalThis) | null | undefined
    if (!canvas?.fonts || !win?.FontFace) return
    const have = new Set([...canvas.fonts].map((f) => f.family.replace(/^"|"$/g, '')))
    for (const f of wanted) {
      const url = fontUrl(f.url)
      if (!url || have.has(f.family)) continue
      const face = new win.FontFace(f.family, `url("${url}")`, { weight: ONE_FACE, display: 'swap' })
      canvas.fonts.add(face)
      face.load().catch(() => undefined)
    }
  }, [wanted])
  return ref
}

/** Each Goal's fill and milestones as its goal stands now (on the site the embed script adds the same rules). */
function goalFills(doc: PopupDocument, live: LiveData | null): string {
  const rules: string[] = []
  for (const n of nodes(doc.content ?? [])) {
    if (n.type !== 'Goal') continue
    const goal = live?.goals.find((g) => g.id === liveId(n.props.goal))
    if (!goal) continue
    const cls = idClass(n.props.id)
    rules.push(...goalFillCss(cls, goal))
    if (n.props.milestones === true) rules.push(...goalMarksCss(cls, goalMarks(goal), n.props.shape === 'thermometer'))
  }
  return rules.join('\n')
}
