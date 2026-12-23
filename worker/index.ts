import { createRemoteJWKSet, jwtVerify } from 'jose'
import { googleSession } from './google'
import { ownerSession } from './owner'
import { visit, report } from './visits'
import { dayNumber } from '../src/saves/challenge'
import { initial, replay, validAction, validStart, type Start } from './rules'
import type { Database } from './db'
import type { Action } from '../src/engine/actions'

import type { DurableObjectNamespace } from '@cloudflare/workers-types'
export { PuzzleRoom } from './room'

type Env = {
  ROOMS?: DurableObjectNamespace
  DB: Database
  ASSETS: { fetch(request: Request): Promise<Response> }
  ACCESS_TEAM?: string
  ACCESS_AUD?: string
  OWNER_EMAIL?: string
  OWNER_KEY_HASH?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_SITE_VERIFICATION?: string
}
type Game = {
  seed: number
  size: Start['size']
  hard: number
  revision: number
  state: string
  updated_at: number
  started_at: number
  completed_at: number | null
  review: number
}
let keys: ReturnType<typeof createRemoteJWKSet> | undefined
async function identity(request: Request, env: Env) {
  const url = new URL(request.url)
  // Only the managed Sites gateway supplies this identity. Standalone Workers require Access.
  if (url.hostname.endsWith('.chatgpt.site'))
    return request.headers.get('oai-authenticated-user-id')
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD || !env.OWNER_EMAIL) return null
  const jwt = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!jwt || !/^[a-z0-9-]+$/.test(env.ACCESS_TEAM)) return null
  const issuer = 'https://' + env.ACCESS_TEAM + '.cloudflareaccess.com'
  keys ??= createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'))
  const { payload } = await jwtVerify(jwt, keys, {
    issuer,
    audience: env.ACCESS_AUD,
    algorithms: ['RS256'],
  })
  return payload.email === env.OWNER_EMAIL ? (payload.sub ?? null) : null
}
function reply(body: unknown, status = 200, cookie?: string) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  if (cookie)
    headers.set(
      'Set-Cookie',
      '__Host-pieceful=' + cookie + '; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=31536000',
    )
  return Response.json(body, { status, headers })
}
const bad = () => reply({ error: 'Invalid game request' }, 400)
const limit = () =>
  reply({ error: 'Guests can play three pictures. Replay one of them or sign in.' }, 403)
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export async function api(
  request: Request,
  db: Database,
  user: string | null,
  owner = false,
  google = false,
  rooms?: DurableObjectNamespace,
  expires?: number,
) {
  const url = new URL(request.url)
  const path = url.pathname
  const now = Date.now()
  const token = request.headers.get('cookie')?.match(/(?:^|; *)__Host-pieceful=([^;]+)/)?.[1]
  let player = user ? 'member:' + user : ''
  if (!user && token && uuid.test(token)) {
    const found = await db
      .prepare('SELECT id FROM players WHERE guest=1 AND id=?')
      .bind('guest:' + token)
      .first<{ id: string }>()
    if (found) player = found.id
  }
  if (path === '/api/me' && request.method === 'GET') {
    const cookie = player ? undefined : crypto.randomUUID()
    if (!player) player = 'guest:' + cookie
    await db
      .prepare('INSERT OR IGNORE INTO players VALUES(?,?,?)')
      .bind(player, user ? 0 : 1, now)
      .run()
    const { results } = await db
      .prepare(
        'SELECT id,src,size,mode,hard,seed,daily,started_at,completed_at,review,score,moves,revision,peeked FROM games WHERE player=? ORDER BY started_at DESC',
      )
      .bind(player)
      .all()
    // Do not expose the guest cookie or platform identity.
    const key = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(player))
    return reply(
      {
        key: Array.from(new Uint8Array(key)).join('-'),
        member: !!user,
        owner,
        google,
        games: results,
      },
      200,
      cookie,
    )
  }
  if (!player) return reply({ error: 'Open Pieceful again to start a session.' }, 401)
  const together = google && user && rooms
  if (path === '/api/rooms' && request.method === 'GET' && together) {
    const { results } = await db
      .prepare(
        'SELECT id,config,host=? AS mine,partner IS NOT NULL AS paired,created_at FROM rooms WHERE host=? OR partner=? ORDER BY created_at DESC',
      )
      .bind(player, player, player)
      .all<{ id: string; config: string; mine: number; paired: number; created_at: number }>()
    return reply(
      results.map((r) => ({
        ...JSON.parse(r.config),
        id: r.id,
        host: !!r.mine,
        paired: !!r.paired,
        created: r.created_at,
      })),
    )
  }
  const roomId = url.searchParams.get('id') ?? ''
  if (path === '/api/rooms/socket') {
    if (
      !together ||
      request.method !== 'GET' ||
      !uuid.test(roomId) ||
      request.headers.get('origin') !== url.origin ||
      request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
    )
      return reply({ error: 'Forbidden' }, 403)
    const room = await db
      .prepare('SELECT config,host=? AS mine FROM rooms WHERE id=? AND (host=? OR partner=?)')
      .bind(player, roomId, player, player)
      .first<{ config: string; mine: number }>()
    if (!room) return reply({ error: 'Private table' }, 403)
    const stub = together.get(together.idFromName(roomId))
    const response = await stub.fetch('https://room/', {
      headers: {
        Upgrade: 'websocket',
        expires: String(expires),
        role: room.mine ? 'host' : 'partner',
        config: encodeURIComponent(room.config),
      },
    })
    return response as unknown as Response
  }
  if (path === '/api/visitors' && request.method === 'GET') {
    if (!owner || !user) return reply({ error: 'Forbidden' }, 403)
    return reply(await report(db, now))
  }
  if (path === '/api/history' && request.method === 'GET') {
    const game = url.searchParams.get('game') || ''
    const before = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER)
    if (!uuid.test(game) || !Number.isSafeInteger(before)) return bad()
    const { results } = await db
      .prepare(
        'SELECT seq, received_at AS at,action,events.placed AS placed FROM events JOIN games ON games.id=events.game WHERE game=? AND player=? AND seq<? ORDER BY seq DESC LIMIT 100',
      )
      .bind(game, player, before)
      .all<{ action: string }>()
    return reply(results.map((r) => ({ ...r, action: JSON.parse(r.action) })))
  }
  if (
    request.method !== 'POST' ||
    request.headers.get('origin') !== url.origin ||
    request.headers.get('content-type') !== 'application/json'
  )
    return reply({ error: 'Forbidden' }, 403)
  const bytes = Number(request.headers.get('content-length'))
  if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > 2048) return bad()
  const raw = await request.text()
  if (raw.length > 2048) return bad()
  let input
  try {
    input = JSON.parse(raw)
  } catch {
    return bad()
  }
  if (!input || typeof input !== 'object') return bad()
  const visitId = typeof input.visit === 'string' && uuid.test(input.visit) ? input.visit : null
  if (path === '/api/visit') {
    if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1')
      return reply({ id: null })
    return reply(await visit(db, request, player, now, input.source))
  }
  if (path === '/api/activity') {
    if (!visitId || !Number.isSafeInteger(input.active) || input.active < 0) return bad()
    await db
      .prepare(
        'UPDATE visits SET seen_at=?,active_ms=MAX(active_ms,MIN(?,?-started_at)) WHERE id=? AND player=?',
      )
      .bind(now, input.active, now, visitId, player)
      .run()
    return reply({ ok: true })
  }
  if (path === '/api/rooms' && together) {
    if (!validStart(input, now) || input.daily || input.mode !== 'Relax') return bad()
    const { src, hard, size, width, height } = input
    const config = {
      src,
      hard,
      size,
      width,
      height,
      seed: crypto.getRandomValues(new Uint32Array(1))[0],
    }
    const id = crypto.randomUUID()
    const result = await db
      .prepare(
        'INSERT INTO rooms(id,host,config,created_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM rooms WHERE host=? AND created_at>?)<10',
      )
      .bind(id, player, JSON.stringify(config), now, player, now - 60000)
      .run()
    if (!result.meta.changes)
      return reply({ error: 'Wait a minute before creating another table.' }, 429)
    return reply({ ...config, id, host: true, paired: false })
  }
  if (path === '/api/rooms/join' && together && uuid.test(roomId)) {
    // A single conditional write reserves the second seat even for simultaneous invites.
    await db
      .prepare('UPDATE rooms SET partner=? WHERE id=? AND partner IS NULL AND host<>?')
      .bind(player, roomId, player)
      .run()
    const row = await db
      .prepare(
        'SELECT config,host=? AS mine,partner IS NOT NULL AS paired FROM rooms WHERE id=? AND (host=? OR partner=?)',
      )
      .bind(player, roomId, player, player)
      .first<{ config: string; mine: number; paired: number }>()
    if (!row) return reply({ error: 'This table is full or the invitation is invalid.' }, 403)
    return reply({ ...JSON.parse(row.config), id: roomId, host: !!row.mine, paired: !!row.paired })
  }
  if (path === '/api/start') {
    if (!validStart(input, now)) return bad()
    const { src, size, hard, mode, daily } = input as Start
    const id = crypto.randomUUID()
    const seed = daily ? dayNumber(daily) : crypto.getRandomValues(new Uint32Array(1))[0]
    const count = await db
      .prepare('SELECT COUNT(*) AS n FROM games WHERE player=? AND started_at>?')
      .bind(player, now - 60000)
      .first<{ n: number }>()
    if (count && count.n >= 15)
      return reply({ error: 'Please wait before starting another puzzle.' }, 429)
    const state = JSON.stringify(initial(input, seed))
    // Enforce the quota atomically, including concurrent starts from different tabs.
    const result = await db
      .prepare(
        `INSERT INTO games(id,player,src,size,hard,mode,daily,seed,started_at,updated_at,state)
      SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE ? OR EXISTS(SELECT 1 FROM games WHERE player=? AND src=?)
      OR (SELECT COUNT(DISTINCT src) FROM games WHERE player=?)<3`,
      )
      .bind(
        id,
        player,
        src,
        size,
        +hard,
        mode,
        daily ?? null,
        seed,
        now,
        now,
        state,
        user ? 1 : 0,
        player,
        src,
        player,
      )
      .run()
    if (!result.meta.changes) return limit()
    if (visitId)
      await db
        .prepare('UPDATE visits SET starts=starts+1,seen_at=? WHERE id=? AND player=?')
        .bind(now, visitId, player)
        .run()
    return reply({ id, seed, startedAt: now })
  }
  if (path !== '/api/move') return bad()
  const { id, seq, action } = input as { id: string; seq: number; action: Action }
  if (typeof id !== 'string' || !uuid.test(id) || !Number.isSafeInteger(seq) || seq < 1)
    return bad()
  const game = await db
    .prepare(
      'SELECT seed,size,hard,revision,state,updated_at,started_at,completed_at,review FROM games WHERE id=? AND player=?',
    )
    .bind(id, player)
    .first<Game>()
  if (!game) return reply({ error: 'Unknown game' }, 404)
  if (!validAction(action, game.size, !!game.hard)) return bad()
  const encoded = JSON.stringify(action)
  if (seq <= game.revision) {
    const old = await db
      .prepare('SELECT action FROM events WHERE game=? AND seq=?')
      .bind(id, seq)
      .first<{ action: string }>()
    if (old?.action === encoded)
      return reply({ seq, complete: !!game.completed_at, review: !!game.review })
  }
  if (seq !== game.revision + 1) return reply({ error: 'Move order conflict' }, 409)
  const state = JSON.parse(game.state)
  const { placed, moves, review, score } = replay(
    state,
    game.size,
    game.seed,
    action,
    now - game.updated_at,
  )
  const first = !game.completed_at && placed === game.size
  const flag =
    !!game.review ||
    (!game.completed_at && (review || (first && now - game.started_at < game.size * 180)))
  // Both writes commit together. Concurrent clients cannot replace a logged action.
  const writes = await db.batch([
    db
      .prepare(
        `INSERT INTO events SELECT id,?,?,?,? FROM games WHERE id=? AND player=? AND revision=?`,
      )
      .bind(seq, now, encoded, placed, id, player, seq - 1),
    db
      .prepare(
        `UPDATE games SET state=?,revision=?,updated_at=?,placed=?,moves=?,review=?,peeked=CASE WHEN completed_at IS NULL THEN ? ELSE peeked END,
      completed_at=COALESCE(completed_at,?),score=COALESCE(score,?)
      WHERE id=? AND player=? AND revision=?`,
      )
      .bind(
        JSON.stringify(state),
        seq,
        now,
        placed,
        moves,
        +flag,
        +state.session.peeked,
        first ? now : null,
        first && !flag ? score : null,
        id,
        player,
        seq - 1,
      ),
    ...(visitId
      ? [
          db
            .prepare(
              'UPDATE visits SET seen_at=?,moves=moves+?,finishes=finishes+?,flagged=flagged+? WHERE id=? AND player=? AND changes()=1',
            )
            .bind(
              now,
              +(action.kind === 'drop'),
              +(first && !flag),
              +(flag && !game.review),
              visitId,
              player,
            ),
        ]
      : []),
  ])
  if (!writes[0].meta.changes) return reply({ error: 'Move order conflict' }, 409)
  return reply({
    seq,
    complete: first || !!game.completed_at,
    review: flag,
    completedAt: game.completed_at ?? (first ? now : null),
    score: first && !flag ? score : null,
  })
}

export default {
  async fetch(request: Request, env: Env) {
    try {
      const url = new URL(request.url)
      const site = url.hostname.endsWith('.chatgpt.site')
      let user: string | null
      let expires: number | undefined
      const google = !site && env.GOOGLE_CLIENT_ID
      if (google && request.method === 'GET' && ['/privacy', '/terms'].includes(url.pathname))
        return env.ASSETS.fetch(request)
      if (google) {
        const session = await googleSession(
          request,
          env.DB,
          google,
          env.OWNER_EMAIL,
          env.GOOGLE_SITE_VERIFICATION,
        )
        if (session instanceof Response) return session
        user = session.user_id
        expires = session.expires_at
      } else if (!site && env.OWNER_KEY_HASH && !env.ACCESS_TEAM) {
        const session = await ownerSession(request, env.OWNER_KEY_HASH)
        if (session instanceof Response) return session
        user = session ? 'owner' : null
      } else {
        user = await identity(request, env)
      }
      if (!user && !site) return new Response('Private game', { status: 403 })
      const owner = google
        ? user === 'owner'
        : site
          ? !!user &&
            !!env.OWNER_EMAIL &&
            request.headers.get('oai-authenticated-user-email')?.toLowerCase() ===
              env.OWNER_EMAIL.toLowerCase()
          : !!user
      if (url.pathname.startsWith('/api/'))
        return await api(request, env.DB, user, owner, !!google, env.ROOMS, expires)
      const asset = await env.ASSETS.fetch(request)
      if (site) return asset
      const response = new Response(asset.body, asset)
      response.headers.set('Cache-Control', 'private, no-store')
      response.headers.set('Content-Security-Policy', "frame-ancestors 'none'")
      return response
    } catch {
      return reply({ error: 'Game service unavailable' }, 503)
    }
  },
}
