import { useEffect, useState } from 'react'
import { timeLabel } from '../engine/session'

type Visit = {
  visitor: number
  guest: number
  started_at: number
  seen_at: number
  active_ms: number
  country: string | null
  device: string
  browser: string
  platform: string
  language: string
  source: string
  starts: number
  moves: number
  finishes: number
  flagged: number
}
type Report = { totals: { visits: number; visitors: number; active: number }; rows: Visit[] }
const duration = (ms: number) => timeLabel(Math.floor(ms / 1000))

export function Visitors() {
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState(false)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    fetch('/api/visitors', { cache: 'no-store', signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then(setReport)
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [revision])
  return (
    <section aria-label="Visitor report">
      <button className="account" onClick={() => refresh((n) => n + 1)}>
        Refresh visits
      </button>
      {error ? (
        <p role="alert">Couldn’t load visits.</p>
      ) : !report ? (
        <p>Loading visits…</p>
      ) : (
        <>
          <p className="hint">
            Last 30 days · {report.totals.visitors} visitors · {report.totals.visits} visits ·{' '}
            {duration(report.totals.active)} active
          </p>
          <p className="hint">
            Latest 100 visits. Expand a visit for activity and referral details.
          </p>
          {report.rows.map((v, i) => (
            <details className="visit" key={v.started_at + '-' + i}>
              <summary>
                {v.guest ? 'Guest' : 'Player'} #{v.visitor} · {v.country || 'Unknown region'} ·{' '}
                {v.device} · {duration(v.active_ms)}
                <small>
                  {new Date(v.started_at).toLocaleString()} · {v.browser} on {v.platform}
                </small>
              </summary>
              <p>
                Last active at {new Date(v.seen_at).toLocaleString()} ·{' '}
                {v.language || 'Unknown language'} · {v.source}
              </p>
              <p>
                {v.starts} starts · {v.moves} moves · {v.finishes} verified finishes · {v.flagged}{' '}
                flagged
              </p>
            </details>
          ))}
        </>
      )}
    </section>
  )
}
