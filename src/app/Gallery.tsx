import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CarFront,
  Coffee,
  Flag,
  Images,
  Landmark,
  Leaf,
  Mountain,
  PawPrint,
  Timer,
  Trophy,
  Users,
} from 'lucide-react'
import { sizes, type Size } from '../engine/puzzle'
import { type Session, timeLabel, type Mode } from '../engine/session'
import { utcDay, dayNumber, boardKey } from '../saves/challenge'
import type { Library } from '../saves/library'
import { Leaderboard } from './Leaderboard'
import pictures from './gallery.json'

export type Picture = (typeof pictures)[number]
export type GameOptions = {
  picture: Picture
  size: Size
  hard: boolean
  mode: Mode
  daily?: string
}
const categories = {
  All: Images,
  Racing: Flag,
  Nature: Mountain,
  Cities: Landmark,
  Animals: PawPrint,
  Cozy: Coffee,
  Cars: CarFront,
}

export function Gallery({
  choose,
  library,
  resume,
  tables,
}: {
  tables: () => void
  library: Library
  choose: (picture: Picture, daily?: string) => void
  resume?: () => void
}) {
  const [category, setCategory] = useState('All')
  const [today, setToday] = useState(utcDay)
  useEffect(() => {
    const update = () => setToday(utcDay())
    const timer = window.setTimeout(update, Date.parse(today) + 86400000 - Date.now() + 50)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [today])
  const featured = pictures[dayNumber(today) % pictures.length]
  const done = Object.values(library.journal.progress(library.profile).plays).some(
    (p) => p.daily === today && p.onTime,
  )
  return (
    <section className="gallery" aria-label="Puzzle gallery">
      <header>
        <h2>Puzzle gallery</h2>
        {resume && (
          <button className="pill back" onClick={resume}>
            <ArrowLeft />
            Back to table
          </button>
        )}
        {library.journal.player?.google && (
          <button className="pill back" onClick={tables}>
            <Users />
            Shared tables
          </button>
        )}
        <div className="filters pill" role="group" aria-label="Categories">
          {Object.entries(categories).map(([name, Icon]) => (
            <button key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>
              <Icon />
              {name}
            </button>
          ))}
        </div>
      </header>
      <div className="photos">
        {category === 'All' && (
          <button
            aria-label="Daily puzzle"
            className="daily"
            onClick={() => choose(featured, today)}
          >
            <img src={featured.thumb} alt="" />
            <span>
              <small>
                <CalendarDays size={17} />
                Daily puzzle
              </small>
              <strong>{featured.title}</strong>
              <time dateTime={today}>
                {new Date(today).toLocaleDateString('en-US', {
                  timeZone: 'UTC',
                  month: 'long',
                  day: 'numeric',
                })}
              </time>
              <b>
                {done ? 'Play again' : 'Play today'} <ArrowRight size={17} />
              </b>
            </span>
          </button>
        )}
        {pictures
          .filter((p) => category === 'All' || p.category === category)
          .map((p, index) => (
            <button
              key={p.src}
              aria-description={
                p.series
                  ? p.series + ' · ' + p.taken
                  : category === 'Nature'
                    ? p.detail + ' image detail'
                    : undefined
              }
              onClick={() => choose(p)}
              className="photo"
            >
              <img
                src={p.thumb}
                alt=""
                loading={index < 6 ? 'eager' : 'lazy'}
                width={480}
                height={320}
              />
              {(category === 'Nature' || p.series) && (
                <small aria-hidden="true" className="detail">
                  {p.series ? p.series + ' · ' + p.taken.slice(0, 4) : p.detail}
                </small>
              )}
              <span>
                {p.title}
                <ArrowRight />
              </span>
            </button>
          ))}
      </div>
    </section>
  )
}

export function Credit({ picture }: { picture: Picture }) {
  return (
    <small className="credit">
      {picture.source ? (
        <>
          {picture.series && (
            <>
              {picture.series} · {picture.taken}
              <br />
            </>
          )}
          Photo by{' '}
          <a
            href={picture.source}
            title={decodeURIComponent(picture.source.split('File:')[1] ?? picture.title).replaceAll(
              '_',
              ' ',
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            {picture.author}
          </a>
          {' · '}
          <a href={picture.licenseUrl} target="_blank" rel="noopener noreferrer">
            {picture.license}
          </a>
          {' · Cropped for play'}
        </>
      ) : (
        'Illustration by Pieceful'
      )}
    </small>
  )
}

export function Setup({
  picture,
  library,
  daily,
  playing,
  start,
}: {
  picture: Picture
  daily?: string
  library: Library
  playing: boolean
  start: (options: GameOptions, together: boolean) => Promise<void>
}) {
  const [size, setSize] = useState<Size>(50)
  const [hard, setHard] = useState(false)
  const [mode, setMode] = useState<Mode>(daily ? 'Challenge' : 'Relax')
  const [together, setTogether] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const allowed = library.canStart(picture.src)
  const board = boardKey({ src: picture.src, hard, size, daily })
  return (
    <>
      <div className="selection">
        <img src={picture.src} alt={picture.title} />
        {daily && <p className="dayLabel">Daily puzzle · {daily} UTC</p>}
        <h2 id="title">{picture.title}</h2>
        <Credit picture={picture} />
        {!together && mode === 'Challenge' && (
          <Leaderboard key={board} library={library} board={board} />
        )}
      </div>
      <div className="preferences">
        <h3>Pieces</h3>
        <div className="choices" role="group" aria-label="Pieces">
          {Object.keys(sizes).map((n) => (
            <button key={n} aria-pressed={size === +n} onClick={() => setSize(+n as Size)}>
              {(+n).toLocaleString('en-US')}
            </button>
          ))}
        </div>
        <h3>Piece rotation</h3>
        <div className="choices" role="group" aria-label="Piece rotation">
          <button aria-pressed={!hard} onClick={() => setHard(false)}>
            Easy · upright
          </button>
          <button aria-pressed={hard} onClick={() => setHard(true)}>
            Hard · rotated
          </button>
        </div>
        <h3>Play mode</h3>
        <div className="choices" role="group" aria-label="Play mode">
          <button
            aria-pressed={!together && mode === 'Relax'}
            onClick={() => {
              setTogether(false)
              setMode('Relax')
            }}
          >
            <Leaf />
            Relax
          </button>
          <button
            aria-pressed={!together && mode === 'Challenge'}
            onClick={() => {
              setTogether(false)
              setMode('Challenge')
            }}
          >
            <Trophy />
            Challenge
          </button>
          {!daily && library.journal.player?.google && (
            <button
              aria-label="Puzzle Together"
              aria-pressed={together}
              onClick={() => {
                setTogether(true)
                setMode('Relax')
              }}
            >
              <Users />
              Together
            </button>
          )}
        </div>
        <p className="hint" aria-live="polite">
          {together
            ? 'Solve one puzzle together in real time. Your solo table stays saved.'
            : mode === 'Relax'
              ? 'No timer or score. Peek as often as you like.'
              : daily
                ? 'Fastest time wins. Finish before midnight UTC to count toward today’s streak.'
                : 'Timed play. Earn bonuses for fewer moves, placement streaks and finishing without a peek.'}
        </p>
        {!together && playing && (
          <p className="warning">Starting a puzzle clears your current table.</p>
        )}
        {library.guest && (
          <p className="hint">
            {allowed
              ? 'Guest pictures · ' + library.pictures.size + ' of 3 used. Replays are free.'
              : 'You’ve played three guest pictures. Replay one or sign in for the full gallery.'}
          </p>
        )}
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <button
          className="start"
          disabled={!allowed || busy}
          onClick={async () => {
            setBusy(true)
            try {
              await start({ picture, size, hard, mode, daily }, together)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Could not start puzzle. Try again.')
              setBusy(false)
            }
          }}
        >
          {busy ? 'Opening…' : together ? 'Invite a friend' : 'Start puzzle'} <ArrowRight />
        </button>
      </div>
    </>
  )
}

export function ChallengeStats({ session, points }: { session: Session; points: number }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const tick = () => setSeconds(session.seconds(performance.now()))
    tick()
    const id = window.setInterval(tick, 500)
    return () => clearInterval(id)
  }, [session])
  return (
    <div className="stats pill" aria-label="Challenge">
      <Timer />
      <time>{timeLabel(seconds)}</time>
      <Trophy />
      {points.toLocaleString('en-US')} pts
    </div>
  )
}
