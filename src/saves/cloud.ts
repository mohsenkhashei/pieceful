import { initializeApp } from '@firebase/app'
import {
  getAuth,
  connectAuthEmulator,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from '@firebase/auth'
import { getDatabase, connectDatabaseEmulator, ref, runTransaction, get } from '@firebase/database'
import { merge, readProfile, type Profile } from './profile'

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
  return readProfile(value === null ? null : JSON.parse(value))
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
  return decode(result.snapshot.val())
}
