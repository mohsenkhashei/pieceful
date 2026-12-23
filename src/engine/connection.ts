import { applyMove, type Board, type Grip, type Position, type Room, type Update } from './together'

export type Presence = 'Connecting' | 'Waiting' | 'Together' | 'Reconnecting' | 'Opened elsewhere'

export function connect(
  room: Room,
  signal: AbortSignal,
  hooks: {
    status: (status: Presence) => void
    notice: (message: string) => void
    display: (board: Board, initial: boolean) => void
    holding: (grip?: Grip & Position) => void
    cancel: () => void
  },
) {
  let socket: WebSocket
  let board: Board | undefined
  let active: Position | undefined
  let saving = false
  let locked = false
  let watchdog = 0
  let last = 0
  let retry = 0
  let delay = 500
  function send(message: object) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }
  function open() {
    if (signal.aborted) return
    const url = new URL('/api/rooms/socket?id=' + room.id, location.origin)
    url.protocol = 'wss:'
    socket = new WebSocket(url)
    watchdog = window.setTimeout(() => socket.close(), 15000)
    socket.onmessage = ({ data }) => {
      if (signal.aborted) return
      const m: Update = JSON.parse(data)
      if (m.kind === 'ready') {
        clearTimeout(watchdog)
        board = m.board
        delay = 500
        hooks.display(board, true)
      } else if (m.kind === 'presence') {
        hooks.holding()
        hooks.status(m.online ? 'Together' : 'Waiting')
      } else if (m.kind === 'locked') locked = true
      else if (m.kind === 'holding') hooks.holding(m.grip)
      else if (m.kind === 'denied') {
        active = undefined
        clearTimeout(watchdog)
        saving = false
        hooks.cancel()
        hooks.display(board!, false)
        hooks.notice(m.reason)
      } else if (m.kind === 'saved') {
        applyMove(board!, room, m.move)
        if (m.mine) {
          clearTimeout(watchdog)
          saving = false
        }
        if ((!active || locked) && !saving) hooks.display(board!, false)
      }
    }
    socket.onclose = ({ code }) => {
      if (signal.aborted) return
      clearTimeout(watchdog)
      const unsaved = saving || active
      board = undefined
      saving = false
      active = undefined
      hooks.cancel()
      hooks.holding()
      if (unsaved) hooks.notice('Connection lost. Check your last move when the table reconnects.')
      if (code === 4001) return hooks.status('Opened elsewhere')
      hooks.status('Reconnecting')
      retry = window.setTimeout(open, delay)
      delay = Math.min(delay * 2, 10000)
    }
  }
  window.addEventListener('offline', () => socket.close(), { signal })
  open()
  const keep = window.setInterval(() => {
    if (active) send({ kind: 'drag', ...active })
  }, 5000)
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(watchdog)
      clearTimeout(retry)
      clearInterval(keep)
      socket.close()
    },
    { once: true },
  )
  function save(message: object) {
    saving = true
    watchdog = window.setTimeout(() => socket.close(), 12000)
    send(message)
  }
  function canEdit() {
    return !!board && !saving && !active && socket.readyState === WebSocket.OPEN
  }
  return {
    canEdit,
    sort(name: string, edges: boolean) {
      save(edges ? { kind: 'edges' } : { kind: 'tray', name })
    },
    grab(piece: number, separate: boolean, g: Position) {
      const { x, y, turn } = g
      active = { x, y, turn }
      locked = false
      last = 0
      send({ kind: 'grab', piece, separate, ...active, revision: board!.revision })
    },
    drag({ x, y, turn }: Position) {
      if (!active) return
      active = { x, y, turn }
      const now = performance.now()
      if (now - last < 70) return
      last = now
      send({ kind: 'drag', ...active })
    },
    release(g?: Position & { tray?: string }) {
      if (!active) return
      active = undefined
      if (g) {
        const { x, y, turn, tray } = g
        save({ kind: 'drop', x, y, turn, tray })
      } else {
        send({ kind: 'cancel' })
        hooks.display(board!, false)
      }
    },
  }
}
