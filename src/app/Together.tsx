import { useEffect, useEffectEvent, useState } from 'react'
import { Check, Copy, Users } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import type { Room } from '../engine/together'
import type { Presence } from '../engine/connection'
import { api } from '../saves/journal'
import pictures from './gallery.json'
import archive from './archive.json'

export function roomPicture(room: Room) {
  return [...pictures, ...archive].find((p) => p.src === room.src)
}

export function Invite({ room, status }: { room: Room; status: Presence }) {
  const [copied, setCopied] = useState(false)
  const link = location.origin + '/#together=' + room.id
  const paired = room.paired || status === 'Together'
  return (
    <>
      <h2 id="title">Puzzle Together</h2>
      <p aria-live="polite">
        {status === 'Together'
          ? 'Your friend is here.'
          : status === 'Waiting'
            ? paired
              ? 'Your friend is offline. You can keep playing on your own.'
              : 'Keep playing while your friend joins. They’ll see your latest moves.'
            : status + '…'}
      </p>
      {!paired && (
        <QRCodeSVG
          className="inviteCode"
          value={link}
          size={162}
          marginSize={4}
          title="Scan to join the table"
        />
      )}
      <div className="inviteLink">
        <input
          aria-label="Private table link"
          readOnly
          value={link}
          onFocus={(e) => e.target.select()}
        />
        <button
          className="start"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link)
              setCopied(true)
            } catch {
              document.querySelector<HTMLInputElement>('.inviteLink input')?.select()
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <form method="dialog">
        <button className="start">Continue playing</button>
      </form>
      <p className="hint">
        {paired
          ? 'Only the two of you can return.'
          : 'The first Google account to accept gets the second seat.'}{' '}
        Find this puzzle again under Gallery → Shared tables.
      </p>
      <p className="playerKey">
        <i className={room.host ? 'jade' : 'clay'} />
        You
        <i className={room.host ? 'clay' : 'jade'} />
        Friend
      </p>
      <p className="hint">
        Pieces and trays save together. Zoom, peek and change scenes independently.
      </p>
    </>
  )
}

export function Tables({ invite, open }: { invite?: string; open: (room: Room) => void }) {
  const [rooms, setRooms] = useState<(Room & { created: number })[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const resume = useEffectEvent(open)
  useEffect(() => {
    let current = true
    api<(Room & { created: number })[]>('rooms')
      .then((saved) => {
        if (!current) return
        const existing = saved.find((room) => room.id === invite)
        if (existing) resume(existing)
        else setRooms(saved)
      })
      .catch((e) => {
        if (current) setError(e.message)
      })
    return () => {
      current = false
    }
  }, [invite])
  async function join(id: string) {
    setBusy(true)
    try {
      open(await api<Room>('rooms/join?id=' + id, {}))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join this table.')
      setBusy(false)
    }
  }
  return (
    <>
      <h2 id="title">{invite ? 'Puzzle Together' : 'Shared tables'}</h2>
      {!rooms ? (
        !error && <p>Loading tables…</p>
      ) : invite ? (
        <>
          <p>
            A friend invited you to share a puzzle. Join with this Google account to reserve your
            seat. Your solo puzzle stays saved.
          </p>
          <button className="start" disabled={busy} onClick={() => join(invite)}>
            Join table
          </button>
        </>
      ) : rooms.length ? (
        rooms.map((room) => {
          const picture = roomPicture(room)
          return (
            <button
              className="sharedRow"
              key={room.id}
              disabled={busy}
              onClick={() => join(room.id)}
            >
              <img src={picture?.thumb} alt="" />
              <span>
                {picture?.title} · {room.size}
                <small>
                  {new Date(room.created).toLocaleString()} · {room.paired ? 'Paired' : 'Inviting'}
                </small>
              </span>
              <Users />
            </button>
          )
        })
      ) : (
        <p>Pick a gallery picture and choose Puzzle Together to invite a friend.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
