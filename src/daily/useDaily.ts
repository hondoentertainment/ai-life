import { useCallback, useEffect, useState } from 'react'
import {
  EMPTY_DAILY,
  sanitizeDaily,
  toDateKey,
  type DailyData,
  type DayEntry,
  type Task,
} from './daily'
import { DAILY_STORAGE_KEY } from '../lib/storageKeys'

function load(): DailyData {
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY)
    return raw ? sanitizeDaily(JSON.parse(raw)) : EMPTY_DAILY
  } catch {
    return EMPTY_DAILY
  }
}

/** Today's date, kept right when the app stays open past midnight. */
function useToday(): string {
  const [today, setToday] = useState(() => toDateKey(new Date()))
  useEffect(() => {
    const check = () => setToday(toDateKey(new Date()))
    const timer = window.setInterval(check, 60_000)
    window.addEventListener('focus', check)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  }, [])
  return today
}

export function useDaily() {
  const [data, setData] = useState<DailyData>(load)
  const [isSaved, setIsSaved] = useState(true)
  const today = useToday()

  const save = useCallback((next: DailyData) => {
    setData(next)
    try {
      localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(next))
      setIsSaved(true)
    } catch {
      setIsSaved(false)
    }
  }, [])

  // Another tab saved: show that instead of overwriting it with older data.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === DAILY_STORAGE_KEY || e.key === null) setData(load())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const setTasks = (change: (tasks: Task[]) => Task[]) => save({ ...data, tasks: change(data.tasks) })

  return {
    data,
    today,
    isSaved,
    replace: save,
    setDay: (change: Partial<DayEntry>) =>
      save({ ...data, days: { ...data.days, [today]: { ...data.days[today], ...change } } }),
    addTask: (task: Omit<Task, 'id' | 'doneOn' | 'createdOn'>) =>
      setTasks((tasks) => [
        ...tasks,
        { ...task, id: crypto.randomUUID(), doneOn: [], createdOn: today },
      ]),
    setDone: (id: string, done: boolean) =>
      setTasks((tasks) =>
        tasks.map((t) => {
          if (t.id !== id) return t
          const others = t.doneOn.filter((d) => d !== today)
          return { ...t, doneOn: done ? [...others, today] : others }
        }),
      ),
    moveTo: (id: string, due: string) =>
      setTasks((tasks) => tasks.map((t) => (t.id === id ? { ...t, due } : t))),
    removeTask: (id: string) => setTasks((tasks) => tasks.filter((t) => t.id !== id)),
  }
}

export type DailyStore = ReturnType<typeof useDaily>
