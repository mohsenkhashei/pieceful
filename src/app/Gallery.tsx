import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  Coffee,
  Images,
  Landmark,
  Leaf,
  Mountain,
  PawPrint,
  Timer,
  Trophy,
} from 'lucide-react'
import { sizes, type Size } from '../engine/puzzle'
import { type Session, timeLabel, type Mode } from '../engine/session'
import pictures from './gallery.json'

export type Picture = (typeof pictures)[number]
export type GameOptions = { picture: Picture; size: Size; hard: boolean; mode: Mode }
const categories = {
  All: Images,
  Nature: Mountain,
  Cities: Landmark,
  Animals: PawPrint,
  Cozy: Coffee,
  Cars: CarFront,
}

export function Gallery({
  choose,
  resume,
}: {
  choose: (picture: Picture) => void
  resume?: () => void
}) {
  const [category, setCategory] = useState('All')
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
        {pictures
          .filter((p) => category === 'All' || p.category === category)
          .map((p) => (
            <button key={p.src} onClick={() => choose(p)} className="photo">
              <img src={p.thumb} alt="" loading="lazy" width={480} height={320} />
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
          Photo by{' '}
          <a
            href={picture.source}
            title={decodeURIComponent(picture.source.split('File:')[1]).replaceAll('_', ' ')}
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
  playing,
  start,
}: {
  picture: Picture
  playing: boolean
  start: (options: GameOptions) => void
}) {
  const [size, setSize] = useState<Size>(50)
  const [hard, setHard] = useState(false)
  const [mode, setMode] = useState<Mode>('Relax')
  return (
    <>
      <div className="selection">
        <img src={picture.src} alt={picture.title} />
        <h2 id="title">{picture.title}</h2>
        <Credit picture={picture} />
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
          <button aria-pressed={mode === 'Relax'} onClick={() => setMode('Relax')}>
            <Leaf />
            Relax
          </button>
          <button aria-pressed={mode === 'Challenge'} onClick={() => setMode('Challenge')}>
            <Trophy />
            Challenge
          </button>
        </div>
        <p className="hint" aria-live="polite">
          {mode === 'Relax'
            ? 'No timer or score. Peek as often as you like.'
            : 'Timed play. Earn bonuses for fewer moves, placement streaks and finishing without a peek.'}
        </p>
        {playing && <p className="warning">Starting a puzzle clears your current table.</p>}
        <button className="start" onClick={() => start({ picture, size, hard, mode })}>
          Start puzzle <ArrowRight />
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
