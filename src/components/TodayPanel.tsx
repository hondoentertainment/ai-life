import { useEffect, useState, type FormEvent } from 'react'
import {
  AREAS,
  addDays,
  areaLabel,
  buildBrief,
  clampMinutes,
  doneOnDay,
  type AreaId,
  type Level,
  type Pick,
  type Repeat,
  type Task,
} from '../daily/daily'
import type { DailyStore } from '../daily/useDaily'
import { formatDay, formatMinutes } from '../daily/format'
import { believableMinutes, elapsedMs, expectedMinutes, formatClock, learnedRatio, roundRatio, type Timer } from '../daily/timing'

const LEVELS: Level[] = [1, 2, 3, 4, 5]
const FREE_CHOICES = [15, 30, 60, 90, 120, 180, 240]
const STARTERS: Omit<Task, 'id' | 'doneOn' | 'createdOn'>[] = [
  { title: 'Take a 20 minute walk', area: 'health', minutes: 20, effort: 1, repeat: 'daily' },
  { title: 'Call or message a friend', area: 'people', minutes: 15, effort: 1, repeat: 'weekly' },
  { title: 'Check this week’s bills', area: 'money', minutes: 15, effort: 2, repeat: 'weekly' },
  { title: 'Read a chapter', area: 'learning', minutes: 30, effort: 2, repeat: 'daily' },
]

export function TodayPanel({ daily }: { daily: DailyStore }) {
  const { data, today } = daily
  const day = data.days[today] ?? {}
  const brief = buildBrief(data, today)
  const done = doneOnDay(data, today)
  const next = brief.plan[0]
  const [notice, setNotice] = useState('')
  const timed = data.tasks.find((t) => t.id === data.timer?.taskId)
  const start = (id: string) => {
    setNotice('')
    daily.setTimer({ taskId: id, since: Date.now(), elapsedMs: 0 })
  }
  const checkedIn = day.energy !== undefined && day.mood !== undefined

  return (
    <div className="panel daily">
      <h2 className="panel-heading">{formatDay(today, 'long')}</h2>

      <section className="daily-card" aria-labelledby="check-in">
        <h3 id="check-in">How are you starting?</h3>
        <LevelPicker label="Energy" low="tired" high="full" value={day.energy} onChange={(energy) => daily.setDay({ energy })} />
        <LevelPicker label="Mood" low="low" high="great" value={day.mood} onChange={(mood) => daily.setDay({ mood })} />
        <label className="field field-inline">
          <span className="field-label">Free time today</span>
          <select
            value={brief.freeMinutes}
            onChange={(e) => daily.setDay({ freeMinutes: Number(e.target.value) })}
          >
            {FREE_CHOICES.map((m) => (
              <option key={m} value={m}>
                {formatMinutes(m)}
              </option>
            ))}
          </select>
        </label>
      </section>

      {timed && data.timer ? (
        <TimerCard
          task={timed}
          timer={data.timer}
          expected={expectedMinutes(data, timed).minutes}
          daily={daily}
          onUnbelievable={setNotice}
        />
      ) : null}

      {timed && next?.task.id === timed.id ? null : (
        <section className="daily-card daily-next" aria-labelledby="next" aria-live="polite">
          <h3 id="next">Do this next</h3>
          {next ? (
            <>
              <p className="daily-next-title">{next.task.title}</p>
              <p className="muted">{describe(next)}</p>
              <span className="daily-actions">
                <button type="button" className="btn" onClick={() => daily.setDone(next.task.id, true)}>
                  Done
                </button>
                {!data.timer ? (
                  <button type="button" className="btn btn-plain" onClick={() => start(next.task.id)}>
                    Start timer
                  </button>
                ) : null}
              </span>
            </>
          ) : data.tasks.length === 0 ? (
            <>
              <p>Add what you need or want to do, or start with a few examples.</p>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  daily.replace({
                    ...data,
                    tasks: STARTERS.map((t) => ({
                      ...t,
                      id: crypto.randomUUID(),
                      doneOn: [],
                      createdOn: today,
                    })),
                  })
                }
              >
                Add four examples
              </button>
            </>
          ) : brief.later.length ? (
            <p>Nothing left fits your time and energy today. That is a fine place to stop.</p>
          ) : (
            <p>Everything is done.</p>
          )}
          {!checkedIn && data.tasks.length > 0 ? (
            <p className="muted">Set your energy and mood for a better order.</p>
          ) : null}
        </section>
      )}

      {brief.plan.length > 1 ? (
        <TaskList title={`Then, ${formatMinutes(brief.usedMinutes)} in all`} picks={brief.plan.slice(1)} daily={daily} onStart={start} />
      ) : null}
      {brief.later.length ? <TaskList title="Not today" picks={brief.later} daily={daily} onStart={start} canMove /> : null}

      {done.length ? (
        <section className="daily-card" aria-labelledby="done-today">
          <h3 id="done-today">Done today</h3>
          {notice ? <p role="status">{notice}</p> : null}
          <ul className="daily-list">
            {done.map((t) => (
              <li key={t.id}>
                <span className="daily-done">{t.title}</span>
                <TookField task={t} day={today} onSave={(minutes) => daily.setMinutes(t.id, minutes)} />
                <button type="button" className="link-btn" onClick={() => daily.setDone(t.id, false)}>
                  Undo
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <AddTask daily={daily} />

      <section className="daily-card" aria-labelledby="evening">
        <h3 id="evening">Evening look back</h3>
        <Note label="What went well?" value={day.wentWell} onSave={(wentWell) => daily.setDay({ wentWell })} key={`${today}-well`} />
        <Note label="What would you change tomorrow?" value={day.toChange} onSave={(toChange) => daily.setDay({ toChange })} key={`${today}-change`} />
      </section>
    </div>
  )
}

function describe({ task, reasons, expected }: Pick): string {
  const learned =
    expected.from === 'guess' || expected.minutes === task.minutes
      ? []
      : [expected.from === 'task' ? 'what it usually takes you' : `you guessed ${formatMinutes(task.minutes)}`]
  return [areaLabel(task.area), formatMinutes(expected.minutes), ...learned, ...reasons].join(' · ')
}

function TimerCard({
  task,
  timer,
  expected,
  daily,
  onUnbelievable,
}: {
  task: Task
  timer: Timer
  expected: number
  daily: DailyStore
  onUnbelievable: (notice: string) => void
}) {
  const [now, setNow] = useState(() => Date.now())
  const isRunning = timer.since !== undefined
  useEffect(() => {
    if (!isRunning) return
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(tick)
  }, [isRunning])
  const elapsed = elapsedMs(timer, now)

  function finish() {
    const ms = elapsedMs(timer, Date.now())
    const minutes = believableMinutes(ms, expected)
    daily.setDone(task.id, true, minutes ?? undefined)
    onUnbelievable(
      minutes === null
        ? `The timer ran for ${formatMinutes(Math.round(ms / 60_000))}, so it was probably left on and was not saved. Put in the real minutes below.`
        : '',
    )
  }

  return (
    <section className="daily-card daily-timer" aria-labelledby="timer">
      <h3 id="timer">{isRunning ? 'Timing' : 'Paused'}</h3>
      <p className="daily-next-title">{task.title}</p>
      <p>
        <span role="timer" className="daily-clock">
          {formatClock(elapsed)}
        </span>{' '}
        <span className="muted">
          {elapsed > expected * 60_000 ? 'past the' : 'of about'} {formatMinutes(expected)}
        </span>
      </p>
      <span className="daily-actions">
        <button type="button" className="btn" onClick={finish}>
          Finish
        </button>
        <button
          type="button"
          className="btn btn-plain"
          onClick={() => {
            const at = Date.now()
            setNow(at)
            daily.setTimer(
              isRunning
                ? { taskId: task.id, elapsedMs: elapsedMs(timer, at) }
                : { ...timer, since: at },
            )
          }}
        >
          {isRunning ? 'Pause' : 'Resume'}
        </button>
        <button type="button" className="link-btn" onClick={() => daily.setTimer(undefined)}>
          Cancel timer
        </button>
      </span>
    </section>
  )
}

/** The real minutes, filled by the timer or typed afterwards. */
function TookField({ task, day, onSave }: { task: Task; day: string; onSave: (minutes?: number) => void }) {
  return (
    <label className="daily-took">
      took
      <input
        type="number"
        min={1}
        max={960}
        aria-label={`Minutes it took: ${task.title}`}
        placeholder={String(task.minutes)}
        value={task.took?.[day] ?? ''}
        onChange={(e) => onSave(Number(e.target.value) || undefined)}
      />
      min
    </label>
  )
}

function LevelPicker({
  label,
  low,
  high,
  value,
  onChange,
}: {
  label: string
  low: string
  high: string
  value?: Level
  onChange: (level: Level) => void
}) {
  return (
    <div className="daily-levels" role="group" aria-label={`${label}, from 1 ${low} to 5 ${high}`}>
      <span className="field-label">{label}</span>
      {LEVELS.map((n) => (
        <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)}>
          {n}
        </button>
      ))}
      <span className="muted">
        1 {low}, 5 {high}
      </span>
    </div>
  )
}

function TaskList({
  title,
  picks,
  daily,
  onStart,
  canMove = false,
}: {
  title: string
  picks: Pick[]
  daily: DailyStore
  onStart: (id: string) => void
  canMove?: boolean
}) {
  return (
    <section className="daily-card">
      <h3>{title}</h3>
      <ul className="daily-list">
        {picks.map((pick) => (
          <li key={pick.task.id}>
            <span className="daily-task">
              <strong>{pick.task.title}</strong>
              <span className="muted">{describe(pick)}</span>
            </span>
            <span className="daily-actions">
              <button type="button" className="btn btn-sm" aria-label={`Done: ${pick.task.title}`} onClick={() => daily.setDone(pick.task.id, true)}>
                Done
              </button>
              {!daily.data.timer ? (
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Start timer: ${pick.task.title}`} onClick={() => onStart(pick.task.id)}>
                  Start timer
                </button>
              ) : null}
              {canMove && pick.task.due && pick.task.due <= daily.today ? (
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Move to tomorrow: ${pick.task.title}`} onClick={() => daily.moveTo(pick.task.id, addDays(daily.today, 1))}>
                  Tomorrow
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={`Delete: ${pick.task.title}`}
                onClick={() => {
                  if (window.confirm(`Delete “${pick.task.title}” and its history?`)) daily.removeTask(pick.task.id)
                }}
              >
                Delete
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function AddTask({ daily }: { daily: DailyStore }) {
  const [title, setTitle] = useState('')
  const [area, setArea] = useState<AreaId>('home')
  const [minutes, setMinutes] = useState(30)
  const [effort, setEffort] = useState<Task['effort']>(2)
  const [repeat, setRepeat] = useState<Repeat>('none')
  const [due, setDue] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const clean = title.trim().slice(0, 120)
    if (!clean) return
    daily.addTask({ title: clean, area, minutes: clampMinutes(minutes), effort, repeat, ...(due && { due }) })
    setTitle('')
    setDue('')
  }

  const learned = learnedRatio(daily.data, area)
  const suggested = expectedMinutes(daily.data, { area, minutes: clampMinutes(minutes) })

  return (
    <form className="daily-card daily-form" onSubmit={submit} aria-labelledby="add-task">
      <h3 id="add-task">Add a task</h3>
      <label className="field daily-wide">
        <span className="field-label">What</span>
        <input type="text" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">Area</span>
        <select value={area} onChange={(e) => setArea(e.target.value as AreaId)}>
          {AREAS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-label">Minutes</span>
        <input type="number" min={5} max={480} step={5} value={minutes || ''} onChange={(e) => setMinutes(Number(e.target.value))} />
      </label>
      <label className="field">
        <span className="field-label">Effort</span>
        <select value={effort} onChange={(e) => setEffort(Number(e.target.value) as Task['effort'])}>
          <option value={1}>Easy, even when tired</option>
          <option value={2}>Normal</option>
          <option value={3}>Needs a clear head</option>
        </select>
      </label>
      <label className="field">
        <span className="field-label">Repeats</span>
        <select value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
          <option value="none">Once</option>
          <option value="daily">Every day</option>
          <option value="weekly">Every week</option>
        </select>
      </label>
      {repeat === 'none' ? (
        <label className="field">
          <span className="field-label">Due (optional)</span>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
      ) : null}
      {learned && suggested.from !== 'guess' ? (
        <p className="muted daily-wide">
          {learned.from === 'area' ? `${areaLabel(area)} tasks` : 'Your tasks'} usually take {roundRatio(learned.ratio)}{' '}
          times your guess, so this one will be planned as {formatMinutes(suggested.minutes)}.
        </p>
      ) : null}
      <button type="submit" className="btn" disabled={!title.trim()}>
        Add task
      </button>
    </form>
  )
}

function Note({ label, value = '', onSave }: { label: string; value?: string; onSave: (text: string) => void }) {
  return (
    <label className="field daily-note">
      <span className="field-label">{label}</span>
      <textarea rows={2} maxLength={500} value={value} onChange={(e) => onSave(e.target.value)} />
    </label>
  )
}
