import { useState, useEffect } from 'react'
import {
  History,
  Award,
  Check,
  BookOpen,
  Clock3,
  CloudCheck,
  HardDrive,
  LogOut,
  Trophy,
  UserRound,
} from 'lucide-react'
import { timeLabel } from '../engine/session'
import { progress } from '../saves/profile'
import { demo, type Library } from '../saves/library'
import { dailyStreak } from '../saves/challenge'
import { Visitors } from './Visitors'
import { describe, type LogEntry } from '../engine/actions'
import archive from './archive.json'
import pictures from './gallery.json'

export function Progress({ library }: { library: Library }) {
  const { user, cloud, status } = library
  const profile = library.journal.progress(library.profile)
  const { completed, pictures: collection, seconds, nextSize, best } = progress(profile)
  const [tab, setTab] = useState('Collection')
  const streak = dailyStreak(profile)
  const badges = [
    ['First fit', 'Finish a puzzle', completed.length > 0],
    ['Morning ritual', 'Finish a daily puzzle on its day', streak.best > 0],
    ['Three in a row', 'Finish three consecutive daily puzzles', streak.best >= 3],
    ['From memory', 'Finish a Challenge without a peek', completed.some((p) => p.clean)],
    ['A new angle', 'Finish a puzzle with rotation', completed.some((p) => p.hard)],
    ['Patience', 'Finish a puzzle of 500 pieces or more', completed.some((p) => p.size >= 500)],
  ] as const
  const catalog = [...pictures, ...archive]
  const activeCount = collection.filter((src) => pictures.some((p) => p.src === src)).length
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const google = library.journal.player?.google
  async function account() {
    setPending(true)
    setError('')
    try {
      if (google) {
        const res = await fetch('/logout', { method: 'POST' })
        if (!res.ok) throw Error('Sign out failed')
        try {
          localStorage.setItem('pieceful:logout', String(Date.now()))
        } finally {
          location.replace('/')
        }
      } else if (user && cloud) {
        await library.flush()
        await cloud.logout()
      } else await cloud?.login()
    } catch {
      setError(
        user || google
          ? 'Couldn’t sign out. Try again.'
          : 'Sign-in didn’t finish. Check that popups are allowed, or keep playing as a guest.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <>
      <h2 id="title">My progress</h2>
      <div className="player">
        <UserRound />
        <div>
          <strong>
            {user?.displayName || (library.guest ? 'Guest' : google ? 'Google account' : 'Player')}
          </strong>
          <small>
            {user && status === 'Synced' ? <CloudCheck /> : <HardDrive />}
            {library.journal.status || status}
          </small>
        </div>
        {library.journal.player?.owner && (
          <button className="account" onClick={() => setTab('Visitors')}>
            Visitors
          </button>
        )}
        {(cloud || google) && (
          <button className="account" disabled={pending} onClick={account}>
            {user || google ? (
              <>
                <LogOut /> Sign out
              </>
            ) : demo ? (
              'Test sign-in'
            ) : (
              'Sign in with Google'
            )}
          </button>
        )}
      </div>
      {error && (
        <p className="hint" role="alert">
          {error}
        </p>
      )}
      {demo && <p className="hint">Local Firebase test. Use a fictional account.</p>}
      {!user && cloud && profile.table && (
        <p className="hint">
          A new account copies your guest progress. Existing accounts open their own table.
        </p>
      )}
      {cloud && (
        <p className="hint">Signed-in Challenge results appear on leaderboards under a nickname.</p>
      )}
      {library.journal.player && (
        <p className="hint">
          Pieceful records puzzle moves to verify finishes. Visit details include active time,
          device, country and referring site for the last 30 days. Global Privacy Control and Do Not
          Track turn off visit reporting.
        </p>
      )}
      <div className="totals">
        <div>
          <strong>{completed.length}</strong>Finished
        </div>
        <div>
          <strong>
            {activeCount} / {pictures.length}
          </strong>
          Pictures
        </div>
        <div>
          <strong>{timeLabel(seconds)}</strong>Time played
        </div>
      </div>
      <div className="shelfTabs choices">
        {['Collection', 'Best times', 'Awards', 'Moves'].map((title, index) => {
          const Icon = [BookOpen, Clock3, Award, History][index]
          return (
            <button key={title} aria-pressed={tab === title} onClick={() => setTab(title)}>
              <Icon />
              {title}
            </button>
          )
        })}
      </div>
      {tab === 'Visitors' && library.journal.player?.owner ? (
        <Visitors />
      ) : tab === 'Moves' ? (
        <Moves library={library} />
      ) : tab === 'Awards' ? (
        <section className="awards" aria-label="Achievements">
          <p>
            Daily streak · {streak.current} {streak.current === 1 ? 'day' : 'days'}
            <span>Best · {streak.best}</span>
          </p>
          {badges.map(([title, description, earned]) => (
            <div key={title} className={earned ? 'earned' : ''}>
              {earned ? <Check aria-label="Earned" /> : <Award aria-label="Not yet earned" />}
              <div>
                <strong>{title}</strong>
                <small>{description}</small>
              </div>
            </div>
          ))}
        </section>
      ) : !completed.length ? (
        <div className="emptyShelf">
          <Trophy />
          <h3>Your first puzzle</h3>
          <p>Finish a puzzle to add its picture and best time here.</p>
        </div>
      ) : tab === 'Best times' ? (
        <div className="resultsTable">
          <table>
            <thead>
              <tr>
                <th>Picture</th>
                <th>Pieces</th>
                <th>Mode</th>
                <th>Best</th>
              </tr>
            </thead>
            <tbody>
              {best.map((p) => (
                <tr key={p.id}>
                  <td>{catalog.find((pic) => pic.src === p.src)?.title}</td>
                  <td>{p.size.toLocaleString('en-US')}</td>
                  <td>
                    {p.mode}
                    <small>{p.hard ? 'Hard' : 'Easy'}</small>
                  </td>
                  <td>{timeLabel(Math.floor(p.finished! / 1000))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="collection">
          {collection.map((src) => {
            const picture = catalog.find((p) => p.src === src)
            if (!picture) return null
            const sizes = [
              ...new Set(completed.filter((p) => p.src === src).map((p) => p.size)),
            ].sort((a, b) => a - b)
            return (
              <figure key={src}>
                <img src={picture.thumb} alt="" />
                <figcaption>
                  {picture.title}
                  <small>{sizes.map((n) => n.toLocaleString('en-US')).join(' · ')} pieces</small>
                </figcaption>
              </figure>
            )
          })}
        </div>
      )}
      {nextSize && (
        <p className="nextSize">
          Try {nextSize.toLocaleString('en-US')} pieces{' '}
          {completed.length ? 'next' : 'to get started'}.
        </p>
      )}
    </>
  )
}

function Moves({ library }: { library: Library }) {
  const { journal, profile } = library
  const games = new Map(
    (journal.player?.games ?? []).map((g) => [
      g.id,
      { ...g, date: new Date(g.started_at).toLocaleString() },
    ]),
  )
  const choices = [
    ...games.values(),
    ...Object.values(profile.plays)
      .reverse()
      .filter((g) => !games.has(g.id)),
  ]
  const [id, choose] = useState(profile.table?.id ?? choices[0]?.id)
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [error, failed] = useState(false)
  const [before, setBefore] = useState(Number.MAX_SAFE_INTEGER)
  useEffect(() => {
    if (!id) return
    let disposed = false
    failed(false)
    journal
      .history(id, before)
      .then((rows) => {
        if (!disposed) setEntries(rows)
      })
      .catch(() => {
        if (!disposed) failed(true)
      })
    return () => {
      disposed = true
    }
  }, [id, before, journal])
  if (!id) return <p className="hint">Start a puzzle to see your moves here.</p>
  const game = games.get(id)
  return (
    <section className="history" aria-label="Move history">
      <select
        aria-label="Puzzle session"
        value={id}
        onChange={(e) => {
          choose(e.target.value)
          setEntries([])
          setBefore(Number.MAX_SAFE_INTEGER)
        }}
      >
        {choices.map((g, index) => (
          <option key={g.id} value={g.id}>
            {[...pictures, ...archive].find((pic) => pic.src === g.src)?.title} · {g.size} pieces ·{' '}
            {games.get(g.id)?.date ?? '#' + (choices.length - index)}
          </option>
        ))}
      </select>
      {game && (
        <p className="hint">
          {game.completed_at || game.review ? journal.verdict(id) : 'In progress'} · {game.revision}{' '}
          events recorded
        </p>
      )}
      {error ? (
        <p role="alert">Couldn’t load move history.</p>
      ) : !entries.length ? (
        <p className="hint">No moves recorded yet.</p>
      ) : (
        <ol>
          {entries.map((entry) => (
            <li key={entry.seq}>
              <small>#{entry.seq}</small>
              <span>{describe(entry)}</span>
              <time>{new Date(entry.at).toLocaleTimeString()}</time>
            </li>
          ))}
        </ol>
      )}
      {before !== Number.MAX_SAFE_INTEGER && (
        <button onClick={() => setBefore(Number.MAX_SAFE_INTEGER)}>Latest moves</button>
      )}
      {entries.length === 100 && entries.at(-1)!.seq > 1 && (
        <button onClick={() => setBefore(entries.at(-1)!.seq)}>Older moves</button>
      )}
    </section>
  )
}
