import { useState } from 'react'
import { addDays, areaLabel, buildWeek } from '../daily/daily'
import type { DailyStore } from '../daily/useDaily'
import { formatDay, formatMinutes } from '../daily/format'

export function WeekPanel({ daily, onGoToday }: { daily: DailyStore; onGoToday: () => void }) {
  const [back, setBack] = useState(0)
  const week = buildWeek(daily.data, addDays(daily.today, -7 * back))
  const mostMinutes = Math.max(1, ...week.areas.map((a) => a.minutes))
  const isEmpty = week.checkIns === 0 && week.doneCount === 0

  return (
    <div className="panel daily">
      <h2 className="panel-heading">
        {formatDay(week.from, 'short')} to {formatDay(week.to, 'short')}
      </h2>
      <div className="daily-actions daily-weeknav">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBack(back + 1)}>
          Earlier
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={back === 0} onClick={() => setBack(back - 1)}>
          Later
        </button>
      </div>

      {isEmpty ? (
        <section className="daily-card">
          <p>Nothing was logged in these seven days.</p>
          {back === 0 ? (
            <button type="button" className="btn" onClick={onGoToday}>
              Check in for today
            </button>
          ) : null}
        </section>
      ) : (
        <>
          <div className="stats">
            <Stat value={String(week.doneCount)} label="tasks done" />
            <Stat value={formatMinutes(week.minutes)} label="on those tasks" />
            <Stat value={week.avgEnergy === null ? 'No data' : `${week.avgEnergy} of 5`} label="average energy" />
            <Stat
              value={week.avgMood === null ? 'No data' : `${week.avgMood} of 5`}
              label={
                week.moodChange
                  ? `average mood, ${week.moodChange > 0 ? 'up' : 'down'} ${Math.abs(week.moodChange)}`
                  : 'average mood'
              }
            />
          </div>

          <section className="daily-card">
            <h3>Day by day</h3>
            <div className="daily-scroll">
              <table className="daily-table">
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">Energy</th>
                    <th scope="col">Mood</th>
                    <th scope="col">Done</th>
                  </tr>
                </thead>
                <tbody>
                  {week.days.map((d) => (
                    <tr key={d.date}>
                      <th scope="row">{formatDay(d.date, 'short')}</th>
                      <td>{d.energy ?? ''}</td>
                      <td>{d.mood ?? ''}</td>
                      <td>{d.done || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {week.areas.length ? (
            <section className="daily-card">
              <h3>Where the time went</h3>
              <ul className="daily-bars">
                {week.areas.map((a) => (
                  <li key={a.area}>
                    <span>{areaLabel(a.area)}</span>
                    <span className="progress-bar" aria-hidden="true">
                      <span className="progress-fill" style={{ width: `${(a.minutes / mostMinutes) * 100}%` }} />
                    </span>
                    <span>{formatMinutes(a.minutes)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {week.timed.count ? (
            <section className="daily-card">
              <h3>Your guesses</h3>
              <p>
                You timed {week.timed.count === 1 ? 'one task' : `${week.timed.count} tasks`}. You guessed{' '}
                {formatMinutes(week.timed.planned)} and it took {formatMinutes(week.timed.actual)}.
              </p>
            </section>
          ) : null}

          {week.advice.length ? (
            <section className="daily-card">
              <h3>Worth a thought</h3>
              <ul className="daily-advice">
                {week.advice.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {week.notes.length ? (
            <section className="daily-card">
              <h3>What you wrote</h3>
              {week.notes.map((n) => (
                <div key={n.date} className="daily-written">
                  <strong>{formatDay(n.date, 'short')}</strong>
                  {n.wentWell ? <p>Went well: {n.wentWell}</p> : null}
                  {n.toChange ? <p>To change: {n.toChange}</p> : null}
                </div>
              ))}
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat-card">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}
