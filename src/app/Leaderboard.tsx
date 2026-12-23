import { useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { timeLabel } from '../engine/session'
import { compare, type Entry } from '../saves/challenge'
import type { Library } from '../saves/library'

function label(uid: string) {
  let hash = 0
  for (const c of uid) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  return ['Maple', 'Cedar', 'Willow', 'Birch', 'Aspen'][hash % 5] + ' ' + ((hash % 997) + 1)
}

export function Leaderboard({
  library,
  board,
  time,
}: {
  library: Library
  board: string
  time?: number
}) {
  const { cloud, user } = library
  const [data, setData] = useState<Record<string, Entry> | null>()
  useEffect(() => {
    if (!cloud) return
    const timer = setTimeout(() => setData(null), 5000)
    const stop = cloud.leaders(board, (value) => {
      clearTimeout(timer)
      setData(value)
    })
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [cloud, board])
  const daily = !board.startsWith('all-')
  const rows = Object.entries(data ?? {}).sort((a, b) => compare(a[1], b[1], daily))
  const mine = rows.findIndex(([id]) => id === user?.uid)
  const other = rows.find(([id]) => id !== user?.uid)
  const gap =
    time != null && other ? Math.floor(time / 1000) - Math.floor(other[1].ms / 1000) : undefined
  return (
    <section className="ranking" aria-label="Leaderboard">
      <strong>
        <Trophy size={16} />
        {daily ? 'Daily leaderboard' : 'Leaderboard'}
      </strong>
      {!cloud || data === null ? (
        <small>Leaderboard offline</small>
      ) : !data ? (
        <small>Loading results…</small>
      ) : (
        <>
          {rows.length === 0 && <small>No results yet for these settings.</small>}
          {rows.length > 0 && (
            <ol>
              {rows.map(([id, row], index) =>
                index < 5 || index === mine ? (
                  <li key={id} className={index === mine ? 'mine' : ''}>
                    <span>
                      {index + 1}. {index === mine ? 'You' : label(id)}
                    </span>
                    <time>{timeLabel(Math.floor(row.ms / 1000))}</time>
                    <span>{row.score.toLocaleString('en-US')} pts</span>
                  </li>
                ) : null,
              )}
            </ol>
          )}
          {gap !== undefined && daily && (
            <small>
              {gap === 0
                ? 'You matched the fastest other player to the second.'
                : `You were ${timeLabel(Math.abs(gap))} ${gap < 0 ? 'faster' : 'slower'} than the fastest other player.`}
            </small>
          )}
          {!user && <small>Sign in through My progress to share your results.</small>}
        </>
      )}
    </section>
  )
}
