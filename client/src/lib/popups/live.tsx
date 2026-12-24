import { Fragment, useContext, useEffect, useState, type Ref } from 'react'
import { countdownStyle } from '@/lib/looks/countdown'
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
  layout?: unknown
  split?: unknown
  separator?: unknown
  animate?: unknown
  background?: unknown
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

/**
 * Each digit on a tile of its own (the `digits` layout). In the editor a changed digit is a new
 * element, so its animation runs; the published render carries no tick class, and on the site
 * the embed script adds one only when a digit changes (loader.ts `setDigits`).
 */
function Digits({ value, tick }: { value: string; tick: boolean }) {
  return (
    <>
      {[...value].map((ch, i) => (
        <span key={`${value.length - i}:${ch}`} className={tick ? 'mp-cd-d mp-tick-a' : 'mp-cd-d'}>
          {ch}
        </span>
      ))}
    </>
  )
}

export function CountdownView({ id, countdown, units, labels, dayLabel, hourLabel, minuteLabel, secondLabel, dragRef, editing, ...look }: CountdownViewProps) {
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
  const style = countdownStyle(look)
  const digits = style.layout === 'digits'
  const split = style.split && style.background !== '' && (digits || style.layout === 'units')
  const classes = [
    'mp-countdown',
    `mp-cd-${style.layout}`,
    split && 'mp-cd-split',
    style.animate !== 'none' && `mp-cd-anim-${style.animate}`,
    idClass(id),
  ].filter(Boolean)
  const hideUnits = endedText !== '' || undefined

  return (
    <div ref={dragRef} className={classes.join(' ')} data-mp-countdown={ref ?? ''} data-mp-units={shown}>
      {unitsOf(shown).map((u, i) => (
        <Fragment key={u}>
          {i > 0 && style.separator === 'colon' && (
            <span className="mp-cd-sep" aria-hidden="true" hidden={hideUnits}>
              :
            </span>
          )}
          <span className="mp-cd-unit" hidden={hideUnits}>
            {digits ? (
              <span className="mp-cd-num" data-mp-unit={u} data-mp-digits="">
                <Digits value={pad(parts[u] ?? 0)} tick={Boolean(c)} />
              </span>
            ) : (
              <span className="mp-cd-num" data-mp-unit={u}>
                {pad(parts[u] ?? 0)}
              </span>
            )}
            {labels !== false && <span className="mp-cd-label">{label[u]}</span>}
          </span>
        </Fragment>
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
