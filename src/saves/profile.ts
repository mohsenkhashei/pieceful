import { sizes, validateLayout, type Size } from '../engine/puzzle'
import { utcDay } from './challenge'
import { Session, type Mode } from '../engine/session'
import type { TableState } from '../engine/table'

export type Play = {
  id: string
  src: string
  size: Size
  mode: Mode
  hard: boolean
  seed: number
  daily?: string
}
type RecordOfPlay = Play & {
  elapsed: number
  finished?: number
  score?: number
  onTime?: boolean
  clean?: boolean
}
export type Profile = {
  version: 1
  plays: Record<string, RecordOfPlay>
  table?: { id: string; edited: number; state: TableState }
}

export const empty = (): Profile => ({ version: 1, plays: {} })

export function checkpoint(
  profile: Profile,
  play: Play,
  state: TableState,
  edited: boolean,
  now: number,
): Profile {
  const previous = profile.plays[play.id]
  const record: RecordOfPlay = { ...previous, ...play, elapsed: state.session.elapsed }
  if (previous?.finished == null && state.puzzle.fixed.length === play.size) {
    record.finished = state.session.elapsed
    if (play.daily) record.onTime = play.daily === utcDay(now)
    if (play.mode === 'Challenge') {
      record.score = new Session(state.session).finish(play.size, 0).score
      record.clean = !state.session.peeked
    }
  }
  return {
    version: 1,
    plays: { ...profile.plays, [play.id]: record },
    table: { id: play.id, edited: edited ? now : (profile.table?.edited ?? now), state },
  }
}

// A clock tick on an idle device must not replace a newer move on another one.
export function merge(a: Profile, b: Profile): Profile {
  const plays = { ...a.plays }
  for (const [id, play] of Object.entries(b.plays)) {
    const other = plays[id]
    plays[id] = {
      ...(other?.finished != null ? other : play),
      elapsed: Math.max(play.elapsed, other?.elapsed ?? 0),
    }
  }
  const left = a.table,
    right = b.table
  const table =
    !left ||
    (right &&
      (right.edited > left.edited ||
        (right.edited === left.edited && right.state.session.elapsed > left.state.session.elapsed)))
      ? right
      : left
  return { version: 1, plays, table }
}

export function readProfile(data: unknown): Profile {
  if (data == null) return empty()
  const profile = data as Profile
  if (
    profile.version !== 1 ||
    !profile.plays ||
    typeof profile.plays !== 'object' ||
    Array.isArray(profile.plays)
  )
    throw Error('Unsupported save format')
  const { table, plays } = profile
  for (const [id, play] of Object.entries(plays)) {
    if (
      !play ||
      play.id !== id ||
      Object.hasOwn(Object.prototype, id) ||
      !Number.isInteger(play.size) ||
      !Object.hasOwn(sizes, play.size) ||
      typeof play.src !== 'string' ||
      !/^\/(coast|gallery\/[a-z0-9-]{1,80})\.webp$/.test(play.src) ||
      !Number.isSafeInteger(play.seed) ||
      typeof play.hard !== 'boolean' ||
      (play.mode !== 'Relax' && play.mode !== 'Challenge') ||
      !Number.isFinite(play.elapsed) ||
      play.elapsed < 0 ||
      (play.finished != null && (!Number.isFinite(play.finished) || play.finished < 0)) ||
      (play.score != null &&
        (!Number.isSafeInteger(play.score) ||
          play.score < play.size * 10 ||
          play.score > play.size * 20 - 3)) ||
      (play.daily != null &&
        (typeof play.daily !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(play.daily) ||
          !Number.isFinite(Date.parse(play.daily)) ||
          utcDay(Date.parse(play.daily)) !== play.daily))
    )
      throw Error('Invalid play record')
  }
  if (table) {
    const { order, camera, session, puzzle, page, active, outline } = table.state
    const size = plays[table.id]?.size
    const seq = table.state.sequence ?? 0
    if (!Number.isSafeInteger(seq) || seq < 0) throw Error('Invalid move sequence')
    if (
      !size ||
      typeof table.id !== 'string' ||
      !Object.hasOwn(plays, table.id) ||
      !Array.isArray(order) ||
      order.length !== size ||
      new Set(order).size !== size ||
      order.some((id) => !Number.isInteger(id) || id < 0 || id >= size) ||
      ![camera.x, camera.y, camera.zoom, session.elapsed, table.edited].every(Number.isFinite) ||
      camera.zoom <= 0 ||
      camera.zoom > 10 ||
      session.elapsed < 0 ||
      ![session.moves, session.peak, session.streak, session.bestStreak, page].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) ||
      session.peak > size ||
      session.bestStreak > session.peak ||
      session.streak > session.bestStreak ||
      typeof session.peeked !== 'boolean' ||
      typeof outline !== 'boolean'
    )
      throw Error('Invalid table state')
    validateLayout(puzzle, size)
    if (active !== undefined && !puzzle.trays.includes(active)) throw Error('Invalid active tray')
  }
  return profile
}

// Keep the collection playable when only the active table was damaged.
export function recoverProfile(data: unknown): Profile {
  try {
    return readProfile(data)
  } catch (error) {
    if (!data || typeof data !== 'object' || !Object.hasOwn(data, 'table')) throw error
    return readProfile({ ...data, table: undefined })
  }
}

export function progress(profile: Profile) {
  const plays = Object.values(profile.plays)
  const completed = plays.filter((p) => p.finished !== undefined)
  const pictures = [...new Set(completed.map((p) => p.src))]
  const nextSize = Object.keys(sizes)
    .map(Number)
    .find((n) => !completed.some((p) => p.size === n))
  const times = new Map<string, RecordOfPlay>()
  for (const play of completed) {
    const key = [play.src, play.size, play.hard, play.mode].join('|')
    if ((times.get(key)?.finished ?? Infinity) > play.finished!) times.set(key, play)
  }
  return {
    completed,
    pictures,
    nextSize,
    best: [...times.values()],
    seconds: Math.floor(plays.reduce((sum, p) => sum + p.elapsed, 0) / 1000),
  }
}
