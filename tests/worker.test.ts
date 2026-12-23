import { it, expect, vi, afterEach } from 'vitest'
import { api } from '../worker'
import { database } from './sqlite'
import photos from '../src/app/gallery.json'

const origin = 'https://pieceful.test'
function setup() {
  const db = database()
  let cookie = ''
  async function call(path: string, data?: unknown, user: string | null = 'owner', owner = false) {
    const body = data ? JSON.stringify(data) : undefined
    const response = await api(
      new Request(origin + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        body,
        headers: {
          origin,
          cookie,
          'Content-Type': 'application/json',
          'Content-Length': String(body?.length ?? 0),
        },
      }),
      db,
      user,
      owner,
    )
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return response
  }
  return call
}
const start = (i = 0) => ({
  src: photos[i].src,
  mode: 'Challenge',
  size: 50,
  hard: false,
  width: 900,
  height: 640,
})
const drop = (piece: number, x = 0) => ({
  kind: 'drop',
  piece,
  x,
  y: 0,
  turn: 0,
  separate: false,
  tray: false,
})
afterEach(() => {
  vi.useRealTimers()
})

it('limits guests to three distinct pictures while allowing replays and signed-in games', async () => {
  const call = setup()
  await call('me', undefined, null)
  for (const i of [0, 1, 2, 1]) expect((await call('start', start(i), null)).status).toBe(200)
  expect((await call('start', start(3), null)).status).toBe(403)
  await call('me')
  for (const i of [0, 1, 2, 3]) expect((await call('start', start(i))).status).toBe(200)
})
it('isolates histories, ignores forged results and deduplicates retries', async () => {
  const call = setup()
  await call('me')
  const { id } = await (await call('start', start())).json()
  const input = { id, seq: 1, action: drop(2), score: 997, completed: true }
  expect((await call('move', input, 'another')).status).toBe(404)
  expect((await call('move', { ...input, seq: 2 })).status).toBe(409)
  expect((await call('move', { ...input, action: drop(50) })).status).toBe(400)
  for (let n = 0; n < 2; n++)
    expect(await (await call('move', input)).json()).toMatchObject({ complete: false })
  expect((await call('move', { ...input, action: drop(3) })).status).toBe(409)
  expect(await (await call('history?game=' + id, undefined, 'another')).json()).toEqual([])
  expect(await (await call('history?game=' + id)).json()).toMatchObject([{ seq: 1, placed: 1 }])
})
it.each([true, false])(
  'computes a finish once, withholding suspicious scores (automated %s)',
  async (automated) => {
    vi.useFakeTimers()
    const call = setup()
    await call('me')
    const { id } = await (await call('start', start())).json()
    for (let i = 0; i < 50; i++) {
      vi.advanceTimersByTime(automated ? 5 : 1500)
      const response = await call('move', { id, seq: i + 1, action: drop(i, automated ? 0 : 1) })
      expect(await response.json()).toMatchObject({ complete: i === 49 })
    }
    const result = async () => (await (await call('me')).json()).games[0]
    const played = await result()
    expect(played.completed_at).toBeTruthy()
    expect(played.review).toBe(+automated)
    expect(played.score).toBe(automated ? null : 997)
    await call('move', { id, seq: 51, action: drop(49, 900) })
    expect((await result()).completed_at).toBe(played.completed_at)
  },
)
it('limits visit reports to the owner and excludes full referral URLs and expired visits', async () => {
  vi.useFakeTimers()
  const call = setup()
  await call('me')
  const { id: visit } = await (
    await call('visit', { source: 'https://example.com/private?q=abc' })
  ).json()
  vi.advanceTimersByTime(2000)
  await call('activity', { visit, active: 100000 })
  const game = await (await call('start', { ...start(), visit })).json()
  await call('move', { id: game.id, seq: 1, action: drop(0, 1), visit })
  expect((await call('visitors')).status).toBe(403)
  const report = async () => (await call('visitors', undefined, 'owner', true)).json()
  expect(await report()).toMatchObject({
    totals: { visitors: 1, visits: 1, active: 2000 },
    rows: [{ starts: 1, moves: 1, source: 'Direct' }],
  })
  vi.advanceTimersByTime(31 * 86400000)
  expect((await report()).rows).toHaveLength(0)
})
