import { it, expect } from 'vitest'
import { Session, timeLabel } from '../src/engine/session'

it('counts moves and active play, excluding hidden time and time after completion', () => {
  const run = new Session()
  run.resume(100)
  run.resume(800)
  run.pause(3100)
  run.resume(12000)
  for (let i = 0; i < 50; i++) run.move()
  expect(run.finish(50, 14000)).toEqual({ moves: 50, seconds: 5, score: 750 })
  run.resume(24000)
  run.move()
  expect(run.finish(50, 25000)).toEqual({ moves: 51, seconds: 6, score: 745 })
  expect(timeLabel(65)).toEqual('01:05')
  expect(timeLabel(3605)).toEqual('01:00:05')
})
