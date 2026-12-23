export type Mode = 'Relax' | 'Challenge'
export type Result = {
  moves: number
  seconds: number
  bestStreak: number
  efficiency: number
  noPeek: number
  streakBonus: number
  score: number
}

export class Session {
  private start?: number
  private elapsed = 0
  private moves = 0
  private peak = 0
  private streak = 0
  private bestStreak = 0
  private peeked = false

  resume(now: number) {
    this.start ??= now
  }
  pause(now: number) {
    if (this.start !== undefined) this.elapsed += now - this.start
    this.start = undefined
  }
  seconds(now: number) {
    return Math.floor((this.elapsed + (now - (this.start ?? now))) / 1000)
  }
  peek() {
    this.peeked = true
  }
  move(placed: number) {
    this.moves++
    // Replacing the same piece repeatedly cannot build a streak.
    this.streak = placed > this.peak ? this.streak + 1 : 0
    this.peak = Math.max(this.peak, placed)
    this.bestStreak = Math.max(this.bestStreak, this.streak)
  }
  finish(size: number, now: number): Result {
    this.pause(now)
    const efficiency = Math.round((5 * size * size) / Math.max(size, this.moves))
    const noPeek = this.peeked ? 0 : 2 * size
    const streakBonus = 3 * Math.max(0, this.bestStreak - 1)
    return {
      moves: this.moves,
      seconds: this.seconds(now),
      bestStreak: this.bestStreak,
      efficiency,
      noPeek,
      streakBonus,
      score: size * 10 + efficiency + noPeek + streakBonus,
    }
  }
}
export function timeLabel(seconds: number) {
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60]
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600))
  return parts.map((n) => String(n).padStart(2, '0')).join(':')
}
