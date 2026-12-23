import { expect, it, vi } from 'vitest'
import { generateKeyPair, SignJWT } from 'jose'
import worker from '../worker'
import { database } from './sqlite'

// Resolve Google's keys locally. Exercise the real JWT verification and Worker routing.
vi.mock('jose', async (original) => ({
  ...(await original<typeof import('jose')>()),
  createRemoteJWKSet: () => async () => pair.publicKey,
}))
const pair = await generateKeyPair('RS256')
const origin = 'https://pieceful.example.workers.dev'
const client = '123-example.apps.googleusercontent.com'
const env = {
  DB: database(),
  GOOGLE_CLIENT_ID: client,
  OWNER_KEY_HASH: 'a'.repeat(64),
  OWNER_EMAIL: 'owner@gmail.com',
  ASSETS: { fetch: async () => new Response('table') },
}
function call(path: string, cookie = '', body?: string) {
  return worker.fetch(
    new Request(origin + path, {
      method: body === undefined ? 'GET' : 'POST',
      body,
      headers: {
        origin,
        cookie,
        'content-type': 'application/json',
        'content-length': String(body?.length ?? 0),
      },
    }),
    env,
  )
}
async function login(sub: string, email: string, extra: Record<string, unknown> = {}) {
  const page = await call('/')
  const challenge = page.headers.get('set-cookie')!.split(';')[0]
  const html = await page.text()
  expect(html).toContain('g_id_signin')
  expect(html).toContain('href="/privacy"')
  expect(html).not.toContain('Owner key')
  const nonce = challenge.split('=')[1]
  expect(html).toContain('data-nonce="' + nonce + '"')
  const credential = await new SignJWT({
    sub,
    email,
    email_verified: true,
    nonce,
    iss: 'https://accounts.google.com',
    aud: client,
    ...extra,
  })
    .setIssuedAt()
    .setExpirationTime('5m')
    .setProtectedHeader({ alg: 'RS256' })
    .sign(pair.privateKey)
  return call('/login', challenge, JSON.stringify({ credential }))
}
it('validates the client, issuer, nonce, verified email and signature before issuing a session', async () => {
  for (const extra of [
    { aud: 'other' },
    { iss: 'other' },
    { nonce: 'different' },
    { email_verified: false },
  ]) {
    expect((await login('123', 'owner@gmail.com', extra)).status).toBe(401)
  }
  expect(
    (await call('/login', '__Host-pieceful-nonce=test', JSON.stringify({ credential: 'invalid' })))
      .status,
  ).toBe(401)
  expect((await call('/api/me', '__Host-pieceful-owner=' + 'a'.repeat(64))).status).toBe(401)
})
it('separates Google users, preserves owner-only analytics and revokes sessions on sign-out', async () => {
  const keys = new Set<string>()
  for (const [id, email] of [
    ['123', 'owner@gmail.com'],
    ['234', 'other@gmail.com'],
    ['345', 'third@example.com'],
  ]) {
    const signed = await login(id, email)
    expect(signed.status).toBe(204)
    const cookie = signed.headers.get('set-cookie')!.split(';')[0]
    const me = await (await call('/api/me', cookie)).json()
    expect(me).toMatchObject({ owner: id === '123', member: true, google: true })
    keys.add(me.key)
    expect((await call('/api/visitors', cookie)).status).toBe(id === '123' ? 200 : 403)
    expect(await (await call('/', cookie)).text()).toBe('table')
    expect((await call('/logout', cookie, '')).status).toBe(204)
    expect((await call('/api/me', cookie)).status).toBe(401)
  }
  expect(keys.size).toBe(3)
})

it('limits the Search Console tag to a valid configured value in the public page head', async () => {
  const page = async (value?: string) =>
    (await worker.fetch(new Request(origin), { ...env, GOOGLE_SITE_VERIFICATION: value })).text()
  const html = await page('example_0-1')
  expect(html.split('</head>')[0]).toContain(
    '<meta name="google-site-verification" content="example_0-1">',
  )
  expect(await page()).not.toContain('google-site-verification')
  expect(await page('"><script>')).not.toContain('google-site-verification')
})

it('allows policy pages without opening the gallery or the API', async () => {
  for (const page of ['/privacy', '/terms']) expect((await call(page)).status).toBe(200)
  for (const path of ['/index.html', '/gallery/g-63.webp', '/api/visitors'])
    expect((await call(path)).status).toBe(401)
})

it('reserves exactly one partner, keeps membership private and rejects foreign socket origins', async () => {
  const sockets = {
    idFromName: vi.fn(),
    get: () => ({ fetch: vi.fn(async () => new Response('accepted')) }),
  }
  Object.assign(env, { ROOMS: sockets })
  const cookies = []
  for (const id of ['411', '412', '413']) {
    const signed = await login(id, id + '@example.com')
    const cookie = signed.headers.get('set-cookie')!.split(';')[0]
    cookies.push(cookie)
    await call('/api/me', cookie)
  }
  const [host, friend, third] = cookies
  const config = {
    src: '/coast.webp',
    mode: 'Relax',
    size: 50,
    hard: false,
    width: 1280,
    height: 740,
  }
  expect((await call('/api/rooms', '', JSON.stringify(config))).status).toBe(401)
  expect(
    (await call('/api/rooms', host, JSON.stringify({ ...config, src: '/unknown' }))).status,
  ).toBe(400)
  const room = await (await call('/api/rooms', host, JSON.stringify(config))).json()
  const join = '/api/rooms/join?id=' + room.id
  const socket = (cookie: string, source = origin) =>
    worker.fetch(
      new Request(origin + '/api/rooms/socket?id=' + room.id, {
        headers: { cookie, origin: source, Upgrade: 'websocket' },
      }),
      env,
    )
  expect((await socket(friend)).status).toBe(403)
  expect((await socket(host, 'https://another.example')).status).toBe(403)
  expect(await (await call(join, host, '{}')).json()).toMatchObject({ host: true, paired: false })
  const seats = await Promise.all([friend, third].map((cookie) => call(join, cookie, '{}')))
  expect(seats.map((r) => r.status).sort()).toEqual([200, 403])
  const [partner, outsider] = seats[0].ok ? [friend, third] : [third, friend]
  expect(await (await call(join, partner, '{}')).json()).toMatchObject({
    host: false,
    paired: true,
    seed: room.seed,
  })
  expect(await (await call('/api/rooms', outsider)).json()).toEqual([])
  expect((await socket(outsider)).status).toBe(403)
  expect(await (await socket(partner)).text()).toBe('accepted')
  expect(await (await call('/api/rooms', host)).text()).not.toContain('google:')
})
