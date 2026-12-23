import { expect, it } from 'vitest'
import { HEIGHT, cut, Puzzle, sizes, turnAround, EDGES, type Size } from '../src/engine/puzzle'
import { scatter, tableView } from '../src/engine/layout'

it('reproduces a cut and changes with the seed', () => {
  expect(cut(50, 1)).toEqual(cut(50, 1))
  expect(cut(50, 1)).not.toEqual(cut(50, 2))
})

it('has flat borders and matching curves at every seam', () => {
  const { pieces, w, h, cols, rows } = cut(1000, 9)
  for (const { id, sides } of pieces) {
    const col = id % cols,
      row = Math.floor(id / cols)
    expect(sides.map((s) => s.length === 2)).toEqual([
      !row,
      col === cols - 1,
      row === rows - 1,
      !col,
    ])
    for (const dir of [1, 2]) {
      if (sides[dir].length === 2) continue
      const next = pieces[id + (dir === 1 ? 1 : cols)]
      const opposite = [...next.sides[(dir + 2) % 4]].reverse()
      sides[dir].forEach(([x, y], i) => {
        expect(x).toBeCloseTo(opposite[i][0] - (dir === 2 ? w : 0))
        expect(y).toBeCloseTo(opposite[i][1] + (dir === 1 ? h : 0))
      })
    }
  }
})

it('merges only neighbours, then anchors the whole group', () => {
  const layout = cut(50, 42)
  const puzzle = new Puzzle(
    layout,
    layout.pieces.map(({ id }) => ({ x: id * 100, y: 500 })),
  )
  const [a, b, c] = puzzle.groups
  a.x = c.x
  expect(puzzle.drop(a)).toBe(a)
  a.x = b.x + 10
  expect(puzzle.drop(a)).toBe(b)
  expect(puzzle.groups[0]).toBe(b)
  b.x = 3
  b.y = 4
  expect(puzzle.drop(b)).toBe(puzzle.fixed)
  expect(puzzle.fixed.ids).toEqual([1, 0])
})

it('pours all pieces into the viewport', () => {
  for (const [width, height] of [
    [390, 844],
    [1366, 768],
    [667, 375],
    [320, 568],
  ]) {
    for (const size of Object.keys(sizes)) {
      const layout = cut(Number(size) as Size, 23)
      const positions = scatter(layout, 23, width, height)
      expect(new Set(positions.map(({ x }, id) => x + layout.pieces[id].x)).size).toBe(+size)
    }
  }
})

it('requires equal rotations for neighbours and upright groups for the frame', () => {
  const layout = cut(50, 42)
  const puzzle = new Puzzle(
    layout,
    layout.pieces.map(({ id }) => ({ x: 200 * id, y: 400 })),
  )
  const [a, b] = puzzle.groups
  b.x = a.x
  turnAround(a, a, 1)
  expect(puzzle.drop(a)).toBe(a)
  turnAround(b, b, 1)
  expect(puzzle.drop(a)).toBe(b)
  b.x = b.y = 0
  expect(puzzle.drop(b)).toBe(b)
  turnAround(b, b, -1)
  expect(puzzle.drop(b)).toBe(puzzle.fixed)
  expect(puzzle.fixed.ids).toEqual([1, 0])
})

it('collects loose edges without moving placed pieces', () => {
  const layout = cut(50, 123)
  const puzzle = new Puzzle(
    layout,
    layout.pieces.map(({ id }) => ({ x: 200 * id, y: 0 })),
  )
  const { groups } = puzzle
  puzzle.drop(groups[0])
  groups[11].x = groups[1].x
  puzzle.drop(groups[11])
  puzzle.collectEdges()
  expect(groups.filter((g) => g.tray === EDGES)).toHaveLength(26)
  expect(groups[0].tray).toBeUndefined()
  expect(groups[11].tray).toBe(EDGES)
  groups[12].x = groups[11].x
  expect(puzzle.drop(groups[12])).toBe(groups[12])
  expect(groups[0]).toBe(puzzle.fixed)
  expect(groups[11]).toBe(groups[1])
  expect(groups[12].tray).toBeUndefined()
})

it('lifts just one placed piece and splits disconnected neighbours after removal', () => {
  const layout = cut(50, 123)
  const puzzle = new Puzzle(
    layout,
    layout.pieces.map(({ id }) => ({ x: id * 500, y: 300 })),
  )
  const { groups } = puzzle
  groups[1].x = groups[2].x = 0
  puzzle.drop(groups[1])
  puzzle.drop(groups[2])
  expect(groups[0]).toBe(groups[2])
  const middle = puzzle.lift(1, true)
  expect(groups[0]).not.toBe(groups[2])
  expect(middle.ids).toEqual([1])
  puzzle.drop(middle)
  expect(groups[0]).toBe(groups[2])
  groups[0].y = 0
  puzzle.drop(groups[0])
  const single = puzzle.lift(1)
  expect([...puzzle.fixed.ids].sort()).toEqual([0, 2])
  single.y = 500
  expect(puzzle.drop(single)).toBe(single)
  expect(groups[0]).toBe(puzzle.fixed)
  expect(groups[2]).toBe(puzzle.fixed)
  single.y = 0
  expect(puzzle.drop(single)).toBe(puzzle.fixed)
  expect(puzzle.fixed.ids).toHaveLength(3)
})

it('keeps the board between the tray and bottom controls in both orientations', () => {
  for (const [width, height, tray, toolbar] of [
    [568, 254, 96, 196],
    [667, 309, 96, 251],
    [320, 502, 110, 392],
    [390, 751, 110, 641],
    [1440, 808, 132, 722],
  ]) {
    const { base, centerY } = tableView(width, height, tray, toolbar)
    const half = (HEIGHT * base) / 2
    expect(centerY - half).toBeGreaterThanOrEqual(tray + 8)
    expect(centerY + half).toBeLessThanOrEqual(toolbar - 9)
  }
})
