import { useContext, useEffect, useState, type Ref } from 'react'
import { COUNTDOWN_UNITS, countdownEnd, countdownParts, goalText, pad, unitsOf, type CountdownUnit } from '@/lib/embed/live'
import { LiveContext, liveId } from './live-context'
import { idClass, oneOf, text } from './sanitize'

/** The Countdown and Goal elements (live-context.ts says how their values arrive). */
export interface CountdownViewProps {
  id: string
  countdown: unknown
  units: unknown
  labels: unknown
  dayLabel: unknown
  hourLabel: unknown
  minuteLabel: unknown
  secondLabel: unknown
  dragRef?: Ref<HTMLDivElement> | null
  editing: boolean
}

/** Now, every second while `on`. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [on])
  return now
}

export function CountdownView({ id, countdown, units, labels, dayLabel, hourLabel, minuteLabel, secondLabel, dragRef, editing }: CountdownViewProps) {
  const live = useContext(LiveContext)
  const ref = liveId(countdown)
  const c = ref !== null ? live?.countdowns.find((x) => x.id === ref) : undefined
  // An evergreen countdown starts on its first view: in the editor, when the canvas opened.
  const [opened] = useState(() => Date.now())
  const now = useNow(Boolean(c))
  const end = c ? countdownEnd(c, opened) : null
  const left = end === null ? 0 : end - now
  const ended = Boolean(c) && left <= 0
  const shown = oneOf(units, COUNTDOWN_UNITS, 'dhms')
  const parts = countdownParts(left, shown)
  const label: Record<CountdownUnit, string> = { d: text(dayLabel), h: text(hourLabel), m: text(minuteLabel), s: text(secondLabel) }
  const endedText = ended && c?.after === 'text' ? text(c.ended_text) : ''

  return (
    <div ref={dragRef} className={`mp-countdown ${idClass(id)}`} data-mp-countdown={ref ?? ''} data-mp-units={shown}>
      {unitsOf(shown).map((u) => (
        <span key={u} className="mp-cd-unit" hidden={endedText !== '' || undefined}>
          <span className="mp-cd-num" data-mp-unit={u}>
            {pad(parts[u] ?? 0)}
          </span>
          {labels !== false && <span className="mp-cd-label">{label[u]}</span>}
        </span>
      ))}
      <span className="mp-cd-ended" hidden={endedText === '' || undefined}>
        {endedText}
      </span>
      {editing && (!c || (ended && (c.after === 'hide' || c.after === 'hide_popup'))) && (
        <span className="mp-editor-note">
          {!c ? (ref === null ? 'Choose a countdown in its settings' : 'This countdown was deleted') : c.after === 'hide' ? 'Ended: hidden on the site' : 'Ended: the pop-up no longer shows'}
        </span>
      )}
    </div>
  )
}

export interface GoalViewProps {
  id: string
  goal: unknown
  text: unknown
  position: unknown
  dragRef?: Ref<HTMLDivElement> | null
  editing: boolean
}

export function GoalView({ id, goal, text: template, position, dragRef, editing }: GoalViewProps) {
  const live = useContext(LiveContext)
  const ref = liveId(goal)
  const g = ref !== null ? live?.goals.find((x) => x.id === ref) : undefined
  const t = text(template)
  const line = t ? (
    <p className="mp-goal-text" data-mp-goal-text={t}>
      {g ? goalText(t, g) : ''}
    </p>
  ) : null
  const above = oneOf(position, ['above', 'below'] as const, 'below') === 'above'

  return (
    <div ref={dragRef} className={`mp-goal ${idClass(id)}`} data-mp-goal={ref ?? ''}>
      {above && line}
      <div className="mp-goal-track">
        <div className="mp-goal-fill" />
      </div>
      {!above && line}
      {editing && !g && <span className="mp-editor-note">{ref === null ? 'Choose a goal in its settings' : 'This goal was deleted'}</span>}
    </div>
  )
}
