import { boardKey, dailyStreak, personalBests } from '../src/saves/challenge'
import { it, expect } from 'vitest'
import { Puzzle, cut, turnAround } from '../src/engine/puzzle'
import { Session } from '../src/engine/session'
import {
  checkpoint,
  empty,
  merge,
  progress,
  readProfile,
  recoverProfile,
  type Play,
} from '../src/saves/profile'
import type { TableState } from '../src/engine/table'

function sample() {
  const layout = cut(50, 42)
  const puzzle = new Puzzle(
    layout,
    layout.pieces.map(() => ({ x: 400, y: 100 })),
  )
  puzzle.drop(puzzle.groups[0])
  Object.assign(puzzle.groups[49], { x: 0, y: 0 })
  puzzle.drop(puzzle.groups[49])
  puzzle.trays.push('Sky')
  puzzle.groups[18].tray = 'Sky'
  turnAround(puzzle.groups[18], { x: 0, y: 0 }, 1)
  const session = new Session()
  session.resume(100)
  session.move(1)
  session.peek()
  const state: TableState = {
    session: session.snapshot(3550),
    puzzle: puzzle.snapshot(),
    active: 'Sky',
    page: 0,
    camera: { x: -100, y: 66, zoom: 3 },
    outline: false,
    order: layout.pieces.map((p) => p.id).reverse(),
  }
  const play: Play = {
    id: 'one',
    size: 50,
    src: '/coast.webp',
    seed: 42,
    hard: true,
    mode: 'Challenge',
  }
  return { play, state, layout }
}

it('round trips shared groups, fixed pieces, tray rotations, table order and active time', () => {
  const { play, state, layout } = sample()
  const profile = readProfile(
    JSON.parse(JSON.stringify(checkpoint(empty(), play, state, true, 100))),
  )
  const saved = profile.table!.state
  const puzzle = new Puzzle(layout, layout.pieces)
  puzzle.restore(saved.puzzle)
  expect(puzzle.groups[0]).toBe(puzzle.groups[1])
  expect(puzzle.groups[49]).toBe(puzzle.fixed)
  expect(puzzle.groups[18]).toMatchObject({ tray: 'Sky', turn: 1 })
  expect(saved).toEqual(state)
  const resumed = new Session(saved.session)
  expect(resumed.seconds(999999)).toBe(3)
  resumed.resume(10000)
  expect(resumed.finish(50, 11550)).toMatchObject({ seconds: 5, noPeek: 0, moves: 1 })
  saved.puzzle.fixed.push(1)
  expect(() => puzzle.restore(saved.puzzle)).toThrow()
  saved.order[2] = saved.order[0]
  expect(() => readProfile(profile)).toThrow()
})

it('retains finishes across devices, ignores clock-only writes and counts a solved cut once', () => {
  const { play, state } = sample()
  const first = checkpoint(empty(), play, state, true, 100)
  const other = checkpoint(empty(), { ...play, id: 'two' }, state, true, 200)
  const idle = checkpoint(first, play, state, false, 300)
  expect(merge(other, idle).table?.id).toBe('two')
  const solved = { ...state, puzzle: { ...state.puzzle, groups: [], fixed: state.order } }
  const finish = checkpoint(first, play, solved, true, 110)
  const again = checkpoint(
    finish,
    play,
    { ...solved, session: { ...state.session, elapsed: 6000 } },
    true,
    120,
  )
  const stats = progress(merge(other, again))
  expect(stats.completed).toHaveLength(1)
  expect(stats.best[0].finished).toBe(3450)
  expect(stats.seconds).toBe(9)
  expect(stats.nextSize).toBe(100)
})

it('keeps the first finish, separates board rankings and ignores late daily results', () => {
  const { play, state } = sample()
  state.puzzle.fixed = state.order
  const day = '2026-12-21'
  const daily = { ...play, daily: day }
  const first = checkpoint(empty(), daily, state, true, Date.parse(day))
  const changed = checkpoint(
    first,
    daily,
    { ...state, session: { ...state.session, peeked: false } },
    true,
    Date.parse(day),
  )
  expect(changed.plays.one.clean).toBe(false)
  const profile = merge(first, changed)
  const better = { ...profile.plays.one, score: 950, finished: 5000, id: 'two' }
  profile.plays.two = better
  profile.plays.three = { ...better, hard: false, id: 'three', onTime: false }
  profile.plays.four = { ...better, mode: 'Relax', size: 500, id: 'four' }
  const best = personalBests(profile)
  expect(best.size).toBe(3)
  expect(best.get(boardKey(play))).toEqual({ score: 950, ms: 5000 })
  expect(best.get(boardKey(daily))?.ms).toBe(3450)
  expect(best.has(boardKey({ ...daily, hard: false }))).toBe(false)
})

it('counts consecutive UTC daily finishes once per day and retains a best streak across gaps', () => {
  const { play, state } = sample()
  state.puzzle.fixed = state.order
  let profile = empty()
  for (const day of [20, 21, 21, 22, 24]) {
    const daily = '2026-12-' + day
    profile = checkpoint(
      profile,
      { ...play, daily, id: daily + '-' + Object.keys(profile.plays).length },
      state,
      true,
      Date.parse(daily),
    )
  }
  expect(dailyStreak(profile, '2026-12-25')).toEqual({ current: 1, best: 3 })
  expect(dailyStreak(profile, '2026-12-26')).toEqual({ current: 0, best: 3 })
})

it('rejects invalid record fields before merging saves or constructing board paths', () => {
  for (const fields of [
    { id: '__proto__' },
    { mode: 'Invalid' },
    { daily: '2026-02-31' },
    { src: '/gallery/not/a-picture.webp' },
    { score: 998 },
    { size: '50' },
  ]) {
    const { play, state } = sample()
    const bad = checkpoint(empty(), Object.assign(play, fields), state, true, 1)
    expect(() => recoverProfile(bad)).toThrow('Invalid play record')
  }
})

it('retains history when a damaged table cannot be restored', () => {
  const { play, state } = sample()
  const profile = checkpoint(empty(), play, state, true, 100)
  state.puzzle.fixed.push(state.puzzle.groups[0].ids[0])
  expect(() => readProfile(profile)).toThrow('Invalid saved piece layout')
  expect(recoverProfile(profile)).toEqual({ version: 1, plays: profile.plays })
  state.puzzle.fixed.pop()
  state.active = 'Missing'
  expect(() => readProfile(profile)).toThrow('Invalid active tray')
  state.active = 'Sky'
  state.session.moves = -1
  expect(() => readProfile(profile)).toThrow('Invalid table state')
})
