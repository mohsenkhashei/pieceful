import type { Play, Profile } from './profile'

export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10)
export const dayNumber = (date: string) => Date.parse(date) / 86400000

export function dailyStreak(profile: Profile, today = utcDay()) {
  const days = new Set<number>()
  for (const play of Object.values(profile.plays))
    if (play.daily && play.onTime && play.finished != null) days.add(dayNumber(play.daily))
  let current = 0,
    best = 0,
    last = -Infinity
  for (const day of [...days].sort((a, b) => a - b)) {
    current = day === last + 1 ? current + 1 : 1
    best = Math.max(best, current)
    last = day
  }
  return { current: last >= dayNumber(today) - 1 ? current : 0, best }
}

export type Entry = { ms: number; score: number }
export function boardKey({
  src,
  size,
  hard,
  daily,
}: Pick<Play, 'src' | 'size' | 'hard' | 'daily'>) {
  const slug = src.replace(/^.*\//, '').replace(/\.webp$/, '')
  return [daily ?? 'all', slug, size, hard ? 'hard' : 'easy'].join('-')
}

export function compare(a: Entry, b: Entry, daily: boolean) {
  return daily ? a.ms - b.ms || b.score - a.score : b.score - a.score || a.ms - b.ms
}

export function personalBests(profile: Profile) {
  const best = new Map<string, Entry>()
  for (const play of Object.values(profile.plays)) {
    if (play.mode !== 'Challenge' || play.finished == null || play.score == null) continue
    const entry = { ms: Math.floor(play.finished), score: play.score }
    for (const daily of play.daily && play.onTime ? [undefined, play.daily] : [undefined]) {
      const key = boardKey({ ...play, daily })
      const previous = best.get(key)
      if (!previous || compare(entry, previous, !!daily) < 0) best.set(key, entry)
    }
  }
  return best
}
