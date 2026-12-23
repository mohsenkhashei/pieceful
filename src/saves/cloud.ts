import { compare, personalBests, type Entry } from './challenge'
import { initializeApp } from '@firebase/app'
import {
  getAuth,
  connectAuthEmulator,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from '@firebase/auth'
import {
  getDatabase,
  connectDatabaseEmulator,
  ref,
  runTransaction,
  get,
  onValue,
} from '@firebase/database'
import { merge, recoverProfile, type Profile } from './profile'

const demo = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === '1'
const app = initializeApp(
  demo
    ? {
        apiKey: 'demo-pieceful',
        projectId: 'demo-pieceful',
        authDomain: 'demo-pieceful.firebaseapp.com',
        databaseURL: 'https://demo-pieceful-default-rtdb.firebaseio.com',
      }
    : {
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
      },
)
const auth = getAuth(app)
const db = getDatabase(app)
if (demo) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
}

export const watch = (
  changed: (user: { uid: string; displayName: string | null } | null) => void,
) => onAuthStateChanged(auth, changed)
export const login = () => signInWithPopup(auth, new GoogleAuthProvider())
export const logout = () => signOut(auth)

function player(uid: string) {
  if (auth.currentUser?.uid !== uid) throw Error('Account changed')
  return ref(db, 'players/' + uid)
}
function decode(value: string | null) {
  return recoverProfile(value === null ? null : JSON.parse(value))
}
export async function load(uid: string) {
  return decode((await get(player(uid))).val())
}
export async function sync(uid: string, local: Profile) {
  const result = await runTransaction(
    player(uid),
    (value) => {
      const combined = JSON.stringify(merge(decode(value), local))
      if (combined !== value) return combined
    },
    { applyLocally: false },
  )
  const profile = decode(result.snapshot.val())
  await publish(uid, profile)
  return profile
}

export function leaders(key: string, update: (rows: Record<string, Entry> | null) => void) {
  return onValue(
    ref(db, 'boards/' + key),
    (snapshot) => update(snapshot.val() ?? {}),
    () => update(null),
  )
}

const published = new Map<string, Entry>()
async function publish(uid: string, profile: Profile) {
  for (const [key, entry] of personalBests(profile)) {
    const path = 'boards/' + key + '/' + uid
    const daily = !key.startsWith('all-')
    const known = published.get(path)
    if (known && compare(entry, known, daily) >= 0) continue
    if (auth.currentUser?.uid !== uid) return
    await runTransaction(
      ref(db, path),
      (old: Entry | null) => {
        if (!old || compare(entry, old, daily) < 0) return entry
      },
      { applyLocally: false },
    )
    published.set(path, entry)
  }
}
