import { cut, Puzzle, sizes, type PuzzleState, type Size } from '../src/engine/puzzle'
import { scatter } from '../src/engine/layout'
import { Session, type SessionState } from '../src/engine/session'
import type { Action } from '../src/engine/actions'
import { dayNumber, utcDay } from '../src/saves/challenge'
import pictures from '../src/app/gallery.json'

export type Start = {
  src: string
  size: Size
  hard: boolean
  mode: 'Relax' | 'Challenge'
  daily?: string
  width: number
  height: number
}
export type State = {
  puzzle: PuzzleState
  session: SessionState
  rapid: number
  exact: number
}
export function validStart(input: Start, now: number) {
  return (
    input &&
    Number.isInteger(input.size) &&
    Object.hasOwn(sizes, input.size) &&
    typeof input.hard === 'boolean' &&
    ['Relax', 'Challenge'].includes(input.mode) &&
    [input.width, input.height].every((n) => Number.isInteger(n) && n >= 1 && n <= 16384) &&
    pictures.some((p) => p.src === input.src) &&
    (input.daily === undefined ||
      (input.daily === utcDay(now) &&
        pictures[dayNumber(input.daily) % pictures.length].src === input.src))
  )
}
export function initial(input: Start, seed: number): State {
  const layout = cut(input.size, seed, false)
  const puzzle = new Puzzle(
    layout,
    scatter(layout, seed ^ 751, input.width, input.height),
    input.hard ? seed ^ 204 : undefined,
  )
  return { puzzle: puzzle.snapshot(), session: new Session().snapshot(0), rapid: 0, exact: 0 }
}

export function validAction(a: Action, size: number, hard: boolean) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false
  if (a.kind === 'peek' || a.kind === 'edges') return Object.keys(a).length === 1
  return (
    a.kind === 'drop' &&
    Object.keys(a).length === 7 &&
    Number.isInteger(a.piece) &&
    a.piece >= 0 &&
    a.piece < size &&
    [a.x, a.y].every((n) => Number.isFinite(n) && Math.abs(n) < 1e8) &&
    Number.isInteger(a.turn) &&
    a.turn >= 0 &&
    a.turn <= (hard ? 3 : 0) &&
    typeof a.tray === 'boolean' &&
    typeof a.separate === 'boolean'
  )
}

// Replay the physical move against the saved layout. Never accept a client score or solved flag.
export function replay(state: State, size: Size, seed: number, action: Action, delta: number) {
  const session = new Session(state.session)
  if (action.kind === 'peek') session.peek()
  else {
    const layout = cut(size, seed, false)
    const puzzle = new Puzzle(layout, layout.pieces)
    puzzle.restore(state.puzzle)
    if (action.kind === 'edges') puzzle.collectEdges()
    else {
      const group = puzzle.lift(action.piece, action.separate)
      Object.assign(group, {
        x: action.x,
        y: action.y,
        turn: action.turn,
        tray: action.tray ? 'Sorted' : undefined,
      })
      if (action.tray && !puzzle.trays.includes('Sorted')) puzzle.trays.push('Sorted')
      puzzle.drop(group)
      const placed = puzzle.fixed.ids.length
      session.move(placed)
      state.rapid = delta < 110 ? state.rapid + 1 : 0
      state.exact =
        placed > state.puzzle.fixed.length && action.x === 0 && action.y === 0 ? state.exact + 1 : 0
    }
    state.puzzle = puzzle.snapshot()
  }
  state.session = session.snapshot(0)
  const placed = state.puzzle.fixed.length
  return {
    placed,
    moves: state.session.moves,
    score: placed === size ? session.finish(size, 0).score : null,
    review: state.rapid >= 8 || state.exact >= 6,
  }
}
