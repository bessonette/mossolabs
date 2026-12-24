import { useContext } from 'react'
import { createUsePuck } from '@puckeditor/core'
import type { PopupKind } from '@/lib/api-client/types'
import { goalFillCss, goalMarks, goalMarksCss } from '@/lib/embed/live'
import { popupCss } from './css'
import { nodes, type PopupDocument } from './document'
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
  return <style>{`${STAND_IN_PAGE}\n${popupCss(data, kind)}\n${goalFills(data, live)}`}</style>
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
