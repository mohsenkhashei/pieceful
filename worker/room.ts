import type { DurableObjectState, WebSocket } from '@cloudflare/workers-types'
import {
  applyMove,
  type Board,
  type Grip,
  type Move,
  type Position,
  type RoomConfig,
  type Update,
} from '../src/engine/together'
import { initial } from './rules'

declare const WebSocketPair: typeof import('@cloudflare/workers-types').WebSocketPair

type Seat = {
  role: string
  expires: number
  second: number
  messages: number
  grip?: Grip & Position
  until: number
}
const seat = (ws: WebSocket): Seat => ws.deserializeAttachment()
const send = (ws: WebSocket | undefined, update: Update) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(update))
}

export class PuzzleRoom {
  private board?: Board
  private room!: RoomConfig
  constructor(private ctx: DurableObjectState) {
    const sql = ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS current (id INTEGER PRIMARY KEY, config TEXT, board TEXT)')
    sql.exec(
      'CREATE TABLE IF NOT EXISTS moves (seq INTEGER PRIMARY KEY, actor TEXT, at INTEGER, action TEXT, placed INTEGER)',
    )
    const row = sql
      .exec<{ config: string; board: string }>('SELECT config,board FROM current')
      .toArray()[0]
    if (row) {
      this.room = JSON.parse(row.config)
      this.board = JSON.parse(row.board)
    }
  }

  private active(role: string) {
    const ws = this.ctx.getWebSockets(role).find((ws) => ws.readyState === 1)
    if (ws && seat(ws).expires <= Date.now()) {
      ws.close(4002, 'Refresh session')
      return
    }
    return ws
  }

  fetch(request: Request) {
    const role = request.headers.get('role')!
    if (!this.board) {
      const config = decodeURIComponent(request.headers.get('config')!)
      this.room = JSON.parse(config)
      const { puzzle } = initial({ ...this.room, mode: 'Relax' }, this.room.seed)
      this.board = {
        puzzle,
        order: Array.from({ length: this.room.size }, (_, i) => i),
        revision: 0,
      }
      this.ctx.storage.sql.exec(
        'INSERT INTO current VALUES(1,?,?)',
        config,
        JSON.stringify(this.board),
      )
    }
    this.active(role)?.close(4001, 'Table opened on another screen')
    const [client, ws] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(ws, [role])
    ws.serializeAttachment({
      role,
      expires: Number(request.headers.get('expires')),
      until: 0,
      second: 0,
      messages: 0,
    })
    const peer = this.active(role === 'host' ? 'partner' : 'host')
    send(ws, { kind: 'ready', board: this.board })
    send(ws, { kind: 'presence', online: !!peer })
    if (peer) {
      send(peer, { kind: 'presence', online: true })
      if (seat(peer).grip) send(ws, { kind: 'holding', grip: seat(peer).grip })
    }
    return new Response(null, { status: 101, webSocket: client } as ResponseInit)
  }

  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 512) return ws.close(1008, 'Invalid move')
    let m
    try {
      m = JSON.parse(raw)
    } catch {
      return ws.close(1008, 'Invalid move')
    }
    if (!m || typeof m !== 'object') return ws.close(1008, 'Invalid move')
    const player = seat(ws)
    const now = Date.now()
    if (ws !== this.active(player.role)) return
    const second = Math.floor(now / 1000)
    if (player.second !== second) {
      player.second = second
      player.messages = 0
    }
    if (++player.messages > 50) return ws.close(1008, 'Too many messages')
    ws.serializeAttachment(player)
    let peer = this.active(player.role === 'host' ? 'partner' : 'host')
    if (peer && seat(peer).grip && seat(peer).until < now) {
      peer.close(4002, 'Pickup expired')
      peer = undefined
      send(ws, { kind: 'presence', online: false })
    }
    const other = peer && seat(peer).grip
    const board = this.board!
    const { groups, trays } = board.puzzle
    const release = () => {
      player.grip = undefined
      ws.serializeAttachment(player)
      send(peer, { kind: 'holding' })
    }
    const reject = (reason: string) => {
      release()
      send(ws, { kind: 'denied', reason })
    }
    if (m.kind === 'cancel') return release()
    const { x, y, turn, piece, separate, tray, name } = m
    const valid =
      Number.isFinite(x) &&
      Math.abs(x) < 1e8 &&
      Number.isFinite(y) &&
      Math.abs(y) < 1e8 &&
      Number.isInteger(turn) &&
      turn >= 0 &&
      turn <= (this.room.hard ? 3 : 0)
    if (m.kind === 'grab' || m.kind === 'drag') {
      if (!valid) return reject('Invalid position')
      if (m.kind === 'grab') {
        if (
          !Number.isInteger(piece) ||
          piece < 0 ||
          piece >= this.room.size ||
          typeof separate !== 'boolean' ||
          player.grip
        )
          return reject('Invalid pickup')
        if (m.revision !== board.revision) return reject('Table changed. Pick up the piece again.')
        if (
          other &&
          (piece === other.piece ||
            groups.some((g) => g.ids.includes(piece) && g.ids.includes(other.piece)))
        )
          return reject('Your friend is holding that piece.')
        player.grip = { piece, separate, x, y, turn }
        send(ws, { kind: 'locked' })
      } else if (!player.grip) return
      Object.assign(player.grip, { x, y, turn })
      player.until = now + 15000
      ws.serializeAttachment(player)
      return send(peer, { kind: 'holding', grip: player.grip })
    }
    let move: Move
    if (m.kind === 'drop') {
      if (!player.grip) return
      if (!valid || (tray !== undefined && !trays.includes(tray))) return reject('Invalid drop')
      move = { kind: 'drop', ...player.grip, x, y, turn, tray, blocked: other?.piece }
      release()
    } else if (m.kind === 'edges' && !player.grip) {
      if (other) return reject('Wait for your friend to put their piece down.')
      move = { kind: 'edges' }
    } else if (m.kind === 'tray' && !player.grip) {
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 24 ||
        trays.length >= 100 ||
        ['Edges', ...trays].some((n) => n.toLowerCase() === name.trim().toLowerCase())
      )
        return reject('Choose a different tray name (100 trays maximum).')
      move = { kind: 'tray', name: name.trim() }
    } else return reject('Invalid move')
    const next = { ...board }
    applyMove(next, this.room, move)
    this.ctx.storage.transactionSync(() => {
      const sql = this.ctx.storage.sql
      sql.exec(
        'INSERT INTO moves VALUES(?,?,?,?,?)',
        next.revision,
        player.role,
        now,
        JSON.stringify(move),
        next.puzzle.fixed.length,
      )
      sql.exec('UPDATE current SET board=? WHERE id=1', JSON.stringify(next))
    })
    this.board = next
    send(ws, { kind: 'saved', move, mine: true })
    send(peer, { kind: 'saved', move, mine: false })
  }

  webSocketClose(ws: WebSocket, code: number) {
    const { role } = seat(ws)
    if (code !== 1006) ws.close()
    const current = this.active(role)
    if (!current || ws === current)
      send(this.active(role === 'host' ? 'partner' : 'host'), { kind: 'presence', online: false })
  }
  webSocketError(ws: WebSocket) {
    ws.close(1011, 'Reconnect')
    this.webSocketClose(ws, 1006)
  }
}
