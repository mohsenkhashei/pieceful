'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Waves,
  CloudRain,
  Trees,
  MoonStar,
  Volume2,
  Music2,
  Check,
  ChevronLeft,
  ChevronRight,
  Frame,
  Layers,
  Images,
  CircleHelp,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Scan,
  X,
  Puzzle,
  Expand,
} from 'lucide-react'
import { WindowView, scenes, type Scene } from '../atmosphere/WindowView'
import { createSound } from '../atmosphere/sound'
import { Session, timeLabel, type Result } from '../engine/session'
import { Gallery, Setup, Credit, ChallengeStats, type GameOptions, type Picture } from './Gallery'
import { EDGES } from '../engine/puzzle'
import type { start } from '../engine/table'

import type { TrayState } from '../engine/trays'

type Panel = 'help' | 'setup' | 'trays' | 'peek' | 'settings' | 'finish'
export default function Game() {
  const [scene, setScene] = useState<Scene>('sea')
  const SceneIcon = { sea: Waves, rain: CloudRain, forest: Trees, city: MoonStar }[scene]
  const [ambient, setAmbient] = useState(false)
  const [effects, setEffects] = useState(true)
  const [result, setResult] = useState<Result>()
  const sound = useRef<ReturnType<typeof createSound> | null>(null)
  useEffect(() => {
    const audio = createSound()
    sound.current = audio
    document.addEventListener('visibilitychange', audio.visibility)
    return () => {
      document.removeEventListener('visibilitychange', audio.visibility)
      audio.close()
      sound.current = null
    }
  }, [])
  const host = useRef<HTMLDivElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [trays, setTrays] = useState<TrayState>({ names: [], page: 0, pages: 1 })
  const [name, setName] = useState('')
  const [outline, setOutline] = useState(true)
  const active = trays.names.find((t) => t.name === trays.active)
  const duplicate = [EDGES, ...trays.names.map((t) => t.name)].some(
    (n) => n.toLowerCase() === name.trim().toLowerCase(),
  )
  const table = useRef<Awaited<ReturnType<typeof start>>>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)
  const [panel, setPanel] = useState<Panel>('help')
  const [full, setFull] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [zoom, setZoom] = useState(100)
  const [placed, setPlaced] = useState(0)
  const [game, setGame] = useState<GameOptions & { seed: number; session: Session }>()
  const [selected, setSelected] = useState<Picture>()
  const [browsing, setBrowsing] = useState(true)
  const challenge = game?.mode === 'Challenge'
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    setFull(document.fullscreenEnabled)
    document.addEventListener('fullscreenchange', () => setExpanded(!!document.fullscreenElement), {
      signal,
    })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (!game) return
    const controller = new AbortController()
    const signal = controller.signal
    async function init(options: NonNullable<typeof game>) {
      const engine = await import('../engine/table')
      if (signal.aborted) return
      const instance = await engine.start(
        host.current!,
        {
          ...options,
          onSnap: (finished) => {
            sound.current?.snap(finished)
          },
          onFinish: (summary) => {
            clearTimeout(timer.current)
            setResult(summary)
            setPanel('finish')
            dialog.current?.showModal()
          },
          onPlaced: setPlaced,
          onZoom: setZoom,
          dock: dock.current!,
          onTrays: setTrays,
        },
        signal,
      )
      if (!instance || signal.aborted) return
      table.current = instance
      setStatus('ready')
    }
    init(game).catch((error) => {
      if (!signal.aborted) {
        console.error(error)
        setStatus('error')
      }
    })
    return () => {
      clearTimeout(timer.current)
      controller.abort()
      table.current = undefined
    }
  }, [game])

  function show(which: Panel, picture?: Picture) {
    if (challenge && game && placed < game.size && (which === 'peek' || picture === game.picture))
      game.session.peek()
    setSelected(picture)
    setPanel(which)
    setName('')
    if (which === 'peek') {
      timer.current = window.setTimeout(() => dialog.current?.close(), 4000)
    }
    dialog.current?.showModal()
  }
  function openTray(name: string) {
    dialog.current?.close()
    table.current?.tray(name)
  }
  function browse() {
    dialog.current?.close()
    setBrowsing(true)
  }
  function restart(options: GameOptions) {
    setBrowsing(false)
    dialog.current?.close()
    setStatus('loading')
    setZoom(100)
    setPlaced(0)
    setResult(undefined)
    setTrays({ names: [], page: 0, pages: 1 })
    setOutline(true)
    setGame({
      ...options,
      session: new Session(),
      seed: crypto.getRandomValues(new Uint32Array(1))[0],
    })
  }
  return (
    <main data-scene={scene}>
      <WindowView scene={scene} />
      <h1 className="brand pill">
        <Puzzle size={28} fill="currentColor" strokeWidth={1.5} />
        Pieceful
      </h1>
      <div className="tools">
        <button
          className="pill sceneButton"
          aria-label="Scenes and sound"
          title="Scenes and sound"
          onClick={() => show('settings')}
        >
          <SceneIcon />
          <span>{scenes[scene]}</span>
          <ChevronDown size={16} />
        </button>
        <button
          className="pill"
          title="How to play"
          aria-label="How to play"
          onClick={() => show('help')}
        >
          <CircleHelp />
        </button>
        {full && (
          <button
            className="pill"
            title="Full screen"
            aria-label={expanded ? 'Exit full screen' : 'Full screen'}
            onClick={() =>
              expanded ? document.exitFullscreen() : document.documentElement.requestFullscreen()
            }
          >
            {expanded ? <Minimize /> : <Maximize />}
          </button>
        )}
      </div>
      {browsing && (
        <Gallery
          resume={game ? () => setBrowsing(false) : undefined}
          choose={(picture) => show('setup', picture)}
        />
      )}
      {game && (
        <div style={{ visibility: browsing ? 'hidden' : 'visible' }} inert={browsing}>
          <div
            ref={host}
            className="table"
            onPointerDownCapture={() => sound.current?.activate()}
          />
          {status === 'loading' && (
            <div className="notice pill" role="status">
              Pouring pieces…
            </div>
          )}
          {status === 'error' && (
            <div className="notice pill" role="alert">
              Couldn’t load the table. Check WebGL and reload.{' '}
              <button onClick={() => restart(game)}>Retry</button>
            </div>
          )}
          {challenge && (
            <ChallengeStats
              session={game.session}
              points={placed === game.size && result ? result.score : placed * 10}
            />
          )}
          <button
            className="print"
            aria-label={`Peek at ${game.picture.title}`}
            title="Peek for four seconds"
            onClick={() => show('peek')}
          >
            <img src={game.picture.thumb} alt="" />
            <span>{game.picture.title}</span>
            <Expand size={16} />
          </button>
          <div ref={dock} className="dock" hidden={!trays.active}>
            <div className="trayHead">
              <button aria-label="Switch tray" onClick={() => show('trays')}>
                <strong>{active?.name}</strong>
                <ChevronDown />
              </button>
              <span role="status">
                {active?.count} {active?.count === 1 ? 'piece' : 'pieces'}
              </span>
              <div className="spacer" />
              {trays.pages > 1 && (
                <>
                  <button
                    aria-label="Previous tray page"
                    disabled={!trays.page}
                    onClick={() => table.current?.flip(-1)}
                  >
                    <ChevronLeft />
                  </button>
                  <span>
                    {trays.page + 1}/{trays.pages}
                  </span>
                  <button
                    aria-label="Next tray page"
                    disabled={trays.page + 1 >= trays.pages}
                    onClick={() => table.current?.flip(1)}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
              <button aria-label="Close tray" onClick={() => table.current?.tray()}>
                <X />
              </button>
            </div>
            {active?.count === 0 && <span className="dropHint">Drag pieces here</span>}
          </div>
          <div className="toolbar">
            <div className="actions pill">
              <button
                aria-label="Edges"
                title="Collect loose edge pieces"
                onClick={() => table.current?.tray(EDGES, true)}
              >
                <Frame />
                <span>Edges</span>
              </button>
              <button aria-label="Trays" title="Sorting trays" onClick={() => show('trays')}>
                <Layers />
                <span>Trays</span>
              </button>
            </div>
            <div className="progress pill" role="status">
              <svg viewBox="0 0 26 26" aria-hidden="true">
                <circle cx="13" cy="13" r="10" />
                <circle
                  cx="13"
                  cy="13"
                  r="10"
                  pathLength="100"
                  strokeDasharray={`${(100 * placed) / game.size} 100`}
                />
              </svg>
              {placed === game.size ? (
                <button onClick={() => show('finish')} disabled={!result}>
                  Complete!
                </button>
              ) : (
                <span>
                  {placed} <i>/</i> {game.size.toLocaleString('en-US')} <em>placed</em>
                </span>
              )}
            </div>
            <div className="zoom pill">
              <button
                aria-label="Zoom out"
                title="Zoom out"
                disabled={zoom <= 35}
                onClick={() => table.current?.zoom(1 / 1.25)}
              >
                <Minus />
              </button>
              <output>{zoom}%</output>
              <button
                aria-label="Zoom in"
                title="Zoom in"
                disabled={zoom >= 1000}
                onClick={() => table.current?.zoom(1.25)}
              >
                <Plus />
              </button>
              <button
                aria-label="Fit table"
                title="Fit table"
                onClick={() => table.current?.reset()}
              >
                <Scan />
              </button>
            </div>
          </div>
          <button className="size pill" aria-label="Puzzle gallery" onClick={browse}>
            <Images />
            <span>Gallery</span>
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="title"
        className={panel === 'peek' && game ? 'picture peek' : panel}
        onClose={() => {
          clearTimeout(timer.current)
          setSelected(undefined)
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <article>
          <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
          {panel === 'setup' && selected ? (
            <Setup
              key={selected.src}
              picture={selected}
              playing={!!game && placed < game.size}
              start={restart}
            />
          ) : panel === 'settings' ? (
            <>
              <h2 id="title">Scenes and sound</h2>
              <div className="sceneChoices">
                {(Object.keys(scenes) as Scene[]).map((key) => (
                  <button
                    key={key}
                    aria-pressed={scene === key}
                    onClick={() => {
                      if (scene !== key) {
                        setScene(key)
                        sound.current?.ambient(key, ambient)
                      }
                    }}
                  >
                    <img src={'/scenes/' + key + '.webp'} alt="" />
                    <span>{scenes[key]}</span>
                    {scene === key && <Check size={18} />}
                  </button>
                ))}
              </div>
              <label className="soundRow">
                <Music2 size={19} />
                Ambient sound
                <input
                  type="checkbox"
                  role="switch"
                  checked={ambient}
                  onChange={(e) => {
                    setAmbient(e.target.checked)
                    sound.current?.ambient(scene, e.target.checked)
                  }}
                />
              </label>
              <label className="soundRow">
                <Volume2 size={19} />
                Sound effects
                <input
                  type="checkbox"
                  role="switch"
                  checked={effects}
                  onChange={(e) => {
                    setEffects(e.target.checked)
                    sound.current?.enableEffects(e.target.checked)
                  }}
                />
              </label>
            </>
          ) : panel === 'finish' && result && game ? (
            <div className="celebration">
              <img src={game.picture.src} alt={game.picture.title} />
              <h2 id="title">Puzzle complete</h2>
              <p>
                {game.picture.title} · {game.size.toLocaleString('en-US')} pieces
              </p>
              {challenge && (
                <>
                  <dl>
                    <div>
                      <dt>Time</dt>
                      <dd>{timeLabel(result.seconds)}</dd>
                    </div>
                    <div>
                      <dt>Moves</dt>
                      <dd>{result.moves.toLocaleString('en-US')}</dd>
                    </div>
                    <div>
                      <dt>Score</dt>
                      <dd>{result.score.toLocaleString('en-US')}</dd>
                    </div>
                  </dl>
                  <p className="bonuses">
                    Efficiency +{result.efficiency} · No peek +{result.noPeek} · Best streak of{' '}
                    {result.bestStreak} +{result.streakBonus}
                  </p>
                </>
              )}
              <Credit picture={game.picture} />
              <button className="start" onClick={() => dialog.current?.close()}>
                View puzzle
              </button>
              <button className="again" onClick={browse}>
                New puzzle
              </button>
            </div>
          ) : panel === 'trays' ? (
            <>
              <h2 id="title">Sorting trays</h2>
              <p>Open a tray, then drag pieces in or out.</p>
              {trays.names.map((t) => (
                <button key={t.name} className="trayRow" onClick={() => openTray(t.name)}>
                  <Layers />
                  {t.name}
                  <span>{t.count}</span>
                  <ChevronRight />
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (name.trim() && !duplicate) openTray(name.trim())
                }}
              >
                <label htmlFor="trayName">New tray</label>
                <div className="trayForm">
                  <input
                    id="trayName"
                    placeholder="Sky, flowers, rooftops…"
                    maxLength={24}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <button className="start" disabled={!name.trim() || duplicate}>
                    Create
                  </button>
                </div>
                {duplicate && (
                  <p className="hint" role="alert">
                    Choose another name. This one is already in use.
                  </p>
                )}
              </form>
            </>
          ) : panel === 'peek' && game ? (
            <>
              <h2 id="title">{game.picture.title}</h2>
              <div className="countdown" />
              <img src={game.picture.src} alt={game.picture.title + ' puzzle reference'} />
              <Credit picture={game.picture} />
            </>
          ) : (
            <>
              <h2 id="title">How to play</h2>
              <p>
                <b>Pick up a piece</b> and drag it near its outline or next to a matching piece.
                Drag a placed piece to lift it out, even after finishing. Loose groups move
                together. Hold a piece briefly before dragging to separate it from a group.
              </p>
              <p>
                <b>Drag the table</b> to look around. Pinch, scroll or double-tap the table to zoom.
                Use the <Scan size={16} /> button to bring everything back into view.
              </p>
              <p>
                <b>Tap the photo</b> at the bottom left to see the full picture for four seconds.
              </p>
              <p>
                <b>Make a pile</b> by overlapping loose pieces. Use Edges to collect the border or
                Trays to sort your own groups.
              </p>
              <p>
                <b>In Hard mode</b>, tap or right-click a piece to rotate it. On touch, hold it with
                one finger and twist with a second.
              </p>
              <p>
                <b>Scenes and sound</b> changes the view outside and controls the ambience and
                puzzle sounds separately.
              </p>
              <p>
                <b>Challenge</b> starts the timer on your first pickup. Earn ten points per placed
                piece. Finish with fewer moves, no peeks and consecutive placements to earn bonuses.
                Opening the same picture in the gallery also counts as a peek.
              </p>
              {game && (
                <label className="outlines">
                  <input
                    type="checkbox"
                    checked={outline}
                    onChange={(e) => {
                      setOutline(e.target.checked)
                      table.current?.outlines(e.target.checked)
                    }}
                  />{' '}
                  Show piece outlines
                </label>
              )}
              <p className="hint">This build doesn’t save progress yet.</p>
            </>
          )}
        </article>
      </dialog>
    </main>
  )
}
