import { it, expect } from 'vitest'
import { Session, timeLabel } from '../src/engine/session'

it('counts only active play and scores streaks, efficient moves and no peeks', () => {
  const run = new Session()
  run.resume(100)
  run.resume(800)
  expect(run.seconds(1100)).toBe(1)
  run.pause(3100)
  expect(run.seconds(10000)).toBe(3)
  run.resume(12000)
  for (let i = 1; i <= 50; i++) run.move(i)
  expect(run.finish(50, 14000)).toEqual({
    moves: 50,
    seconds: 5,
    score: 997,
    bestStreak: 50,
    streakBonus: 147,
    noPeek: 100,
    efficiency: 250,
  })
  run.resume(24000)
  run.move(50)
  expect(run.finish(50, 25000)).toMatchObject({ moves: 51, seconds: 6, score: 992 })
  expect(timeLabel(65)).toBe('01:05')
  expect(timeLabel(3605)).toBe('01:00:05')
})

it('breaks streaks on misses, ignores repeated placements and removes the peek bonus once', () => {
  const run = new Session()
  run.peek()
  run.peek()
  for (const count of [1, 2, 1, 2, 3, 4, 4, 5]) run.move(count)
  expect(run.finish(5, 0)).toMatchObject({ noPeek: 0, bestStreak: 2, streakBonus: 3, score: 69 })
})
