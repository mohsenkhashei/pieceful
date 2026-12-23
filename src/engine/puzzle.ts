export const sizes = {
  50: [10, 5],
  100: [10, 10],
  200: [20, 10],
  500: [25, 20],
  1000: [40, 25],
} as const
export type Size = keyof typeof sizes
export const WIDTH = 1536,
  HEIGHT = 1024

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

type ControlPoint = [number, number]
type Edge = ControlPoint[]
export interface Piece {
  id: number
  x: number
  y: number
  sides: Edge[]
  neighbors: number[]
}

// Each edge is a sequence of cubic Béziers. Reversing all control points
// gives the other piece the exact same cut, including the neck.
export function cut(size: Size, seed: number, drawEdges = true) {
  const rand = random(seed)
  const [cols, rows] = sizes[size]
  const w = WIDTH / cols,
    h = HEIGHT / rows
  function edge(dx: number, dy: number, flat: boolean): Edge {
    if (flat)
      return [
        [0, 0],
        [dx, dy],
      ]
    const c = 0.42 + rand() * 0.16
    const s = ((0.9 + rand() * 0.2) * Math.min(w, h)) / Math.hypot(dx, dy)
    const d = (rand() > 0.5 ? 1 : -1) * s
    const bend = (rand() - 0.5) * 0.09
    const p = (u: number, v: number): ControlPoint => [dx * u - dy * v, dy * u + dx * v]
    const knob = (u: number, v: number) => p(c + s * u, d * v)
    return [
      p(0, 0),
      p(0.18, bend),
      knob(-0.048, -0.08),
      knob(-0.077, 0.054),
      knob(-0.184, 0.262),
      knob(0.184, 0.262),
      knob(0.077, 0.054),
      knob(0.048, -0.08),
      p(0.82, -bend),
      p(1, 0),
    ]
  }
  const reverse = (side: Edge, x: number, y: number): Edge =>
    side.map(([u, v]): ControlPoint => [u - x, v - y]).reverse()
  const pieces: Piece[] = []
  for (let id = 0; id < size; id++) {
    const col = id % cols,
      row = Math.floor(id / cols)
    const sides = drawEdges
      ? [
          row ? reverse(pieces[id - cols].sides[2], -w, 0) : edge(w, 0, true),
          edge(0, h, col === cols - 1),
          edge(-w, 0, row === rows - 1),
          col ? reverse(pieces[id - 1].sides[1], 0, h) : edge(0, -h, true),
        ]
      : []
    const connected = [row > 0, col < cols - 1, row < rows - 1, col > 0]
    const neighbors = [id - cols, id + 1, id + cols, id - 1].filter((_, i) => connected[i])
    pieces.push({ id, x: col * w, y: row * h, sides, neighbors })
  }
  return { pieces, w, h, cols, rows }
}

export type Cut = ReturnType<typeof cut>
export type Point = { x: number; y: number }
export type Group = Point & { ids: number[]; turn: number; tray?: string }
export const EDGES = 'Edges'

export function rotate({ x, y }: Point, turns: number): Point {
  switch (((turns % 4) + 4) % 4) {
    case 1:
      return { x: -y, y: x }
    case 2:
      return { x: -x, y: -y }
    case 3:
      return { x: y, y: -x }
    default:
      return { x, y }
  }
}

// All members share the same rigid transform from the solved picture.
export function turnAround(group: Group, pivot: Point, turns: number) {
  const delta = rotate({ x: group.x - pivot.x, y: group.y - pivot.y }, turns)
  group.x = pivot.x + delta.x
  group.y = pivot.y + delta.y
  group.turn = (group.turn + turns + 4) % 4
}

export type PuzzleState = { fixed: number[]; groups: Group[]; trays: string[] }

export function validateLayout({ fixed, groups, trays }: PuzzleState, count: number) {
  if (
    !Array.isArray(fixed) ||
    !Array.isArray(groups) ||
    !Array.isArray(trays) ||
    fixed.length > count ||
    groups.length > count ||
    trays.some((n) => typeof n !== 'string' || !n.trim() || n.length > 24) ||
    new Set(trays).size !== trays.length ||
    groups.some(
      (g) =>
        !Array.isArray(g.ids) ||
        !g.ids.length ||
        g.ids.length > count ||
        !Number.isFinite(g.x) ||
        !Number.isFinite(g.y) ||
        ![0, 1, 2, 3].includes(g.turn) ||
        (g.tray !== undefined && !trays.includes(g.tray)),
    )
  )
    throw new Error('Invalid saved piece layout')
  const ids = [...fixed, ...groups.flatMap((g) => g.ids)]
  if (
    ids.length !== count ||
    new Set(ids).size !== count ||
    ids.some((id) => !Number.isInteger(id) || id < 0 || id >= count)
  )
    throw new Error('Invalid saved piece layout')
}

export class Puzzle {
  fixed: Group = { ids: [], x: 0, y: 0, turn: 0 }
  readonly groups: Group[]
  trays: string[] = []
  constructor(
    readonly layout: Cut,
    positions: Point[],
    rotationSeed?: number,
  ) {
    const rand = random(rotationSeed ?? 0)
    this.groups = positions.map(({ x, y }, id) => {
      const group = { ids: [id], x, y, turn: 0 }
      if (rotationSeed !== undefined) {
        const piece = layout.pieces[id]
        turnAround(
          group,
          { x: x + piece.x + layout.w / 2, y: y + piece.y + layout.h / 2 },
          Math.floor(rand() * 4),
        )
      }
      return group
    })
  }

  snapshot(): PuzzleState {
    return {
      fixed: [...this.fixed.ids],
      groups: [...new Set(this.groups)]
        .filter((g) => g !== this.fixed)
        .map((g) => ({ ...g, ids: [...g.ids] })),
      trays: [...this.trays],
    }
  }

  restore(state: PuzzleState) {
    validateLayout(state, this.groups.length)
    const { fixed, groups, trays } = structuredClone(state)
    this.trays = trays
    this.fixed.ids = fixed
    for (const group of [this.fixed, ...groups]) {
      for (const id of group.ids) this.groups[id] = group
    }
  }

  lift(id: number, separate = false) {
    const source = this.groups[id]
    if (source === this.fixed) {
      source.ids.splice(source.ids.indexOf(id), 1)
    } else if (!separate || source.ids.length === 1 || source.tray) {
      return source
    } else {
      // Removing a bridge may leave several disconnected groups.
      const remaining = new Set(source.ids)
      remaining.delete(id)
      for (const first of remaining) {
        const part = { ...source, ids: [first] }
        remaining.delete(first)
        for (const member of part.ids) {
          this.groups[member] = part
          for (const next of this.layout.pieces[member].neighbors) {
            if (remaining.delete(next)) part.ids.push(next)
          }
        }
      }
    }
    const single = { ...source, ids: [id] }
    this.groups[id] = single
    return single
  }

  collectEdges() {
    if (!this.trays.includes(EDGES)) this.trays.unshift(EDGES)
    for (const piece of this.layout.pieces) {
      const group = this.groups[piece.id]
      if (group !== this.fixed && piece.neighbors.length < 4) group.tray = EDGES
    }
  }

  drop(group: Group, blocked?: Group) {
    if (group === this.fixed || group.tray) return group
    const { pieces, w, h } = this.layout
    let distance = Math.min(w, h) * 0.28
    let target: Group | undefined
    const aligned = new Set<Group>()
    if (group.turn === 0 && Math.hypot(group.x, group.y) <= distance) {
      target = this.fixed
    } else {
      for (const id of group.ids) {
        for (const neighbor of pieces[id].neighbors) {
          const other = this.groups[neighbor]
          if (other === group || other === blocked || other.tray || other.turn !== group.turn)
            continue
          const gap = Math.hypot(group.x - other.x, group.y - other.y)
          if (gap <= distance) {
            if (target?.x !== other.x || target.y !== other.y) aligned.clear()
            aligned.add(other)
            target = other
            distance = gap
          }
        }
      }
    }
    if (!target) return group
    // Returning a bridge reconnects all the parts still aligned on the table.
    aligned.delete(target)
    aligned.add(group)
    for (const part of aligned) {
      for (const id of part.ids) {
        this.groups[id] = target
        target.ids.push(id)
      }
    }
    return target
  }
}
