import { cut, Puzzle, type Point, type PuzzleState, type Size } from './puzzle'

export type RoomConfig = {
  src: string
  size: Size
  hard: boolean
  seed: number
  width: number
  height: number
}
export type Room = RoomConfig & {
  id: string
  host: boolean
  paired: boolean
}
export type Position = Point & { turn: number }
export type Grip = { piece: number; separate: boolean }
export type Move =
  | ({ kind: 'drop'; tray?: string; blocked?: number } & Grip & Position)
  | { kind: 'edges' }
  | { kind: 'tray'; name: string }
export type Board = { puzzle: PuzzleState; order: number[]; revision: number }
export type Update =
  | { kind: 'ready'; board: Board }
  | { kind: 'locked' }
  | { kind: 'presence'; online: boolean }
  | { kind: 'holding'; grip?: Grip & Position }
  | { kind: 'saved'; move: Move; mine: boolean }
  | { kind: 'denied'; reason: string }

// Apply the identical, server-ordered moves on both screens and in room storage.
export function applyMove(board: Board, room: RoomConfig, move: Move) {
  const layout = cut(room.size, room.seed, false)
  const puzzle = new Puzzle(layout, layout.pieces)
  puzzle.restore(board.puzzle)
  if (move.kind === 'edges') puzzle.collectEdges()
  else if (move.kind === 'tray') puzzle.trays.push(move.name)
  else {
    const group = puzzle.lift(move.piece, move.separate)
    const { x, y, turn, tray } = move
    const sameTray = tray && group.tray === tray
    Object.assign(group, { x, y, turn, tray })
    puzzle.drop(group, move.blocked === undefined ? undefined : puzzle.groups[move.blocked])
    if (!sameTray) {
      const raised = new Set(group.ids)
      board.order = board.order.filter((id) => !raised.has(id)).concat(group.ids)
    }
  }
  board.puzzle = puzzle.snapshot()
  board.revision++
}
