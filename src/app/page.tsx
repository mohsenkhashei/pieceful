'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  BookOpen,
  Waves,
  CloudRain,
  Trees,
  MoonStar,
  Snowflake,
  Flower2,
  Orbit,
  Sunset,
  Focus,
  Smartphone,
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
  Users,
  UserRoundPlus,
} from 'lucide-react'
import { WindowView, scenes, type Scene } from '../atmosphere/WindowView'
import sceneCredits from '../atmosphere/credits.json'
import { createSound } from '../atmosphere/sound'
import { Session, timeLabel, type Result } from '../engine/session'
import { Gallery, Setup, Credit, ChallengeStats, type GameOptions, type Picture } from './Gallery'
import { EDGES } from '../engine/puzzle'
import type { TableState, start } from '../engine/table'

import type { TrayState } from '../engine/trays'

import pictures from './gallery.json'
import archive from './archive.json'
import { boardKey, dayNumber } from '../saves/challenge'
import { Leaderboard } from './Leaderboard'
import { configured, Library } from '../saves/library'
import { api, hosted } from '../saves/journal'
import { Progress } from './Progress'

import type { Room } from '../engine/together'
import type { Presence } from '../engine/connection'
import { Invite, Tables, roomPicture } from './Together'

type Panel =
  | 'join'
  | 'tables'
  | 'invite'
  | 'progress'
  | 'help'
  | 'setup'
  | 'trays'
  | 'peek'
  | 'settings'
  | 'finish'
type GameState = GameOptions & {
  id: string
  seed: number
  room?: Room
  pour?: { width: number; height: number }
  session: Session
  saved?: TableState
}

function restore(library: Library): GameState | undefined {
  const { table, plays } = library.profile
  if (!table) return
  const { id, src, size, mode, hard, seed, daily } = plays[table.id]
  const picture = [...pictures, ...archive].find((pic) => pic.src === src)
  if (!picture) return
  return {
    picture,
    id,
    seed,
    daily,
    size,
    mode,
    hard,
    saved: table.state,
    session: new Session(table.state.session),
  }
}

export default function Pieceful() {
  const [library, setLibrary] = useState<Library>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current: Library | undefined
    let stopped = false
    let unsubscribe: (() => void) | undefined
    async function open(next: Library) {
      if (stopped) return
      const copyGuest = !!next.user && current?.user === null
      current?.stop()
      current = next
      setLibrary(undefined)
      try {
        await next.open(copyGuest)
      } catch {
        if (!stopped && current === next) setFailed(true)
        return
      }
      if (!stopped && current === next) setLibrary(next)
    }
    if (configured && !hosted) {
      import('../saves/cloud')
        .then((cloud) => {
          if (!stopped) unsubscribe = cloud.watch((user) => void open(new Library(user, cloud)))
        })
        .catch(() => open(new Library(null)))
    } else void open(new Library(null))
    return () => {
      stopped = true
      unsubscribe?.()
      current?.stop()
    }
  }, [])
  if (!library)
    return (
      <main>
        <div className="notice pill" role="status">
          {failed ? (
            <button onClick={() => location.reload()}>Couldn’t open your account. Retry</button>
          ) : (
            'Opening your table…'
          )}
        </div>
      </main>
    )
  return <Game key={library.user?.uid ?? 'guest'} library={library} />
}

function Game({ library }: { library: Library }) {
  const [game, setGame] = useState<GameState | undefined>(() => restore(library))
  const [, refresh] = useState(0)
  const [saveStatus, setSaveStatus] = useState(library.status)
  useEffect(() => {
    library.notify = () => setSaveStatus(library.status)
    library.journal.notify = () => refresh((n) => n + 1)
    const reconnect = () => {
      void library.flush()
      void library.journal.flush()
    }
    const signOut = (event: StorageEvent) => {
      if (event.key === 'pieceful:logout') location.replace('/')
    }
    if (library.journal.player?.google) window.addEventListener('storage', signOut)
    window.addEventListener('online', reconnect)
    return () => {
      library.journal.notify = () => {}
      library.notify = () => {}
      window.removeEventListener('storage', signOut)
      window.removeEventListener('online', reconnect)
    }
  }, [library])
  const [preferences] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('pieceful:room') ?? 'null')
      if (typeof saved?.scene === 'string' && Object.hasOwn(scenes, saved.scene))
        return {
          scene: saved.scene as Scene,
          ambient: saved.ambient === true,
          effects: saved.effects !== false,
          focus: saved.focus === true,
        }
    } catch {
      /* Device storage is optional. */
    }
    return { scene: 'sea' as Scene, ambient: false, effects: true, focus: false }
  })
  const [scene, setScene] = useState(preferences.scene)
  const SceneIcon = {
    sea: Waves,
    rain: CloudRain,
    forest: Trees,
    city: MoonStar,
    snow: Snowflake,
    blossom: Flower2,
    aurora: Orbit,
    dusk: Sunset,
  }[scene]
  const credit = Object.hasOwn(sceneCredits, scene)
    ? sceneCredits[scene as keyof typeof sceneCredits]
    : undefined
  const [phone] = useState(
    () => matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600,
  )
  const [focus, setFocus] = useState(phone || preferences.focus)
  const [rotateHint, setRotateHint] = useState(false)
  const savedFocus = phone ? preferences.focus : focus
  const [ambient, setAmbient] = useState(preferences.ambient)
  const [effects, setEffects] = useState(preferences.effects)
  useEffect(() => {
    try {
      localStorage.setItem(
        'pieceful:room',
        JSON.stringify({ scene, ambient, effects, focus: savedFocus }),
      )
    } catch {
      /* Keep playing without preferences. */
    }
  }, [scene, ambient, effects, savedFocus])
  const [result, setResult] = useState<Result | undefined>(() =>
    game && game.saved?.puzzle.fixed.length === game.size
      ? game.session.finish(game.size, performance.now())
      : undefined,
  )
  const sound = useRef<ReturnType<typeof createSound> | null>(null)
  useEffect(() => {
    const audio = createSound()
    if (!preferences.effects) audio.enableEffects(false)
    if (preferences.ambient) audio.ambient(preferences.scene, true)
    sound.current = audio
    document.addEventListener('visibilitychange', audio.visibility)
    return () => {
      document.removeEventListener('visibilitychange', audio.visibility)
      audio.close()
      sound.current = null
    }
  }, [preferences])
  const host = useRef<HTMLDivElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [trays, setTrays] = useState<TrayState>({ names: [], page: 0, pages: 1 })
  const [name, setName] = useState('')
  const [outline, setOutline] = useState(game?.saved?.outline ?? true)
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
  const [day, setDay] = useState<string>()
  const [selected, setSelected] = useState<Picture>()
  const [browsing, setBrowsing] = useState(!game)
  const [presence, setPresence] = useState<Presence>('Connecting')
  const [paired, setPaired] = useState(false)
  const [notice, setNotice] = useState('')
  const [invite, setInvite] = useState<string>()
  const room = game?.room
  const canInvite = presence === 'Waiting' && !paired
  const roomLabel = canInvite
    ? 'Invite a friend'
    : presence === 'Waiting'
      ? 'Playing solo'
      : presence
  useEffect(() => {
    if (!library.journal.player?.google) return
    function incoming() {
      const id = /^#together=([0-9a-f-]{36})$/.exec(location.hash)?.[1]
      if (id) {
        setInvite(id)
        setPanel('join')
        dialog.current?.showModal()
      }
    }
    incoming()
    window.addEventListener('hashchange', incoming)
    return () => window.removeEventListener('hashchange', incoming)
  }, [library])
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(timeout)
  }, [notice])
  const challenge = game?.mode === 'Challenge'
  const canFocus = !browsing && status === 'ready'
  const focused = focus && (canFocus || (phone && !browsing && status === 'loading'))
  function openTable() {
    if (phone) setFocus(true)
    setBrowsing(false)
  }
  useEffect(() => {
    if (!phone || !canFocus) {
      setRotateHint(false)
      return
    }
    const portrait = matchMedia('(orientation: portrait)')
    setRotateHint(portrait.matches)
    const dismiss = () => setRotateHint(false)
    portrait.addEventListener('change', dismiss, { once: true })
    return () => portrait.removeEventListener('change', dismiss)
  }, [phone, canFocus, game])
  useEffect(() => {
    if (!canFocus) return
    function shortcut(e: KeyboardEvent) {
      if (dialog.current?.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'Escape') setFocus(false)
      if (e.key.toLowerCase() === 'f') setFocus((value) => !value)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [canFocus])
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
    async function init(options: GameState) {
      const { id, seed, picture, hard, mode, size, daily } = options
      const engine = await import('../engine/table')
      if (signal.aborted) return
      const instance = await engine.start(
        host.current!,
        {
          ...options,
          phone,
          onPresence: (value) => {
            setPresence(value)
            if (value === 'Together') setPaired(true)
          },
          onNotice: setNotice,
          onAction: (seq, action, count) => library.journal.append(id, seq, action, count),
          onSave: (snapshot, edited, closing) =>
            library.save(
              { id, seed, src: picture.src, hard, mode, size, daily },
              snapshot,
              edited,
              closing,
            ),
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
          toolbar: toolbar.current!,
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
  }, [game, library, phone])

  function show(which: Panel, picture?: Picture) {
    if (game && (which === 'peek' || picture === game.picture)) {
      if (challenge && placed < game.size) game.session.peek()
      table.current?.peek()
    }
    if (which === 'progress') table.current?.save(false)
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
    if (room) {
      history.replaceState(null, '', '/')
      const solo = restore(library)
      setGame(solo)
      setResult(
        solo && solo.saved?.puzzle.fixed.length === solo.size
          ? solo.session.finish(solo.size, performance.now())
          : undefined,
      )
      setOutline(solo?.saved?.outline ?? true)
      setStatus('loading')
    }
    setBrowsing(true)
  }
  function enterRoom(next: Room) {
    if (!dialog.current?.open) return
    const picture = roomPicture(next)
    if (!picture) throw Error('Picture unavailable. Reload and try again.')
    table.current?.save(false)
    history.replaceState(null, '', '/#together=' + next.id)
    setPresence('Connecting')
    setPaired(next.paired)
    setNotice('')
    setStatus('loading')
    setResult(undefined)
    setOutline(true)
    openTable()
    setGame({ ...next, room: next, picture, mode: 'Relax', session: new Session(), pour: next })
    dialog.current.close()
  }
  async function restart(options: GameOptions, together: boolean) {
    if (!library.canStart(options.picture.src)) throw Error('Guest picture limit reached.')
    // Keep the same landscape spread through rotation and server replay.
    const pour =
      phone || together
        ? { width: 1280, height: 740 }
        : {
            width: window.innerWidth,
            height: Math.max(
              1,
              window.innerHeight -
                (document.querySelector<HTMLElement>('.window')?.offsetHeight ?? 0),
            ),
          }
    if (together) {
      const { size, mode, hard, picture } = options
      return enterRoom(await api<Room>('rooms', { src: picture.src, size, mode, hard, ...pour }))
    }
    const run = hosted
      ? await library.journal.start({
          src: options.picture.src,
          size: options.size,
          mode: options.mode,
          hard: options.hard,
          daily: options.daily,
          ...pour,
        })
      : undefined
    if (!dialog.current?.open) return
    openTable()
    dialog.current?.close()
    setStatus('loading')
    setZoom(100)
    setPlaced(0)
    setResult(undefined)
    setTrays({ names: [], page: 0, pages: 1 })
    setOutline(true)
    table.current?.save(false)
    setGame({
      ...options,
      pour: run || phone ? pour : undefined,
      id: run?.id ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
      session: new Session(),
      seed:
        run?.seed ??
        (options.daily ? dayNumber(options.daily) : crypto.getRandomValues(new Uint32Array(1))[0]),
    })
  }
  return (
    <main data-scene={scene} data-focus={focused || undefined} data-phone={phone || undefined}>
      {!focused && <WindowView scene={scene} />}
      {room ? (
        <button
          className="brand pill sharedStatus"
          title={roomLabel}
          aria-label={'Puzzle Together · ' + roomLabel}
          onClick={() => show('invite')}
        >
          {canInvite ? <UserRoundPlus /> : <Users />}
          <span>{roomLabel}</span>
          <i className={presence === 'Together' ? 'jade' : 'clay'} />
        </button>
      ) : (
        <h1 className="brand pill">
          <Puzzle size={28} fill="currentColor" strokeWidth={1.5} />
          Pieceful
        </h1>
      )}
      {room && (notice || presence === 'Reconnecting' || presence === 'Opened elsewhere') && (
        <div role="status" className="notice pill roomNotice">
          {notice ||
            (presence === 'Opened elsewhere'
              ? 'Table opened on another screen.'
              : 'Reconnecting to your table…')}
          {!notice && <button onClick={() => location.reload()}>Reload</button>}
        </div>
      )}
      <div className="tools">
        {canFocus && (
          <button
            className="pill focusButton"
            aria-label={focused ? 'Exit focus mode' : 'Focus mode'}
            aria-keyshortcuts="F"
            title={focused ? 'Exit focus mode (Esc)' : 'Focus mode (F)'}
            onClick={() => setFocus(!focus)}
          >
            {focused ? <X /> : <Focus />}
            <span>{focused ? 'Exit focus' : 'Focus'}</span>
          </button>
        )}
        <button
          className="pill progressButton"
          title="My progress and account"
          aria-label="My progress"
          onClick={() => show('progress')}
        >
          <BookOpen />
          <span>My progress</span>
        </button>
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
      {saveStatus === 'Saving unavailable' && (
        <div className="saveWarning pill" role="alert">
          Can’t save on this device
        </div>
      )}
      {browsing && (
        <Gallery
          tables={() => show('tables')}
          resume={game ? openTable : undefined}
          library={library}
          choose={(picture, daily) => {
            setDay(daily)
            show('setup', picture)
          }}
        />
      )}
      {game && (
        <div style={{ visibility: browsing ? 'hidden' : 'visible' }} inert={browsing}>
          <div
            ref={host}
            className="table"
            onPointerDownCapture={() => {
              if (rotateHint) setRotateHint(false)
              sound.current?.activate()
            }}
          />
          {rotateHint && focused && (
            <div className="rotateHint pill">
              <Smartphone aria-hidden="true" size={23} />
              <span role="status">Rotate your phone to landscape for a wider view.</span>
              <button onClick={() => setRotateHint(false)}>Got it</button>
            </div>
          )}
          {status === 'loading' && (
            <div className="notice pill" role="status">
              Pouring pieces…
            </div>
          )}
          {status === 'error' && (
            <div className="notice pill" role="alert">
              Couldn’t load the table. Check WebGL and reload.{' '}
              <button onClick={() => location.reload()}>Retry</button>
            </div>
          )}
          {challenge && !focused && (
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
          <div ref={toolbar} className="toolbar" inert={status !== 'ready'}>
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
        className={
          panel === 'progress' ? 'journal' : panel === 'peek' && game ? 'picture peek' : panel
        }
        onClose={() => {
          if (dialog.current?.open) return
          clearTimeout(timer.current)
          if (panel === 'join' && !room) history.replaceState(null, '', '/')
          setSelected(undefined)
          setPanel('help')
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <article>
          <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
          {panel === 'invite' && room ? (
            <Invite room={{ ...room, paired }} status={presence} />
          ) : panel === 'join' || panel === 'tables' ? (
            <Tables invite={panel === 'join' ? invite : undefined} open={enterRoom} />
          ) : panel === 'progress' ? (
            <Progress library={library} />
          ) : panel === 'setup' && selected ? (
            <Setup
              key={selected.src}
              picture={selected}
              daily={day}
              library={library}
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
              {credit && (
                <small className="credit sceneCredit">
                  {credit.location} ·{' '}
                  <a href={credit.source} target="_blank" rel="noreferrer">
                    {credit.author}
                  </a>
                  {' · '}
                  <a href={credit.licenseUrl} target="_blank" rel="noreferrer">
                    {credit.license}
                  </a>
                  {' · Cropped'}
                </small>
              )}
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
              {room && <p>Shared table saved</p>}
              {hosted && !room && <p role="status">{library.journal.verdict(game.id)}</p>}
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
                  <Leaderboard
                    library={library}
                    board={boardKey({ ...game, src: game.picture.src })}
                    time={library.profile.plays[game.id]?.finished}
                  />
                </>
              )}
              {game.daily && (
                <p className="hint">
                  {library.profile.plays[game.id]?.onTime
                    ? 'Daily puzzle complete · Streak saved'
                    : 'Finished after midnight UTC · Saved to your collection'}
                </p>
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
                <b>Focus mode</b> hides the view and controls. Press F to toggle it, or use the
                button in the top right to return. Open trays stay available.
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
              <p className="hint">
                Your current table saves automatically. Open My progress to see your collection and
                account.
              </p>
            </>
          )}
        </article>
      </dialog>
    </main>
  )
}
