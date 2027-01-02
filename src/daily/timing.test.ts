import { describe, expect, it } from 'vitest'
import { buildBrief, buildWeek, mergeDaily, sanitizeDaily, type DailyData, type Task } from './daily'
import { believableMinutes, elapsedMs, expectedMinutes, formatClock, learnedRatio } from './timing'

const TODAY = '2026-12-10'
const task = (id: string, part: Partial<Task> = {}): Task => ({
  id, title: id, area: 'work', minutes: 30, effort: 2, repeat: 'none', doneOn: [], createdOn: '2026-12-01', ...part,
})
const timed = (id: string, minutes: number, took: number, part: Partial<Task> = {}) =>
  task(id, { minutes, doneOn: ['2026-12-08'], took: { '2026-12-08': took }, ...part })
const log = (...tasks: Task[]): DailyData => ({ tasks, days: {} })

describe('learned time', () => {
  it('keeps the guess until there is enough to go on', () => {
    const data = log(timed('a', 30, 60), timed('b', 30, 60), task('new'))
    expect(learnedRatio(data, 'work')).toBeNull()
    expect(expectedMinutes(data, data.tasks[2])).toEqual({ minutes: 30, from: 'guess' })
  })

  it('uses the area once three tasks there were timed, without being pulled by one outlier', () => {
    const data = log(timed('a', 30, 45), timed('b', 20, 30), timed('c', 30, 300), task('new', { minutes: 40 }))
    expect(expectedMinutes(data, data.tasks[3])).toEqual({ minutes: 60, from: 'area' })
    expect(learnedRatio(data, 'home')).toBeNull()
  })

  it('falls back to everything after five, and to the task itself after two', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((id, i) => timed(id, 20, 40, { area: i < 2 ? 'home' : 'health' }))
    expect(expectedMinutes(log(...five), task('new'))).toEqual({ minutes: 60, from: 'all' })
    const walk = task('walk', { took: { '2026-12-01': 22, '2026-12-02': 24 } })
    expect(expectedMinutes(log(...five, walk), walk)).toEqual({ minutes: 25, from: 'task' })
  })

  it('plans with the learned time and counts what done tasks really took', () => {
    const history = [timed('a', 30, 60), timed('b', 30, 60), timed('c', 30, 60)]
    const data = { ...log(...history, task('x'), task('y')), days: { [TODAY]: { freeMinutes: 60 } } }
    expect(buildBrief(data, TODAY)).toMatchObject({ usedMinutes: 60, plan: [{}], later: [{}] })
    const long = { ...log(timed('z', 15, 55, { doneOn: [TODAY], took: { [TODAY]: 55 } }), task('x')), days: data.days }
    expect(buildBrief(long, TODAY).plan).toEqual([])
  })

  it('reports guesses against real time', () => {
    const week = buildWeek(log(timed('a', 30, 60), timed('b', 30, 45), timed('c', 20, 40)), TODAY)
    expect(week.timed).toEqual({ count: 3, planned: 80, actual: 145 })
    expect(week.minutes).toBe(145)
    expect(week.advice.join(' ')).toContain('work (2 times)')
  })
})

describe('timer', () => {
  it('counts through a pause and a reload', () => {
    expect(elapsedMs({ taskId: 'a', since: 1000, elapsedMs: 5000 }, 4000)).toBe(8000)
    expect(elapsedMs({ taskId: 'a', elapsedMs: 5000 }, 9_999_999)).toBe(5000)
    expect(formatClock(65_000)).toBe('01:05')
    expect(formatClock(3_725_000)).toBe('1:02:05')
  })

  it('ignores a timer that was left on', () => {
    expect(believableMinutes(20_000, 30)).toBe(1)
    expect(believableMinutes(90 * 60_000, 30)).toBe(90)
    expect(believableMinutes(9 * 3_600_000, 30)).toBeNull()
  })

  it('drops broken values and a timer without its task, and merges timings', () => {
    const clean = sanitizeDaily({
      tasks: [{ ...task('a'), took: { '2026-12-01': 20, bad: 5, '2026-12-02': -1, '2026-12-03': 'x' } }],
      days: {},
      timer: { taskId: 'gone', since: 1, elapsedMs: 0 },
    })
    expect(clean.tasks[0].took).toEqual({ '2026-12-01': 20 })
    expect(clean.timer).toBeUndefined()
    const merged = mergeDaily(clean, log(task('a', { took: { '2026-12-05': 9 } })))
    expect(merged.tasks[0].took).toEqual({ '2026-12-01': 20, '2026-12-05': 9 })
  })
})
