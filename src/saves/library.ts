import { createStore, get, update } from 'idb-keyval'
import { checkpoint, empty, merge, recoverProfile, type Profile, type Play } from './profile'
import type { TableState } from '../engine/table'
import { Journal, hosted } from './journal'

export const demo = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === '1'
export const configured =
  demo ||
  !!(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL
  )
type Cloud = typeof import('./cloud')
type Account = { uid: string; displayName: string | null }
const store = createStore('pieceful', 'profiles')
export type SaveStatus =
  | 'Saved on this device'
  | 'Sync pending'
  | 'Synced'
  | 'Saved locally · offline'
  | 'Saving unavailable'
  | 'Newer table available · reload'

export class Library {
  private timer?: number
  private sending = false
  private stopped = false
  private key: string
  readonly journal = new Journal()
  get guest() {
    return !this.user && !this.journal.player?.member
  }
  get pictures() {
    return new Set(
      (this.journal.player?.games ?? Object.values(this.profile.plays)).map((p) => p.src),
    )
  }
  canStart(src: string) {
    const pictures = this.pictures
    return !this.guest || pictures.size < 3 || pictures.has(src)
  }
  private writes = 0
  profile: Profile = empty()
  status: SaveStatus = 'Saved on this device'
  notify = () => {}
  constructor(
    readonly user: Account | null,
    readonly cloud?: Cloud,
  ) {
    this.key = user
      ? (demo ? 'demo:' : process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID + ':') + user.uid
      : 'guest'
  }
  private report(status: SaveStatus) {
    this.status = status
    if (!this.stopped) this.notify()
  }
  private get recoveryKey() {
    return 'pieceful:recovery:' + this.key
  }
  async open(importGuest = false) {
    await this.journal.open(this.key)
    if (this.journal.player) this.key = 'site:' + this.journal.player.key
    try {
      const saved = await get(this.key, store)
      this.profile = recoverProfile(saved)
      // Retain the original private Site's pre-account guest table.
      if (
        !saved &&
        hosted &&
        !this.journal.player?.google &&
        this.journal.player?.member &&
        !this.journal.player.games.length
      ) {
        this.profile = recoverProfile(await get('guest', store))
        if (this.profile.table) await this.persist()
      }
    } catch {
      this.report('Saving unavailable')
    }
    // Browsers may cancel an in-flight IndexedDB transaction on navigation.
    try {
      const pending = localStorage.getItem(this.recoveryKey)
      if (pending) {
        this.profile = merge(this.profile, recoverProfile(JSON.parse(pending)))
        await this.persist(pending)
      }
    } catch {
      /* Storage may be disabled independently of IndexedDB. */
    }
    if (this.user && this.cloud) {
      try {
        const data = await Promise.race([
          this.cloud.load(this.user.uid),
          new Promise<never>((_, fail) => setTimeout(() => fail(Error('Offline')), 2500)),
        ])
        this.profile = merge(data, this.profile)
        if (importGuest && !this.profile.table && !Object.keys(this.profile.plays).length)
          this.profile = recoverProfile(await get('guest', store))
        this.status = 'Sync pending'
        await this.persist()
      } catch {
        this.report('Saved locally · offline')
        this.schedule(12000)
      }
    }
  }
  save(play: Play, state: TableState, edited: boolean, closing: boolean) {
    if (this.stopped) return
    this.profile = checkpoint(this.profile, play, state, edited, Date.now())
    let pending: string | undefined
    if (closing) {
      try {
        pending = JSON.stringify(this.profile)
        localStorage.setItem(this.recoveryKey, pending)
      } catch {
        pending = undefined
      }
    }
    void this.persist(pending)
  }
  private async persist(pending?: string) {
    const snapshot = this.profile
    const revision = ++this.writes
    try {
      await update<Profile>(this.key, (old) => merge(recoverProfile(old), snapshot), store)
      if (pending && localStorage.getItem(this.recoveryKey) === pending)
        localStorage.removeItem(this.recoveryKey)
      if (revision !== this.writes) return
      if (!this.user) this.report('Saved on this device')
      else {
        this.report('Sync pending')
        this.schedule()
      }
    } catch {
      this.report('Saving unavailable')
    }
  }
  private schedule(delay = 750) {
    if (this.stopped || this.timer || this.sending) return
    this.timer = window.setTimeout(() => this.flush(), delay)
  }
  async flush() {
    if (!this.user || !this.cloud || this.sending || this.stopped) return
    clearTimeout(this.timer)
    this.timer = undefined
    if (!navigator.onLine) {
      this.report('Saved locally · offline')
      return
    }
    this.sending = true
    const revision = this.writes
    try {
      const data = await this.cloud.sync(this.user.uid, this.profile)
      if (this.stopped) return
      const combined = merge(data, this.profile)
      const newer = combined.table && combined.table.edited > (this.profile.table?.edited ?? 0)
      this.profile = { ...this.profile, plays: combined.plays }
      await update<Profile>(this.key, (old) => merge(recoverProfile(old), combined), store)
      this.report(
        newer
          ? 'Newer table available · reload'
          : revision === this.writes
            ? 'Synced'
            : 'Sync pending',
      )
    } catch {
      this.report('Saved locally · offline')
    } finally {
      this.sending = false
      if (revision !== this.writes) this.schedule()
      else if (this.status === 'Saved locally · offline') this.schedule(12000)
    }
  }
  stop() {
    this.journal.stop()
    clearTimeout(this.timer)
    this.stopped = true
  }
}
