/**
 * Undo/redo for an editor's source: a list of earlier (and undone) versions of the text. Rapid
 * changes with the same `key` (typing in one field) within `COALESCE_MS` are one step.
 */

export type History = {
  past: string[]
  future: string[]
  /** The key of the last change, and when it happened, for coalescing. */
  key: string | null
  at: number
}

export const HISTORY_LIMIT = 200
export const COALESCE_MS = 1000

export const emptyHistory: History = { past: [], future: [], key: null, at: 0 }

/** Note a change away from `before`. */
export function record(h: History, before: string, key: string | null, now: number): History {
  if (key !== null && key === h.key && now - h.at < COALESCE_MS && h.past.length > 0) return { ...h, future: [], at: now }
  return { past: [...h.past, before].slice(-HISTORY_LIMIT), future: [], key, at: now }
}

/** Step back from `current`: the version to show, or null when there is none. */
export function undo(h: History, current: string): { history: History; value: string } | null {
  if (!h.past.length) return null
  return {
    value: h.past[h.past.length - 1],
    history: { past: h.past.slice(0, -1), future: [current, ...h.future], key: null, at: 0 },
  }
}

export function redo(h: History, current: string): { history: History; value: string } | null {
  if (!h.future.length) return null
  return {
    value: h.future[0],
    history: { past: [...h.past, current], future: h.future.slice(1), key: null, at: 0 },
  }
}

/** An editor's source with its history, as one piece of state (for useReducer). */
export type SourceState = { value: string; history: History }

export type SourceAction =
  | { type: 'change'; value: string; key?: string | null; now: number }
  | { type: 'undo' }
  | { type: 'redo' }

export function sourceReducer(state: SourceState, action: SourceAction): SourceState {
  switch (action.type) {
    case 'change':
      if (action.value === state.value) return state
      return { value: action.value, history: record(state.history, state.value, action.key ?? null, action.now) }
    case 'undo':
    case 'redo': {
      const step = (action.type === 'undo' ? undo : redo)(state.history, state.value)
      return step ? { value: step.value, history: step.history } : state
    }
  }
}
