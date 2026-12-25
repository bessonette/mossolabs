import { describe, expect, it } from 'vitest'
import { boardColumns, movedTask, toggledStatus, waitersOf, waitOptions } from './tasks'

const now = new Date('2027-03-10T12:00:00Z')
const cy = { id: 7, name: 'Cy' }
const todo = { id: 1, status: 'todo' as const, done: false, done_at: null, done_by: null }

describe('movedTask', () => {
  it('stamps a task moved into Done, and clears the stamp when it leaves', () => {
    const done = movedTask(todo, 'done', cy, now)
    expect(done).toEqual({ id: 1, status: 'done', done: true, done_at: now.toISOString(), done_by: cy })
    expect(movedTask(done, 'in_progress', cy, now)).toEqual({ id: 1, status: 'in_progress', done: false, done_at: null, done_by: null })
  })

  it('keeps the first stamp of a task already done', () => {
    const done = { ...todo, status: 'done' as const, done: true, done_at: '2027-03-01T09:00:00Z', done_by: { id: 2, name: 'Ana' } }
    expect(movedTask(done, 'done', cy, now)).toBe(done)
  })

  it('leaves a task already in that column alone', () => {
    expect(movedTask(todo, 'todo', cy, now)).toBe(todo)
  })
})

describe('toggledStatus', () => {
  it('ticks to Done, reopens to To do, and leaves an unfinished task where it is', () => {
    expect(toggledStatus({ status: 'in_progress' }, true)).toBe('done')
    expect(toggledStatus({ status: 'done' }, false)).toBe('todo')
    expect(toggledStatus({ status: 'in_progress' }, false)).toBe('in_progress')
  })
})

describe('boardColumns', () => {
  it('puts each task in its column, open ones in the order given, Done latest first', () => {
    const tasks = [
      { id: 1, status: 'todo' as const, done_at: null },
      { id: 2, status: 'done' as const, done_at: '2027-03-01T00:00:00Z' },
      { id: 3, status: 'in_progress' as const, done_at: null },
      { id: 4, status: 'todo' as const, done_at: null },
      { id: 5, status: 'done' as const, done_at: '2027-03-09T00:00:00Z' },
    ]
    expect(boardColumns(tasks).map((c) => [c.status, c.tasks.map((t) => t.id)])).toEqual([
      ['todo', [1, 4]],
      ['in_progress', [3]],
      ['done', [5, 2]],
    ])
  })
})

describe('waitOptions and waitersOf', () => {
  const t = (id: number, title: string, waits_on: number[] = [], done = false) => ({ id, title, done, waits_on })
  const project = {
    deliverables: [{ name: 'Welcome email', tasks: [t(1, 'Copy'), t(2, 'Design', [1]), t(3, 'Build', [2])] }],
    tasks: [t(4, 'Kickoff', [], true)],
  }

  it('lists every task under what it is for', () => {
    expect(waitOptions(project).map((o) => [o.id, o.group])).toEqual([
      [1, 'Welcome email'],
      [2, 'Welcome email'],
      [3, 'Welcome email'],
      [4, 'The project'],
    ])
  })

  it('finds what waits on a task, however far down', () => {
    const options = waitOptions(project)
    expect([...waitersOf(options, 1)].sort()).toEqual([2, 3])
    expect([...waitersOf(options, 3)]).toEqual([])
  })
})
