import type { Database } from './db'

const windowMs = 30 * 86400000
export async function visit(
  db: Database,
  request: Request,
  player: string,
  now: number,
  source: unknown,
) {
  const ua = request.headers.get('user-agent') || ''
  const country = (request as Request & { cf?: { country?: string } }).cf?.country
  const lang = request.headers.get('accept-language')?.split(/[,;]/)[0] || ''
  const ref = typeof source === 'string' && /^[a-z0-9.-]{1,128}$/i.test(source) ? source : 'Direct'
  const browser = /Edg/.test(ua)
    ? 'Edge'
    : /Firefox|FxiOS/.test(ua)
      ? 'Firefox'
      : /Chrome|CriOS/.test(ua)
        ? 'Chrome'
        : /Safari/.test(ua)
          ? 'Safari'
          : 'Other'
  const platform = /iPhone|iPad|iPod/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Macintosh/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Other'
  const device = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua)
    ? 'Tablet'
    : /Mobi|iPhone/i.test(ua)
      ? 'Phone'
      : 'Desktop'
  const id = crypto.randomUUID()
  await db.batch([
    db.prepare('DELETE FROM visits WHERE started_at < ?').bind(now - windowMs),
    db
      .prepare(
        'INSERT INTO visits(id,player,started_at,seen_at,country,device,browser,platform,language,source) VALUES(?,?,?,?,?,?,?,?,?,?)',
      )
      .bind(
        id,
        player,
        now,
        now,
        country && /^[A-Z]{2}$/.test(country) ? country : null,
        device,
        browser,
        platform,
        /^[a-z-]{2,20}$/i.test(lang) ? lang : '',
        ref,
      ),
  ])
  return { id }
}

export async function report(db: Database, now: number) {
  const since = now - windowMs
  const totals = await db
    .prepare(
      'SELECT COUNT(*) AS visits, COUNT(DISTINCT player) AS visitors, COALESCE(SUM(active_ms),0) AS active FROM visits WHERE started_at>=?',
    )
    .bind(since)
    .first()
  const { results } = await db
    .prepare(
      `SELECT p.rowid AS visitor,p.guest, v.started_at,v.seen_at,v.active_ms,v.country,v.device,v.browser,v.platform,v.language,v.source,v.starts,v.moves,v.finishes,v.flagged
    FROM visits v JOIN players p ON p.id=v.player WHERE v.started_at>=? ORDER BY v.started_at DESC LIMIT 100`,
    )
    .bind(since)
    .all()
  return { totals, rows: results }
}
