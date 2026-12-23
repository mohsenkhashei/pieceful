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

type Point = [number, number]
type Edge = Point[]
export interface Piece {
  id: number
  x: number
  y: number
  sides: Edge[]
  neighbors: number[]
}

// Each edge is a sequence of cubic Béziers. Reversing all control points
// gives the other piece the exact same cut, including the neck.
export function cut(size: Size, seed: number) {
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
    const p = (u: number, v: number): Point => [dx * u - dy * v, dy * u + dx * v]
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
    side.map(([u, v]): Point => [u - x, v - y]).reverse()
  const pieces: Piece[] = []
  for (let id = 0; id < size; id++) {
    const col = id % cols,
      row = Math.floor(id / cols)
    const sides = [
      row ? reverse(pieces[id - cols].sides[2], -w, 0) : edge(w, 0, true),
      edge(0, h, col === cols - 1),
      edge(-w, 0, row === rows - 1),
      col ? reverse(pieces[id - 1].sides[1], 0, h) : edge(0, -h, true),
    ]
    const neighbors = [id - cols, id + 1, id + cols, id - 1].filter((_, i) => sides[i].length > 2)
    pieces.push({ id, x: col * w, y: row * h, sides, neighbors })
  }
  return { pieces, w, h, cols, rows }
}

export type Cut = ReturnType<typeof cut>
// An island shares one translation from its solved coordinates.
export type Group = { ids: number[]; x: number; y: number }

export class Puzzle {
  readonly fixed: Group = { ids: [], x: 0, y: 0 }
  readonly groups: Group[]
  constructor(
    readonly layout: Cut,
    positions: { x: number; y: number }[],
  ) {
    this.groups = positions.map(({ x, y }, id) => ({ ids: [id], x, y }))
  }

  drop(group: Group) {
    if (group === this.fixed) return group
    const { pieces, w, h } = this.layout
    let distance = Math.min(w, h) * 0.28
    let target: Group | undefined
    if (Math.hypot(group.x, group.y) <= distance) {
      target = this.fixed
    } else {
      for (const id of group.ids) {
        for (const neighbor of pieces[id].neighbors) {
          const other = this.groups[neighbor]
          if (other === group) continue
          const gap = Math.hypot(group.x - other.x, group.y - other.y)
          if (gap <= distance) {
            target = other
            distance = gap
          }
        }
      }
    }
    if (!target) return group
    for (const id of group.ids) {
      this.groups[id] = target
      target.ids.push(id)
    }
    return target
  }
}
