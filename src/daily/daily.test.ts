import { describe, expect, it } from 'vitest'
import {
  addDays,
  buildBrief,
  buildWeek,
  isOpen,
  mergeDaily,
  rankTasks,
  sanitizeDaily,
  toDateKey,
  type DailyData,
  type Task,
} from './daily'
import { parseCoverageBackupJson } from '../lib/coverageBackup'

const TODAY = '2026-03-10'

const task = (over: Partial<Task>): Task => ({
  id: over.title ?? 'x',
  title: 'x',
  area: 'home',
  minutes: 30,
  effort: 2,
  repeat: 'none',
  doneOn: [],
  createdOn: TODAY,
  ...over,
})

const titles = (data: DailyData) => rankTasks(data, TODAY).map((p) => p.task.title)

describe('dates', () => {
  it('use the local day and survive a clock change', () => {
    expect(toDateKey(new Date(2026, 2, 7, 23, 50))).toBe('2026-03-07')
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('repeating tasks', () => {
  it('come back after a day or a week, and single ones do not', () => {
    const done = { doneOn: ['2026-03-09'] }
    expect(isOpen(task({ ...done, repeat: 'daily' }), TODAY)).toBe(true)
    expect(isOpen(task({ doneOn: [TODAY], repeat: 'daily' }), TODAY)).toBe(false)
    expect(isOpen(task({ ...done, repeat: 'weekly' }), TODAY)).toBe(false)
    expect(isOpen(task({ doneOn: ['2026-03-03'], repeat: 'weekly' }), TODAY)).toBe(true)
    expect(isOpen(task(done), TODAY)).toBe(false)
  })
})

describe('ranking', () => {
  it('puts late work first, then today, then later', () => {
    const data = {
      tasks: [
        task({ title: 'no date' }),
        task({ title: 'soon', due: '2026-03-12' }),
        task({ title: 'today', due: TODAY }),
        task({ title: 'late', due: '2026-03-08' }),
      ],
      days: {},
    }
    expect(titles(data)).toEqual(['late', 'today', 'soon', 'no date'])
    expect(rankTasks(data, TODAY)[0].reasons).toContain('2 days late')
  })

  it('follows the energy of the day', () => {
    const tasks = [task({ title: 'hard', effort: 3 }), task({ title: 'easy', effort: 1 })]
    expect(titles({ tasks, days: { [TODAY]: { energy: 5 } } })[0]).toBe('hard')
    expect(titles({ tasks, days: { [TODAY]: { energy: 1 } } })[0]).toBe('easy')
  })

  it('leans to people, fun and health on a low day', () => {
    const tasks = [task({ title: 'bills', area: 'money' }), task({ title: 'friend', area: 'people' })]
    expect(titles({ tasks, days: { [TODAY]: { mood: 1 } } })[0]).toBe('friend')
  })
})

describe('the plan', () => {
  it('fills the free time and leaves the rest for later', () => {
    const data: DailyData = {
      tasks: [
        task({ title: 'big', minutes: 90, due: TODAY }),
        task({ title: 'a', minutes: 40 }),
        task({ title: 'b', minutes: 20 }),
        task({ title: 'c', minutes: 20 }),
      ],
      days: { [TODAY]: { freeMinutes: 60 } },
    }
    const brief = buildBrief(data, TODAY)
    expect(brief.usedMinutes).toBeLessThanOrEqual(60)
    expect(brief.later.map((p) => p.task.title)).toContain('big')
  })

  it('counts work already done today, and skips what is too hard', () => {
    const tasks = [
      task({ title: 'done', minutes: 50, doneOn: [TODAY] }),
      task({ title: 'next', minutes: 30 }),
    ]
    expect(buildBrief({ tasks, days: { [TODAY]: { freeMinutes: 60 } } }, TODAY).plan).toEqual([])
    const hard = { tasks: [task({ title: 'hard', effort: 3 })], days: { [TODAY]: { energy: 1 as const } } }
    expect(buildBrief(hard, TODAY).plan).toEqual([])
  })
})

describe('the weekly report', () => {
  const data: DailyData = {
    tasks: [
      task({ title: 'walk', area: 'health', minutes: 20, repeat: 'daily', doneOn: ['2026-03-01', '2026-03-05', '2026-03-06'] }),
      task({ title: 'tax', area: 'money', due: '2026-03-08' }),
    ],
    days: {
      '2026-03-02': { mood: 2 },
      '2026-03-05': { mood: 5, energy: 4, wentWell: 'Sun' },
      '2026-03-06': { mood: 4 },
      '2026-03-07': { mood: 2 },
      '2026-03-08': { mood: 3 },
    },
  }
  const week = buildWeek(data, TODAY)

  it('counts only its own seven days', () => {
    expect(week.from).toBe('2026-03-04')
    expect(week).toMatchObject({ doneCount: 2, minutes: 40, checkIns: 4, avgMood: 3.5, moodChange: 1.5 })
    expect(week.areas).toEqual([{ area: 'health', count: 2, minutes: 40 }])
    expect(week.notes).toHaveLength(1)
  })

  it('names late tasks, quiet areas and the mood pattern', () => {
    const advice = week.advice.join(' ')
    expect(advice).toContain('“tax” is past due')
    expect(advice).toContain('money')
    expect(advice).toContain('higher on days when you finished')
  })

  it('has no averages without data', () => {
    expect(buildWeek({ tasks: [], days: {} }, TODAY)).toMatchObject({ avgMood: null, moodChange: null, doneCount: 0 })
  })
})

describe('files', () => {
  it('drop broken parts', () => {
    const clean = sanitizeDaily({
      tasks: [{ id: 'a', title: ' Ok ', minutes: 'x', effort: 9, area: 'moon', doneOn: ['bad', TODAY] }, { title: 'no id' }, 4],
      days: { [TODAY]: { mood: 9, energy: 2 }, nope: {} },
    })
    expect(clean.tasks).toHaveLength(1)
    expect(clean.tasks[0]).toMatchObject({ title: 'Ok', minutes: 30, effort: 2, area: 'home', doneOn: [TODAY] })
    expect(clean.days).toEqual({ [TODAY]: { energy: 2 } })
    expect(sanitizeDaily('x')).toEqual({ tasks: [], days: {} })
  })

  it('join two logs without losing history', () => {
    const a = { tasks: [task({ id: '1', doneOn: ['2026-03-01'] })], days: { [TODAY]: { mood: 3 as const } } }
    const b = { tasks: [task({ id: '1', doneOn: ['2026-03-02'] }), task({ id: '2' })], days: { [TODAY]: { energy: 4 as const } } }
    const joined = mergeDaily(a, b)
    expect(joined.tasks[0].doneOn).toEqual(['2026-03-01', '2026-03-02'])
    expect(joined.tasks).toHaveLength(2)
    expect(joined.days[TODAY]).toEqual({ mood: 3, energy: 4 })
  })

  it('are accepted when they hold only a daily log', () => {
    const text = JSON.stringify({ overrides: {}, categoryMetrics: {}, daily: { tasks: [task({ id: '1' })], days: {} } })
    const parsed = parseCoverageBackupJson(text)
    expect(parsed.ok && parsed.data.daily?.tasks).toHaveLength(1)
  })
})
