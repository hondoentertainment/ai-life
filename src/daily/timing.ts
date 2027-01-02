/**
 * How long things really take. Timed tasks are compared with the person's own
 * guesses, and the plan then uses the learned length instead of the guess.
 */
import type { AreaId, DailyData, Task } from './daily'

/** A task being timed. `since` is missing while it is paused. */
export interface Timer {
  taskId: string
  since?: number
  elapsedMs: number
}

export const MAX_TOOK = 960
const MIN_FOR_TASK = 2
const MIN_FOR_AREA = 3
const MIN_FOR_ALL = 5
const RECENT = 12

type Timing = { task: Task; date: string; minutes: number; ratio: number }

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
const toFive = (minutes: number) => Math.max(5, Math.min(480, Math.round(minutes / 5) * 5))
export const roundRatio = (ratio: number) => Math.round(ratio * 10) / 10

/** Every timed finish, newest first. */
export function timings(data: DailyData): Timing[] {
  return data.tasks
    .flatMap((task) =>
      Object.entries(task.took ?? {}).map(([date, minutes]) => ({
        task,
        date,
        minutes,
        ratio: minutes / task.minutes,
      })),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** How many times longer than guessed, or null until there are enough timed tasks. */
export function learnedRatio(data: DailyData, area: AreaId): { ratio: number; from: 'area' | 'all' } | null {
  const all = timings(data)
  const here = all.filter((t) => t.task.area === area)
  const use = here.length >= MIN_FOR_AREA ? here : all.length >= MIN_FOR_ALL ? all : null
  if (!use) return null
  const ratio = Math.max(0.3, Math.min(4, median(use.slice(0, RECENT).map((t) => t.ratio))))
  return { ratio, from: use === here ? 'area' : 'all' }
}

export type Expected = { minutes: number; from: 'guess' | 'task' | 'area' | 'all' }

/** The time to plan for: this task's own history, then its area's, then the guess. */
export function expectedMinutes(data: DailyData, task: Pick<Task, 'minutes' | 'area' | 'took'>): Expected {
  const own = Object.entries(task.took ?? {}).sort(([a], [b]) => b.localeCompare(a))
  if (own.length >= MIN_FOR_TASK) {
    return { minutes: toFive(median(own.slice(0, 5).map(([, m]) => m))), from: 'task' }
  }
  const learned = learnedRatio(data, task.area)
  if (!learned) return { minutes: task.minutes, from: 'guess' }
  const minutes = toFive(task.minutes * learned.ratio)
  return Math.abs(minutes - task.minutes) < 5
    ? { minutes: task.minutes, from: 'guess' }
    : { minutes, from: learned.from }
}

/** What a finished task took on a day, or the planned time when it was not timed. */
export const minutesOn = (task: Task, day: string) => task.took?.[day] ?? task.minutes

export const elapsedMs = (timer: Timer, now: number) =>
  timer.elapsedMs + (timer.since === undefined ? 0 : Math.max(0, now - timer.since))

/** Null when the timer was probably left running, so a forgotten evening teaches nothing. */
export function believableMinutes(ms: number, expected: number): number | null {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  return minutes > Math.min(MAX_TOOK, Math.max(expected * 4, expected + 120)) ? null : minutes
}

export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(total / 3600)
  const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`
  return hours ? `${hours}:${rest}` : rest
}
