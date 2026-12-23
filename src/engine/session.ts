export type Result = { moves: number; seconds: number; score: number }

export class Session {
  private start?: number
  private elapsed = 0
  private moves = 0

  resume(now: number) {
    this.start ??= now
  }
  pause(now: number) {
    if (this.start !== undefined) this.elapsed += now - this.start
    this.start = undefined
  }
  move() {
    this.moves++
  }
  finish(size: number, now: number): Result {
    this.pause(now)
    const efficiency = size / Math.max(size, this.moves)
    return {
      moves: this.moves,
      seconds: Math.floor(this.elapsed / 1000),
      score: size * 10 + Math.round(5 * size * efficiency),
    }
  }
}
export function timeLabel(seconds: number) {
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60]
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600))
  return parts.map((n) => String(n).padStart(2, '0')).join(':')
}
