'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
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
import { sizes, type Size } from '../engine/puzzle'
import type { start } from '../engine/table'

type Panel = 'help' | 'picture' | 'size'
export default function Game() {
  const host = useRef<HTMLDivElement>(null)
  const table = useRef<Awaited<ReturnType<typeof start>>>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)
  const [panel, setPanel] = useState<Panel>('help')
  const [full, setFull] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [zoom, setZoom] = useState(100)
  const [placed, setPlaced] = useState(0)
  const [game, setGame] = useState<{ size: Size; seed: number }>({ size: 50, seed: 248 })
  const [size, setSize] = useState<Size>(50)
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    setFull(document.fullscreenEnabled)
    document.addEventListener('fullscreenchange', () => setExpanded(!!document.fullscreenElement), {
      signal,
    })
    async function init() {
      const engine = await import('../engine/table')
      if (signal.aborted) return
      const instance = await engine.start(
        host.current!,
        { ...game, onPlaced: setPlaced, onZoom: setZoom },
        signal,
      )
      if (!instance || signal.aborted) return
      table.current = instance
      setStatus('ready')
    }
    init().catch((error) => {
      if (!signal.aborted) {
        console.error(error)
        setStatus('error')
      }
    })
    return () => {
      controller.abort()
      table.current = undefined
    }
  }, [game])

  function show(which: Panel) {
    setPanel(which)
    setSize(game.size)
    dialog.current?.showModal()
  }
  function restart() {
    dialog.current?.close()
    setStatus('loading')
    setZoom(100)
    setPlaced(0)
    setGame({ size, seed: crypto.getRandomValues(new Uint32Array(1))[0] })
  }
  return (
    <main>
      <div ref={host} className="table" />
      {status === 'loading' && (
        <div className="notice pill" role="status">
          Pouring pieces…
        </div>
      )}
      {status === 'error' && (
        <div className="notice pill" role="alert">
          Couldn’t load the table. Check WebGL and reload. <button onClick={restart}>Retry</button>
        </div>
      )}
      <h1 className="brand pill">
        <Puzzle size={28} fill="currentColor" strokeWidth={1.5} />
        Pieceful
      </h1>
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
          'Complete!'
        ) : (
          <span>
            {placed} <i>/</i> {game.size.toLocaleString('en-US')} <em>placed</em>
          </span>
        )}
      </div>
      <div className="tools">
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
      <button
        className="print"
        aria-label="View Amalfi Coast reference"
        onClick={() => show('picture')}
      >
        <img src="/coast.webp" alt="Colourful hillside houses by the sea" />
        <span>Amalfi Coast</span>
        <Expand size={16} />
      </button>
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
        <button aria-label="Fit table" title="Fit table" onClick={() => table.current?.reset()}>
          <Scan />
        </button>
      </div>
      <button
        className="size pill"
        aria-label="Choose puzzle size or restart"
        onClick={() => show('size')}
      >
        <Puzzle />
        <span>
          {game.size.toLocaleString('en-US')} <em>pieces</em>
        </span>
        <ChevronDown size={17} />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="title"
        className={panel}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <article>
          <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
          {panel === 'picture' ? (
            <>
              <h2 id="title">Amalfi Coast</h2>
              <img src="/coast.webp" alt="Amalfi Coast puzzle reference" />
            </>
          ) : panel === 'help' ? (
            <>
              <h2 id="title">How to play</h2>
              <p>
                <b>Pick up a piece</b> and drag it near its spot on the picture or next to a
                matching piece. Connected pieces move together.
              </p>
              <p>
                <b>Drag the table</b> to look around. Pinch, scroll or double-tap the table to zoom.
                Use the <Scan size={16} /> button to bring everything back into view.
              </p>
              <p>
                <b>Tap the photo</b> for a closer look. The counter tracks pieces placed in the
                frame.
              </p>
              <p className="hint">This build doesn’t save progress yet.</p>
            </>
          ) : (
            <>
              <h2 id="title">New puzzle</h2>
              <p>Choose how many pieces to pour.</p>
              <div className="choices">
                {Object.keys(sizes).map((n) => (
                  <button key={n} aria-pressed={size === +n} onClick={() => setSize(+n as Size)}>
                    {(+n).toLocaleString('en-US')}
                  </button>
                ))}
              </div>
              <p className="hint">Starting over will clear your current table.</p>
              <button className="start" onClick={restart}>
                Start puzzle
              </button>
            </>
          )}
        </article>
      </dialog>
    </main>
  )
}
