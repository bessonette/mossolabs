import { Fragment, useContext, useEffect, useState, type Ref } from 'react'
import { countdownStyle } from '@/lib/looks/countdown'
import { COUNTDOWN_UNITS, countdownEnd, countdownParts, goalMarks, goalText, pad, unitsOf, type CountdownUnit } from '@/lib/embed/live'
import { GOAL_SHAPES } from '@/lib/looks/goal'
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
  shape?: unknown
  milestones?: unknown
  supportersText?: unknown
  animate?: unknown
  dragRef?: Ref<HTMLDivElement> | null
  editing: boolean
}

/**
 * A goal: a bar (the original), a segmented bar, a thermometer or a ring. Published, it holds only
 * its place and its texts' templates: the embed script fills in the numbers, the fill
 * (`goalFillCss`) and the milestones (empty `data-mp-marks` / `data-mp-mark-labels` boxes). In the
 * editor the same comes from `LiveContext`. A goal saved before shapes renders as it always did.
 */
export function GoalView({ id, goal, text: template, position, shape: shapeProp, milestones, supportersText, animate, dragRef, editing }: GoalViewProps) {
  const live = useContext(LiveContext)
  const ref = liveId(goal)
  const g = ref !== null ? live?.goals.find((x) => x.id === ref) : undefined
  const shape = oneOf(shapeProp, GOAL_SHAPES, 'bar')
  const textLine = (tpl: string, cls: string) => {
    if (!tpl) return null
    const filled = g ? goalText(tpl, g) : ''
    return (
      <p className={cls} data-mp-goal-text={tpl} hidden={!!g && filled === ''}>
        {filled}
      </p>
    )
  }
  const line = textLine(text(template), 'mp-goal-text')
  const supporters = textLine(text(supportersText), 'mp-goal-text mp-goal-supporters')
  const above = oneOf(position, ['above', 'below'] as const, 'below') === 'above'

  const showMarks = milestones === true && shape !== 'ring'
  const marks = g && showMarks ? goalMarks(g) : []
  const markBox = showMarks ? (
    <div className="mp-goal-marks" data-mp-marks="">
      {marks.map((m, i) => (
        <span key={i} className={`mp-goal-mark mp-goal-mark-${i}${m.reached ? ' mp-reached' : ''}`} />
      ))}
    </div>
  ) : null
  const labelBox = showMarks ? (
    <div className="mp-goal-labels" data-mp-mark-labels="">
      {marks.map((m, i) =>
        m.label ? (
          <span key={i} className={`mp-goal-mlabel mp-goal-mark-${i}${m.reached ? ' mp-reached' : ''}`}>
            {m.label}
          </span>
        ) : null,
      )}
    </div>
  ) : null
  const track = (
    <div className="mp-goal-track">
      <div className="mp-goal-fill" />
      {markBox}
    </div>
  )
  const note = editing && !g && <span className="mp-editor-note">{ref === null ? 'Choose a goal in its settings' : 'This goal was deleted'}</span>
  const cls = `mp-goal${shape === 'bar' ? '' : ` mp-goal-${shape === 'thermometer' ? 'thermo' : shape}`}${animate === true ? ' mp-goal-anim' : ''} ${idClass(id)}`

  if (shape === 'thermometer') {
    return (
      <div ref={dragRef} className={cls} data-mp-goal={ref ?? ''}>
        <div className="mp-goal-tube">
          {track}
          <div className="mp-goal-bulb" />
        </div>
        {labelBox}
        <div className="mp-goal-side">
          {line}
          {supporters}
        </div>
        {note}
      </div>
    )
  }
  if (shape === 'ring') {
    return (
      <div ref={dragRef} className={cls} data-mp-goal={ref ?? ''}>
        {above && line}
        <div className="mp-goal-dial">
          <svg className="mp-goal-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
            <circle className="mp-goal-ring-track" cx="50" cy="50" r="42" pathLength={100} />
            <circle className="mp-goal-ring-fill" cx="50" cy="50" r="42" pathLength={100} />
          </svg>
          <p className="mp-goal-centre" data-mp-goal-text="{percent}">
            {g ? goalText('{percent}', g) : ''}
          </p>
        </div>
        {!above && line}
        {supporters}
        {note}
      </div>
    )
  }
  return (
    <div ref={dragRef} className={cls} data-mp-goal={ref ?? ''}>
      {above && line}
      {track}
      {labelBox}
      {!above && line}
      {supporters}
      {note}
    </div>
  )
}
