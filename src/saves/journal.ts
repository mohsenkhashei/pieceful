import { createStore, del, get, getMany, keys, set } from 'idb-keyval'
import type { Action, LogEntry } from '../engine/actions'
import type { Profile } from './profile'
import { utcDay } from './challenge'
import type { Start } from '../../worker/rules'

export const hosted = process.env.NEXT_PUBLIC_LEDGER === '1'
type Run = {
  id: string
  src: string
  size: Start['size']
  seed: number
  mode: Start['mode']
  hard: number
  daily?: string
  peeked: number
  started_at: number
  completed_at: number | null
  review: number
  revision: number
  score: number | null
}
type Player = { google?: boolean; member: boolean; owner: boolean; key: string; games: Run[] }
const store = createStore('pieceful-moves', 'events')
const pendingStore = createStore('pieceful-outbox', 'pending')

export async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch('/api/' + path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
    ...(data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {}),
  })
  if (response.status === 401) {
    location.reload()
    throw Error('Please sign in again.')
  }
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Please try again.')
  return result
}

export class Journal {
  player?: Player
  private queue = Promise.resolve()
  private retry?: number
  private stopped = false
  private prefix = ''
  private visit?: string
  private cleanup?: () => void
  status = ''
  notify = () => {}
  async open(key: string) {
    if (hosted) this.player = await api<Player>('me')
    this.prefix = (this.player?.key ?? key) + ':'
    // Restore writes interrupted by a tab close before IndexedDB committed.
    try {
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith('pieceful:move:' + this.prefix)) continue
        const { id, entry } = JSON.parse(localStorage.getItem(k)!)
        if (this.key(id, entry.seq) === k.slice('pieceful:move:'.length)) this.write(id, entry)
      }
    } catch {
      /* Storage may be disabled. */
    }
    if (hosted && !this.stopped) {
      void this.flush()
      void this.trackVisit().catch(() => {})
    }
  }
  private async trackVisit() {
    if (navigator.doNotTrack === '1' || Reflect.get(navigator, 'globalPrivacyControl')) return
    const source = document.referrer ? new URL(document.referrer).hostname : ''
    const { id } = await api<{ id: string }>('visit', {
      source: source === location.hostname ? '' : source,
    })
    if (!id || this.stopped) return
    this.visit = id
    let last = performance.now(),
      activity = last,
      active = 0,
      visible = !document.hidden
    const tick = () => {
      const now = performance.now()
      if (visible) active += Math.max(0, Math.min(activity + 60000, now) - last)
      last = now
    }
    const touch = () => {
      tick()
      activity = last
    }
    const send = () => {
      tick()
      const body = JSON.stringify({ visit: id, active: Math.floor(active) })
      void fetch('/api/activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {})
    }
    const visibility = () => {
      if (document.hidden) send()
      else last = activity = performance.now()
      visible = !document.hidden
    }
    const timer = window.setInterval(() => {
      if (!document.hidden && last <= activity + 60000) send()
    }, 60000)
    const controller = new AbortController()
    for (const name of ['pointerdown', 'keydown', 'wheel'])
      document.addEventListener(name, touch, { signal: controller.signal, passive: true })
    document.addEventListener('visibilitychange', visibility, { signal: controller.signal })
    window.addEventListener('pagehide', send, { signal: controller.signal })
    this.cleanup = () => {
      controller.abort()
      clearInterval(timer)
    }
  }
  // Only the server can mark hosted sessions complete. Keep older local records separate.
  progress(profile: Profile): Profile {
    if (!this.player) return profile
    const plays = { ...profile.plays }
    for (const g of this.player.games) {
      const finished = g.completed_at && !g.review ? g.completed_at - g.started_at : undefined
      plays[g.id] = {
        id: g.id,
        src: g.src,
        seed: g.seed,
        size: g.size,
        hard: !!g.hard,
        mode: g.mode,
        daily: g.daily ?? undefined,
        finished,
        elapsed: plays[g.id]?.elapsed ?? finished ?? 0,
        onTime: !!g.completed_at && finished !== undefined && g.daily === utcDay(g.completed_at),
        clean: g.mode === 'Challenge' && !g.peeked,
        score: g.score ?? undefined,
      }
    }
    return { ...profile, plays }
  }
  verdict(id: string) {
    const run = this.player?.games.find((g) => g.id === id)
    if (!run) return 'Local game'
    if (run.review) return 'Flagged for review · unranked'
    if (run.completed_at) return 'Completion verified'
    return this.status || 'Awaiting server confirmation'
  }
  async start(input: Start) {
    if (!this.player) throw Error('Reconnect and reload before starting a new puzzle.')
    const { id, seed, startedAt } = await api<{ id: string; seed: number; startedAt: number }>(
      'start',
      { ...input, visit: this.visit },
    )
    this.player.games.unshift({
      id,
      ...input,
      hard: +input.hard,
      seed,
      peeked: 0,
      started_at: startedAt,
      review: 0,
      revision: 0,
      completed_at: null,
      score: null,
    })
    return { id, seed }
  }
  private key(id: string, seq: number) {
    return this.prefix + id + ':' + String(seq).padStart(16, '0')
  }
  append(id: string, seq: number, action: Action, placed: number) {
    const entry = { seq, at: Date.now(), action, placed }
    const backup = 'pieceful:move:' + this.key(id, seq)
    try {
      localStorage.setItem(backup, JSON.stringify({ id, entry }))
    } catch {
      /* IndexedDB remains available. */
    }
    this.write(id, entry)
  }
  private write(id: string, entry: LogEntry) {
    const { seq, action } = entry
    const key = this.key(id, seq)
    const run = this.player?.games.find((g) => g.id === id)
    const local = set(key, entry, store)
    const pending = run ? set(key, { id, seq, action, visit: this.visit }, pendingStore) : undefined
    void Promise.all([local, pending])
      .then(() => {
        try {
          localStorage.removeItem('pieceful:move:' + key)
        } catch {
          /* Optional recovery copy. */
        }
        if (run) this.send(key)
      })
      .catch(() => this.report('Could not save move history'))
  }
  private report(status: string) {
    this.status = status
    if (!this.stopped) this.notify()
  }
  private send(key: string) {
    this.queue = this.queue
      .then(async () => {
        if (this.stopped || this.retry) return
        const pending = await get<{ id: string; seq: number; action: Action }>(key, pendingStore)
        if (!pending) return
        const result = await api<{
          seq: number
          complete: boolean
          review: boolean
          completedAt?: number
          score?: number
        }>('move', pending)
        if (result.seq !== pending.seq) throw Error('Unconfirmed move')
        await del(key, pendingStore)
        const game = this.player?.games.find((g) => g.id === pending.id)
        if (game) {
          game.revision = result.seq
          game.review = Number(result.review)
          if (!game.completed_at && pending.action.kind === 'peek') game.peeked = 1
          if (result.complete && !game.completed_at) {
            game.completed_at = result.completedAt ?? Date.now()
            game.score = result.score ?? null
          }
        }
        this.report('')
      })
      .catch((error) => {
        if (this.stopped) return
        if (error.message === 'Move order conflict') {
          this.report('Move conflict · reload before continuing')
          return
        }
        this.report('Moves saved locally · sync pending')
        this.retry = window.setTimeout(() => this.flush(), 10000)
      })
  }
  async flush() {
    if (!this.player || this.stopped) return
    clearTimeout(this.retry)
    this.retry = undefined
    try {
      for (const key of (await keys<string>(pendingStore))
        .filter((k) => k.startsWith(this.prefix))
        .sort())
        this.send(key)
    } catch {
      this.report('Move history unavailable')
    }
  }
  stop() {
    this.cleanup?.()
    clearTimeout(this.retry)
    this.stopped = true
  }
  async history(id: string, before: number) {
    const local = (await keys<string>(store))
      .filter((k) => k.startsWith(this.prefix + id + ':') && k < this.key(id, before))
      .sort()
      .reverse()
      .slice(0, 100)
    const entries = new Map(
      (await getMany<LogEntry>(local, store)).filter((e) => !!e).map((e) => [e.seq, e]),
    )
    if (this.player?.games.some((g) => g.id === id)) {
      const rows = await api<LogEntry[]>(
        'history?game=' + encodeURIComponent(id) + '&before=' + before,
      ).catch((error) => {
        if (!entries.size) throw error
        return []
      })
      for (const e of rows) entries.set(e.seq, e)
    }
    return [...entries.values()].sort((a, b) => b.seq - a.seq).slice(0, 100)
  }
}
