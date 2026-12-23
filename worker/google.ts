import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { Database } from './db'

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const lifetime = 7 * 86400
const sessionCookie = '__Host-pieceful-session'
const challengeCookie = '__Host-pieceful-nonce'
const cookie = (name: string, value: string, seconds: number) =>
  `${name}=${value}; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}`
const read = (request: Request, name: string) =>
  request.headers
    .get('cookie')
    ?.split(/; */)
    .find((part) => part.startsWith(name + '='))
    ?.slice(name.length + 1)
const headers = { 'Cache-Control': 'private, no-store' }
const denied = () => Response.json({ error: 'Please sign in again.' }, { status: 401, headers })

async function hash(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}

function signIn(client: string, verification?: string) {
  const nonce = crypto.randomUUID()
  const tag =
    verification && /^[\w-]{1,256}$/.test(verification)
      ? `<meta name="google-site-verification" content="${verification}">`
      : ''
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${tag}
<title>Pieceful · Sign in</title>
<style>
body{margin:0;min-height:100svh;display:grid;place-items:center;background:radial-gradient(ellipse at top left,#fffaf1,#f0dfc1);color:#243f33;font:1rem/1.5 system-ui}
main{width:min(80vw,22rem);text-align:center;padding:3rem 1rem}h1{font:italic 3.8rem Georgia;margin:0}
.g_id_signin{display:grid;justify-content:center;margin:2rem 0}small{display:block;color:#586052}
a{color:inherit}
</style></head><body>
<main><h1>Pieceful</h1><p>Choose a photo and piece together a jigsaw puzzle, from 50 to 1,000 pieces. Play at your own pace or try the daily challenge.</p>
<p>Sign in to save your progress and collect finished puzzles.</p>
<div id="g_id_onload" data-client_id="${client}" data-nonce="${nonce}" data-callback="startSession" data-auto_prompt="false"></div>
<div class="g_id_signin" data-type="standard" data-size="large" data-shape="pill" data-width="260"></div>
<p role="status" id="message"></p>
<small>We save your puzzle history and moves. Visit details are kept for 30 days unless you use Do Not Track or Global Privacy Control.</small>
<p><small><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of use</a></small></p>
<noscript>Enable JavaScript to play.</noscript></main>
<script nonce="${nonce}">
const message=document.getElementById('message')
function retry(){message.innerHTML='Sign-in could not finish. <a href="/">Try again</a>'}
async function startSession({credential}){
  message.textContent='Opening your table…'
  try {
    const r=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential})})
    if(r.ok){location.reload();return}
  }catch{}
  retry()
}
const script=document.createElement('script')
script.src='https://accounts.google.com/gsi/client'
script.onerror=retry
document.head.append(script)
</script></body></html>`,
    {
      headers: {
        ...headers,
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': cookie(challengeCookie, nonce, 900),
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}' https://accounts.google.com/gsi/client; style-src 'unsafe-inline' https://accounts.google.com/gsi/style; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; frame-ancestors 'none'; base-uri 'none'`,
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      },
    },
  )
}

export async function googleSession(
  request: Request,
  db: Database,
  client: string,
  ownerEmail?: string,
  verification?: string,
) {
  const url = new URL(request.url)
  if (url.protocol !== 'https:' || !/^[\w-]+\.apps\.googleusercontent\.com$/.test(client))
    return denied()
  const token = read(request, sessionCookie)
  const now = Date.now()
  if (request.method === 'POST' && (url.pathname === '/login' || url.pathname === '/logout')) {
    if (request.headers.get('origin') !== url.origin) return denied()
    if (url.pathname === '/logout') {
      if (token)
        await db
          .prepare('DELETE FROM sessions WHERE token_hash=?')
          .bind(await hash(token))
          .run()
      return new Response(null, {
        status: 204,
        headers: { ...headers, 'Set-Cookie': cookie(sessionCookie, '', 0) },
      })
    }
    const nonce = read(request, challengeCookie)
    const length = Number(request.headers.get('content-length'))
    if (
      !nonce ||
      !(length > 0 && length <= 8192) ||
      request.headers.get('content-type') !== 'application/json'
    )
      return denied()
    const input = (await request.json().catch(() => null)) as { credential?: unknown } | null
    if (typeof input?.credential !== 'string') return denied()
    const result = await jwtVerify(input.credential, keys, {
      algorithms: ['RS256'],
      audience: client,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
      maxTokenAge: '10m',
    }).catch(() => null)
    const p = result?.payload
    if (!p?.sub || p.nonce !== nonce || p.email_verified !== true) return denied()
    // Google is authoritative for Gmail addresses. Preserve the original owner's existing saves.
    const owner =
      typeof p.email === 'string' &&
      p.email.endsWith('@gmail.com') &&
      p.email.toLowerCase() === ownerEmail?.toLowerCase()
    const id = owner ? 'owner' : 'google:' + p.sub
    const session = crypto.randomUUID()
    await db.batch([
      db
        .prepare('DELETE FROM sessions WHERE expires_at<=? OR token_hash=?')
        .bind(now, await hash(token ?? '')),
      db
        .prepare('INSERT INTO sessions VALUES(?,?,?)')
        .bind(await hash(session), id, now + lifetime * 1000),
    ])
    const h = new Headers(headers)
    h.append('Set-Cookie', cookie(sessionCookie, session, lifetime))
    h.append('Set-Cookie', cookie(challengeCookie, '', 0))
    return new Response(null, { status: 204, headers: h })
  }
  if (token) {
    const row = await db
      .prepare('SELECT user_id,expires_at FROM sessions WHERE token_hash=? AND expires_at>?')
      .bind(await hash(token), now)
      .first<{ user_id: string; expires_at: number }>()
    if (row) return row
  }
  return request.method === 'GET' && url.pathname === '/' ? signIn(client, verification) : denied()
}
