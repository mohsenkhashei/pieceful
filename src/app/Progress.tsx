import { useState } from 'react'
import { BookOpen, Clock3, CloudCheck, HardDrive, LogOut, Trophy, UserRound } from 'lucide-react'
import { timeLabel } from '../engine/session'
import { progress } from '../saves/profile'
import { demo, type Library } from '../saves/library'
import pictures from './gallery.json'

export function Progress({ library }: { library: Library }) {
  const { user, cloud, profile, status } = library
  const { completed, pictures: collection, seconds, nextSize, best } = progress(profile)
  const [times, setTimes] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  async function account() {
    if (!cloud) return
    setPending(true)
    setError('')
    try {
      if (user) {
        await library.flush()
        await cloud.logout()
      } else await cloud.login()
    } catch {
      setError(
        user
          ? 'Couldn’t sign out. Try again.'
          : 'Sign-in didn’t finish. Check that popups are allowed, or keep playing as a guest.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <>
      <h2 id="title">My progress</h2>
      <div className="player">
        <UserRound />
        <div>
          <strong>{user?.displayName || (user ? 'Player' : 'Guest')}</strong>
          <small>
            {user && status === 'Synced' ? <CloudCheck /> : <HardDrive />}
            {status}
          </small>
        </div>
        {cloud && (
          <button className="account" disabled={pending} onClick={account}>
            {user ? (
              <>
                <LogOut /> Sign out
              </>
            ) : demo ? (
              'Test sign-in'
            ) : (
              'Sign in with Google'
            )}
          </button>
        )}
      </div>
      {error && (
        <p className="hint" role="alert">
          {error}
        </p>
      )}
      {demo && <p className="hint">Local Firebase test. Use a fictional account.</p>}
      {!user && cloud && profile.table && (
        <p className="hint">
          A new account copies your guest progress. Existing accounts open their own table.
        </p>
      )}
      <div className="totals">
        <div>
          <strong>{completed.length}</strong>Finished
        </div>
        <div>
          <strong>
            {collection.length} / {pictures.length}
          </strong>
          Pictures
        </div>
        <div>
          <strong>{timeLabel(seconds)}</strong>Time played
        </div>
      </div>
      <div className="shelfTabs choices">
        <button aria-pressed={!times} onClick={() => setTimes(false)}>
          <BookOpen />
          Collection
        </button>
        <button aria-pressed={times} onClick={() => setTimes(true)}>
          <Clock3 />
          Best times
        </button>
      </div>
      {!completed.length ? (
        <div className="emptyShelf">
          <Trophy />
          <h3>Your first puzzle</h3>
          <p>Finish a puzzle to add its picture and best time here.</p>
        </div>
      ) : times ? (
        <div className="resultsTable">
          <table>
            <thead>
              <tr>
                <th>Picture</th>
                <th>Pieces</th>
                <th>Mode</th>
                <th>Best</th>
              </tr>
            </thead>
            <tbody>
              {best.map((p) => (
                <tr key={p.id}>
                  <td>{pictures.find((pic) => pic.src === p.src)?.title}</td>
                  <td>{p.size.toLocaleString('en-US')}</td>
                  <td>
                    {p.mode}
                    <small>{p.hard ? 'Hard' : 'Easy'}</small>
                  </td>
                  <td>{timeLabel(Math.floor(p.finished! / 1000))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="collection">
          {collection.map((src) => {
            const picture = pictures.find((p) => p.src === src)
            if (!picture) return null
            const sizes = [
              ...new Set(completed.filter((p) => p.src === src).map((p) => p.size)),
            ].sort((a, b) => a - b)
            return (
              <figure key={src}>
                <img src={picture.thumb} alt="" />
                <figcaption>
                  {picture.title}
                  <small>{sizes.map((n) => n.toLocaleString('en-US')).join(' · ')} pieces</small>
                </figcaption>
              </figure>
            )
          })}
        </div>
      )}
      {nextSize && (
        <p className="nextSize">
          Try {nextSize.toLocaleString('en-US')} pieces{' '}
          {completed.length ? 'next' : 'to get started'}.
        </p>
      )}
    </>
  )
}
