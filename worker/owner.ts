// A generated 256-bit key is required. Only its derived bearer token goes in the cookie.
async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}

const cookie = '__Host-pieceful-owner'

function login(failed = false) {
  return new Response(
    `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pieceful · Private table</title>
<style>
body{margin:0;min-height:100svh;display:grid;place-items:center;background:#f7f0e3;color:#263f34;font:1rem system-ui}
form{width:min(82vw,21rem)}h1{font:italic 3.5rem Georgia;margin:0 0 2rem}
input,button{box-sizing:border-box;width:100%;padding:.9rem;border-radius:.8rem;font:inherit;margin:.5rem 0}
input{border:1px solid #847961}button{border:0;background:#254b3d;color:white;cursor:pointer}
</style><form method="post" action="/login"><h1>Pieceful</h1>
<label>Owner key<input type="password" name="key" required autocomplete="current-password"></label>
${failed ? '<p role="alert">That key didn’t match. Try again.</p>' : ''}
<button>Open private table</button></form></html>`,
    {
      status: 401,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        'X-Robots-Tag': 'noindex',
      },
    },
  )
}

export async function ownerSession(request: Request, verifier: string) {
  const url = new URL(request.url)
  if (url.protocol !== 'https:' || !/^[a-f0-9]{64}$/.test(verifier)) return false
  if (request.method === 'POST' && url.pathname === '/login') {
    const size = Number(request.headers.get('content-length'))
    if (
      request.headers.get('origin') !== url.origin ||
      !(size > 0 && size <= 256) ||
      request.headers.get('content-type') !== 'application/x-www-form-urlencoded'
    )
      return false
    const key = new URLSearchParams(await request.text()).get('key')?.trim() ?? ''
    if (!/^[\w-]{43}$/.test(key)) return login(true)
    const token = await digest(key)
    if ((await digest(token)) !== verifier) return login(true)
    return new Response(null, {
      status: 303,
      headers: {
        Location: '/',
        'Cache-Control': 'private, no-store',
        'Set-Cookie': `${cookie}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800`,
      },
    })
  }
  const token = request.headers
    .get('cookie')
    ?.match(/(?:^|; *)__Host-pieceful-owner=([a-f0-9]{64})(?:;|$)/)?.[1]
  if (token && (await digest(token)) === verifier) return true
  return request.method === 'GET' && url.pathname === '/' ? login() : false
}
