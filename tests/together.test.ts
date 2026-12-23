import { expect, it } from 'vitest'
import { applyMove, type Board, type Move } from '../src/engine/together'
import { initial } from '../worker/rules'
import { validateLayout } from '../src/engine/puzzle'

const config = {
  size: 50,
  src: '/coast.webp',
  width: 1280,
  height: 740,
  seed: 1234,
  hard: true,
  mode: 'Relax',
} as const
const start = (): Board => ({
  puzzle: initial(config, config.seed).puzzle,
  order: Array.from({ length: config.size }, (_, i) => i),
  revision: 0,
})
const drop = (piece: number, x = 0, blocked?: number): Move => ({
  kind: 'drop',
  piece,
  x,
  y: 0,
  separate: false,
  turn: 0,
  blocked,
})
it('keeps held neighbors separate and restores shared groups, rotation, trays and pile order', () => {
  const board = start()
  const moves: Move[] = [
    drop(0, 500),
    drop(1, 500, 0),
    drop(1, 500),
    { kind: 'tray', name: 'Blue' },
    { kind: 'drop', piece: 0, x: 0, y: 0, separate: false, turn: 1, tray: 'Blue' },
    drop(1),
  ]
  moves.forEach((move, i) => {
    applyMove(board, config, move)
    validateLayout(board.puzzle, 50)
    if (i === 1) expect(board.puzzle.groups.length).toBe(50)
    if (i === 2) expect(board.puzzle.groups.length).toBe(49)
    if (i === 4)
      expect(board.puzzle.groups[0]).toMatchObject({ ids: [0, 1], tray: 'Blue', turn: 1 })
  })
  expect(board.order.slice(-2)).toEqual([0, 1])
  expect(board.puzzle.fixed).toEqual([0, 1])
  const peer: Board = JSON.parse(JSON.stringify(board))
  for (const player of [board, peer]) {
    applyMove(player, config, drop(0, 900))
    applyMove(player, config, { kind: 'edges' })
  }
  expect(board).toEqual(peer)
  expect(board.puzzle.fixed).toEqual([1])
  expect(board.puzzle.groups[0].tray).toBe('Edges')
  expect(board.revision).toBe(8)
})

it('persists only accepted moves and honors both grips after room hibernation', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const { PuzzleRoom } = await import('../worker/room')
  const db = new DatabaseSync(':memory:')
  const sql = {
    exec(query: string, ...values: (string | number)[]) {
      const rows = db.prepare(query).all(...values)
      return { toArray: () => rows }
    },
  }
  const socket = (role: string) => {
    let seat = { role, expires: Date.now() + 60000, second: 0, messages: 0 }
    const messages: { kind: string }[] = []
    return {
      messages,
      readyState: 1,
      send: (raw: string) => messages.push(JSON.parse(raw)),
      serializeAttachment: (value: typeof seat) => {
        seat = value
      },
      deserializeAttachment: () => structuredClone(seat),
    }
  }
  const host = socket('host'),
    partner = socket('partner')
  const context = {
    storage: { sql, transactionSync: (write: () => void) => write() },
    getWebSockets: (role: string) => [role === 'host' ? host : partner],
  } as unknown as ConstructorParameters<typeof PuzzleRoom>[0]
  let room = new PuzzleRoom(context)
  sql.exec('INSERT INTO current VALUES(1,?,?)', JSON.stringify(config), JSON.stringify(start()))
  room = new PuzzleRoom(context)
  const send = (ws: typeof host, move: object) =>
    room.webSocketMessage(
      ws as unknown as Parameters<typeof room.webSocketMessage>[0],
      JSON.stringify(move),
    )
  const grab = { kind: 'grab', revision: 0, piece: 0, x: 900, y: 0, turn: 0, separate: false }
  send(host, grab)
  room = new PuzzleRoom(context)
  send(partner, grab)
  expect(partner.messages.at(-1)?.kind).toBe('denied')
  send(partner, drop(0))
  send(partner, { ...grab, piece: 1 })
  send(host, drop(0))
  room = new PuzzleRoom(context)
  send(partner, drop(1))
  expect(sql.exec('SELECT seq,actor,placed FROM moves ORDER BY seq').toArray()).toEqual([
    { seq: 1, actor: 'host', placed: 1 },
    { seq: 2, actor: 'partner', placed: 2 },
  ])
  const [row] = sql.exec('SELECT board FROM current').toArray()
  expect(JSON.parse(String(row.board)).puzzle.fixed).toEqual([0, 1])
  db.close()
})
