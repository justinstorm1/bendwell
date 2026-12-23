"use client"

import { useState } from "react"

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
const DAYS = 14
/** Two weeks with one missed Tuesday, so both lanes start out telling the story. */
const START = Array.from({ length: DAYS }, (_, i) => i === 8)

type Cell = { count: number; state: "kept" | "bent" | "broken" }

/** A strict streak: any miss sends it back to zero. */
function breaking(missed: boolean[]): Cell[] {
  let run = 0
  return missed.map((miss) => {
    if (miss) {
      run = 0
      return { count: 0, state: "broken" }
    }
    run += 1
    return { count: run, state: "kept" }
  })
}

/** Bendwell's rule: one miss holds the streak where it was, two in a row break it. */
function bending(missed: boolean[]): Cell[] {
  let run = 0
  let misses = 0
  return missed.map((miss) => {
    if (!miss) {
      run += 1
      misses = 0
      return { count: run, state: "kept" }
    }
    misses += 1
    if (misses >= 2) {
      run = 0
      return { count: 0, state: "broken" }
    }
    return { count: run, state: "bent" }
  })
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`

function Lane({ name, cells }: { name: string; cells: Cell[] }) {
  const now = cells[cells.length - 1].count
  return (
    <div className="lane">
      <p className="lane__name">{name}</p>
      <ol className="lane__cells" aria-hidden="true">
        {cells.map((cell, i) => (
          <li key={i} className={`clip clip--${cell.state}`}>
            {cell.count}
          </li>
        ))}
      </ol>
      <p className="lane__now">
        <span className="num">{now}</span>
        <small>{now === 1 ? "day" : "days"}</small>
      </p>
    </div>
  )
}

/**
 * Two weeks of one habit, counted two ways. The day buttons above the lanes
 * miss or keep a day; each lane shows the running streak under it.
 */
export function StreakLanes() {
  const [missed, setMissed] = useState(START)
  const strict = breaking(missed)
  const bent = bending(missed)
  const toggle = (i: number) => setMissed((all) => all.map((m, j) => (j === i ? !m : m)))

  return (
    <div className="roll">
      <div className="roll__scroll">
        <div className="roll__inner">
          <div className="roll__days" role="group" aria-label="Two weeks of an evening walk. Press a day to miss it or keep it.">
            <span className="roll__corner" aria-hidden="true" />
            {missed.map((miss, i) => (
              <button
                key={i}
                type="button"
                className="day"
                aria-pressed={miss}
                aria-label={`${WEEKDAYS[i % 7]}, week ${Math.floor(i / 7) + 1}: ${miss ? "missed" : "done"}`}
                onClick={() => toggle(i)}
              >
                <span className="day__letter" aria-hidden="true">
                  {WEEKDAYS[i % 7][0]}
                </span>
                <span className="day__dot" aria-hidden="true" />
              </button>
            ))}
            <span className="roll__corner" aria-hidden="true" />
          </div>
          <Lane name="A streak that breaks" cells={strict} />
          <Lane name="A streak that bends" cells={bent} />
        </div>
      </div>
      <p className="visually-hidden" aria-live="polite">
        A streak that breaks: {days(strict[DAYS - 1].count)}. A streak that bends: {days(bent[DAYS - 1].count)}.
      </p>
    </div>
  )
}
