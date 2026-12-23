import { expect, it, vi } from 'vitest'
import { createHash, randomBytes } from 'node:crypto'
import worker from '../worker'
import { database } from './sqlite'

const origin = 'https://pieceful.example.workers.dev'
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const key = randomBytes(32).toString('base64url')
const verifier = hash(hash(key))
const assets = { fetch: vi.fn(async () => new Response('private asset')) }
const env = { DB: database(), ASSETS: assets, OWNER_KEY_HASH: verifier }
function login(value: string, site = origin) {
  const body = new URLSearchParams({ key: value }).toString()
  return worker.fetch(
    new Request(origin + '/login', {
      method: 'POST',
      body,
      headers: {
        origin: site,
        'content-type': 'application/x-www-form-urlencoded',
        'content-length': String(body.length),
      },
    }),
    env,
  )
}

it('denies unauthenticated assets and APIs, including spoofed platform headers', async () => {
  expect(
    (await worker.fetch(new Request(origin), { ...env, OWNER_KEY_HASH: undefined })).status,
  ).toBe(403)
  for (const path of ['/', '/api/me', '/api/visitors', '/oak.webp', '/index.html']) {
    const res = await worker.fetch(
      new Request(origin + path, {
        headers: {
          'oai-authenticated-user-id': 'owner',
          cookie: '__Host-pieceful-owner=' + verifier,
        },
      }),
      env,
    )
    expect(res.status).toBe(path === '/' ? 401 : 403)
  }
  expect(assets.fetch).not.toHaveBeenCalled()
  expect((await login('a'.repeat(43))).status).toBe(401)
  expect((await login(key, 'https://other.example')).status).toBe(403)
})
it('accepts the owner, prevents public caching and revokes the session on rotation', async () => {
  const res = await login(key)
  expect(res.status).toBe(303)
  const header = res.headers.get('set-cookie')!
  expect(header).toContain('Secure; HttpOnly; SameSite=Lax')
  expect(header).not.toContain(key)
  const headers = { cookie: header.split(';')[0] }
  const home = new Request(origin, { headers })
  const response = await worker.fetch(home, env)
  expect(response.headers.get('Cache-Control')).toContain('no-store')
  expect(await response.text()).toBe('private asset')
  const me = await worker.fetch(new Request(origin + '/api/me', { headers }), env)
  expect(await me.json()).toMatchObject({ member: true, owner: true })
  expect((await worker.fetch(home, { ...env, OWNER_KEY_HASH: hash(verifier) })).status).toBe(401)
})
