/**
 * The daily loop: tasks, check-ins, the ranking behind "do this next", and the
 * weekly report. Plain functions over plain data, so all of it can be tested.
 */

import { MAX_TOOK, expectedMinutes, learnedRatio, minutesOn, roundRatio, timings, type Expected, type Timer } from './timing'

export const AREAS = [
  { id: 'health', label: 'Health' },
  { id: 'home', label: 'Home' },
  { id: 'people', label: 'People' },
  { id: 'work', label: 'Work' },
  { id: 'money', label: 'Money' },
  { id: 'learning', label: 'Learning' },
  { id: 'fun', label: 'Fun' },
  { id: 'spirit', label: 'Spirit' },
] as const

export type AreaId = (typeof AREAS)[number]['id']
export type Repeat = 'none' | 'daily' | 'weekly'
export type Level = 1 | 2 | 3 | 4 | 5

export interface Task {
  id: string
  title: string
  area: AreaId
  minutes: number
  /** 1 can be done tired, 3 needs a clear head. */
  effort: 1 | 2 | 3
  due?: string
  repeat: Repeat
  /** Local dates (YYYY-MM-DD) on which it was done, oldest first. */
  doneOn: string[]
  /** Real minutes, by the date it was done. */
  took?: Record<string, number>
  createdOn: string
}

export interface DayEntry {
  energy?: Level
  mood?: Level
  freeMinutes?: number
  wentWell?: string
  toChange?: string
}

export interface DailyData {
  tasks: Task[]
  days: Record<string, DayEntry>
  timer?: Timer
}

export const EMPTY_DAILY: DailyData = { tasks: [], days: {} }

const AREA_IDS = new Set<string>(AREAS.map((a) => a.id))
const DATE = /^\d{4}-\d{2}-\d{2}$/

export const areaLabel = (id: AreaId) => AREAS.find((a) => a.id === id)?.label ?? id

/** The date where the person is, not in UTC. */
export function toDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const atNoon = (key: string) => new Date(`${key}T12:00:00`)

export function addDays(key: string, days: number): string {
  const d = atNoon(key)
  d.setDate(d.getDate() + days)
  return toDateKey(d)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((atNoon(to).getTime() - atNoon(from).getTime()) / 86_400_000)
}

export function isOpen(task: Task, today: string): boolean {
  const last = task.doneOn.at(-1)
  if (!last) return true
  if (task.repeat === 'daily') return last < today
  if (task.repeat === 'weekly') return daysBetween(last, today) >= 7
  return false
}

export type Pick = { task: Task; score: number; reasons: string[]; expected: Expected }

/** Orders the open tasks for the energy, mood and time the person has today. */
export function rankTasks(data: DailyData, today: string): Pick[] {
  const { energy = 3, mood = 3 } = data.days[today] ?? {}
  const lastByArea = lastDoneByArea(data)

  return data.tasks
    .filter((task) => isOpen(task, today))
    .map((task) => {
      let score = 0
      const reasons: string[] = []

      if (task.due) {
        const left = daysBetween(today, task.due)
        if (left < 0) {
          score += 60
          reasons.push(left === -1 ? 'was due yesterday' : `${-left} days late`)
        } else if (left === 0) {
          score += 50
          reasons.push('due today')
        } else if (left <= 3) {
          score += 30 - left * 5
          reasons.push(left === 1 ? 'due tomorrow' : `due in ${left} days`)
        }
      }

      const needed = task.effort * 2 - 1
      if (needed > energy + 1) {
        score -= 20
        reasons.push('hard for your energy today')
      } else if (task.effort === 3 && energy >= 4) {
        score += 15
        reasons.push('you have the energy for it')
      } else if (task.effort === 1 && energy <= 2) {
        score += 15
        reasons.push('easy enough for a low day')
      }

      if (mood <= 2 && (task.area === 'fun' || task.area === 'people' || task.area === 'health')) {
        score += 12
        reasons.push('may lift your mood')
      }

      const last = lastByArea.get(task.area)
      const quiet = last ? daysBetween(last, today) : null
      if (quiet !== null && quiet >= 7) {
        score += Math.min(20, quiet)
        reasons.push(`nothing done for ${areaLabel(task.area).toLowerCase()} in ${quiet} days`)
      }

      if (task.repeat === 'daily') score += 8
      const waiting = daysBetween(task.createdOn, today)
      if (task.repeat === 'none' && waiting >= 14) {
        score += 8
        reasons.push(`waiting ${waiting} days`)
      }
      return { task, score, reasons, expected: expectedMinutes(data, task) }
    })
    .sort((a, b) => b.score - a.score || a.expected.minutes - b.expected.minutes)
}

export type Brief = { plan: Pick[]; later: Pick[]; usedMinutes: number; freeMinutes: number }

/** Fills the free time from the top of the ranking. What does not fit waits. */
export function buildBrief(data: DailyData, today: string): Brief {
  const freeMinutes = data.days[today]?.freeMinutes ?? 60
  const plan: Pick[] = []
  const later: Pick[] = []
  const doneMinutes = doneOnDay(data, today).reduce((sum, t) => sum + minutesOn(t, today), 0)
  let usedMinutes = 0
  for (const pick of rankTasks(data, today)) {
    const isTooHard = pick.reasons.includes('hard for your energy today') && pick.score < 30
    if (!isTooHard && doneMinutes + usedMinutes + pick.expected.minutes <= freeMinutes) {
      plan.push(pick)
      usedMinutes += pick.expected.minutes
    } else later.push(pick)
  }
  return { plan, later, usedMinutes, freeMinutes }
}

export const doneOnDay = (data: DailyData, day: string) =>
  data.tasks.filter((t) => t.doneOn.includes(day))

function lastDoneByArea(data: DailyData): Map<AreaId, string> {
  const last = new Map<AreaId, string>()
  for (const task of data.tasks) {
    const day = task.doneOn.at(-1)
    if (day && day > (last.get(task.area) ?? '')) last.set(task.area, day)
  }
  return last
}

export interface WeekReport {
  from: string
  to: string
  days: { date: string; energy?: Level; mood?: Level; done: number }[]
  checkIns: number
  avgEnergy: number | null
  avgMood: number | null
  moodChange: number | null
  doneCount: number
  minutes: number
  areas: { area: AreaId; minutes: number; count: number }[]
  notes: { date: string; wentWell?: string; toChange?: string }[]
  /** Timed tasks only: what was guessed and what it took. */
  timed: { count: number; planned: number; actual: number }
  advice: string[]
}

const average = (values: number[]) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null

/** The seven days that end on `to`. */
export function buildWeek(data: DailyData, to: string): WeekReport {
  const range = (end: string) => Array.from({ length: 7 }, (_, i) => addDays(end, i - 6))
  const dates = range(to)
  const levels = (keys: string[], field: 'energy' | 'mood') =>
    keys.map((k) => data.days[k]?.[field]).filter((v): v is Level => v !== undefined)

  const days = dates.map((date) => ({
    date,
    energy: data.days[date]?.energy,
    mood: data.days[date]?.mood,
    done: doneOnDay(data, date).length,
  }))
  const areas = AREAS.map(({ id }) => {
    const done = data.tasks
      .filter((t) => t.area === id)
      .flatMap((t) => t.doneOn.filter((d) => dates.includes(d)).map((d) => minutesOn(t, d)))
    return { area: id, count: done.length, minutes: done.reduce((a, b) => a + b, 0) }
  })
    .filter((a) => a.count > 0)
    .sort((a, b) => b.minutes - a.minutes)

  const avgMood = average(levels(dates, 'mood'))
  const before = average(levels(range(addDays(to, -7)), 'mood'))
  const timed = timings(data).filter((t) => dates.includes(t.date))
  const report: Omit<WeekReport, 'advice'> = {
    from: dates[0],
    to,
    days,
    checkIns: dates.filter((d) => data.days[d]?.mood !== undefined || data.days[d]?.energy !== undefined).length,
    avgEnergy: average(levels(dates, 'energy')),
    avgMood,
    moodChange: avgMood !== null && before !== null ? Math.round((avgMood - before) * 10) / 10 : null,
    doneCount: areas.reduce((sum, a) => sum + a.count, 0),
    minutes: areas.reduce((sum, a) => sum + a.minutes, 0),
    areas,
    timed: {
      count: timed.length,
      planned: timed.reduce((sum, t) => sum + t.task.minutes, 0),
      actual: timed.reduce((sum, t) => sum + t.minutes, 0),
    },
    notes: dates
      .map((date) => ({ date, wentWell: data.days[date]?.wentWell, toChange: data.days[date]?.toChange }))
      .filter((n) => n.wentWell?.trim() || n.toChange?.trim()),
  }
  return { ...report, advice: advise(data, report) }
}

function advise(data: DailyData, week: Omit<WeekReport, 'advice'>): string[] {
  const advice: string[] = []
  const late = data.tasks.filter((t) => t.due && t.due < week.to && isOpen(t, week.to))
  if (late.length) {
    advice.push(
      `${late.length === 1 ? `“${late[0].title}” is` : `${late.length} tasks are`} past due. Do it, give it a new date, or delete it.`,
    )
  }

  const offAreas = AREAS.map(({ id }) => ({ id, learned: learnedRatio(data, id) })).filter(
    ({ learned }) => learned?.from === 'area' && learned.ratio >= 1.25,
  )
  if (week.timed.count && offAreas.length) {
    const list = offAreas.map(({ id, learned }) => `${areaLabel(id).toLowerCase()} (${roundRatio(learned!.ratio)} times)`)
    advice.push(`These take longer than you guess: ${list.join(', ')}. Your plan now allows for it.`)
  }

  const active = new Set(week.areas.map((a) => a.area))
  const quiet = [...new Set(data.tasks.filter((t) => isOpen(t, week.to)).map((t) => t.area))].filter(
    (a) => !active.has(a),
  )
  if (quiet.length && week.doneCount > 0 && week.checkIns >= 3) {
    advice.push(`Nothing got done for ${quiet.map((a) => areaLabel(a).toLowerCase()).join(', ')}. Pick one small task there.`)
  }

  const rated = week.days.filter((d) => d.mood !== undefined)
  const busy = average(rated.filter((d) => d.done > 0).map((d) => d.mood!))
  const idle = average(rated.filter((d) => d.done === 0).map((d) => d.mood!))
  if (rated.length >= 4 && busy !== null && idle !== null && Math.abs(busy - idle) >= 0.5) {
    advice.push(
      busy > idle
        ? 'Your mood was higher on days when you finished something. That is a pattern in a few days, not proof.'
        : 'Your mood was lower on days when you finished something. The plan may be too full.',
    )
  }
  if (week.checkIns < 4) {
    advice.push(`You checked in on ${week.checkIns} of 7 days. More check-ins make this report more useful.`)
  }
  return advice
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const level = (v: unknown): Level | undefined =>
  [1, 2, 3, 4, 5].includes(v as number) ? (v as Level) : undefined
export const clampMinutes = (n: number, max = 480) =>
  Number.isFinite(n) ? Math.max(5, Math.min(max, Math.round(n))) : 30

const tookOf = (raw: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(isRecord(raw) ? raw : {})
      .filter(([day, m]) => DATE.test(day) && typeof m === 'number' && m >= 1 && m <= MAX_TOOK)
      .map(([day, m]) => [day, Math.round(m as number)]),
  )

function timerOf(raw: unknown, tasks: Task[]): Timer | undefined {
  if (!isRecord(raw) || !tasks.some((t) => t.id === raw.taskId)) return undefined
  const elapsed = Number(raw.elapsedMs)
  return {
    taskId: raw.taskId as string,
    elapsedMs: Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0,
    ...(typeof raw.since === 'number' && Number.isFinite(raw.since) && { since: raw.since }),
  }
}

/** Keeps only well-formed parts, so an old or edited file cannot break the app. */
export function sanitizeDaily(raw: unknown): DailyData {
  if (!isRecord(raw)) return EMPTY_DAILY
  const tasks = (Array.isArray(raw.tasks) ? raw.tasks : [])
    .filter(isRecord)
    .filter((t) => text(t.id, 60) && text(t.title, 120))
    .map(
      (t): Task => ({
        id: text(t.id, 60),
        title: text(t.title, 120),
        area: AREA_IDS.has(t.area as string) ? (t.area as AreaId) : 'home',
        minutes: clampMinutes(Number(t.minutes)),
        effort: [1, 2, 3].includes(t.effort as number) ? (t.effort as Task['effort']) : 2,
        repeat: t.repeat === 'daily' || t.repeat === 'weekly' ? t.repeat : 'none',
        doneOn: (Array.isArray(t.doneOn) ? t.doneOn : [])
          .filter((d): d is string => typeof d === 'string' && DATE.test(d))
          .sort(),
        ...(Object.keys(tookOf(t.took)).length && { took: tookOf(t.took) }),
        createdOn: DATE.test(String(t.createdOn)) ? String(t.createdOn) : toDateKey(new Date()),
        ...(DATE.test(String(t.due)) && { due: String(t.due) }),
      }),
    )
  const days: DailyData['days'] = {}
  for (const [key, value] of Object.entries(isRecord(raw.days) ? raw.days : {})) {
    if (!DATE.test(key) || !isRecord(value)) continue
    const free = Number(value.freeMinutes)
    days[key] = {
      ...(level(value.energy) && { energy: level(value.energy) }),
      ...(level(value.mood) && { mood: level(value.mood) }),
      ...(value.freeMinutes !== undefined && Number.isFinite(free) && {
        freeMinutes: Math.max(0, Math.min(960, Math.round(free))),
      }),
      ...(text(value.wentWell, 500) && { wentWell: text(value.wentWell, 500) }),
      ...(text(value.toChange, 500) && { toChange: text(value.toChange, 500) }),
    }
  }
  const timer = timerOf(raw.timer, tasks)
  return { tasks, days, ...(timer && { timer }) }
}

/** Joins two logs. Where both hold the same task or day, the imported one wins. */
export function mergeDaily(current: DailyData, imported: DailyData): DailyData {
  const tasks = new Map(current.tasks.map((t) => [t.id, t]))
  for (const t of imported.tasks) {
    const mine = tasks.get(t.id)
    const took = { ...mine?.took, ...t.took }
    tasks.set(t.id, {
      ...t,
      doneOn: [...new Set([...(mine?.doneOn ?? []), ...t.doneOn])].sort(),
      ...(Object.keys(took).length && { took }),
    })
  }
  const days = { ...current.days }
  for (const [key, day] of Object.entries(imported.days)) days[key] = { ...days[key], ...day }
  return { tasks: [...tasks.values()], days, ...(current.timer && { timer: current.timer }) }
}

export const isDailyEmpty = (data: DailyData) =>
  data.tasks.length === 0 && Object.keys(data.days).length === 0
