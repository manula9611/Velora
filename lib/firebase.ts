import type { DB } from './db'
import { token } from './seed'
import { day, User } from './model'
import { check, Failure, str, Payload } from './service'

export const firebaseEnabled = !!process.env.FIREBASE_WEB_API_KEY || process.env.VERCEL === '1'
async function identity(method: string, body: object) {
  const key = process.env.FIREBASE_WEB_API_KEY?.trim()
  check(key, 'Authentication is not configured.', 503)
  const res = await fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:' + method + '?key=' + encodeURIComponent(key),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, returnSecureToken: true }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    },
  )
  const data = await res.json()
  if (!res.ok) {
    const code = data.error?.message
    if (code === 'EMAIL_EXISTS') throw new Failure('Email already registered. Try signing in.', 409)
    if (code?.startsWith('WEAK_PASSWORD')) throw new Failure('Choose a stronger password.')
    if (code === 'TOO_MANY_ATTEMPTS_TRY_LATER')
      throw new Failure('Too many attempts. Try again later.', 429)
    throw new Failure('Email or password is incorrect, or the account is unavailable.', 401)
  }
  return data as { localId: string; email: string; idToken: string }
}
export async function firebaseLogin(action: string, p: Payload) {
  const registering = action === 'auth/register'
  const email = str(p.email, 180).toLowerCase()
  check(!email.endsWith('@velora.test'), 'Use your own email address.')
  const name = registering ? str(p.name, 64) : email.split('@')[0].slice(0, 64)
  const account = await identity(registering ? 'signUp' : 'signInWithPassword', {
    email,
    password: str(p.password, 160, registering ? 8 : 1),
  })
  const uid = account.localId
  check(uid && account.email && account.idToken, 'Could not verify account.', 401)
  const id = 'firebase:' + uid
  const admin = uid === process.env.VELORA_ADMIN_UID?.trim()
  return async (db: DB, sid: string, now: number) => {
    const [row] = await db(
      'SELECT id,body,suspended FROM users WHERE id=? OR email=? ORDER BY id LIMIT 1',
      id,
      email,
    )
    check(!row || (row.id === id && !Number(row.suspended)), 'This account is unavailable.', 403)
    const user: User = row
      ? JSON.parse(row.body)
      : { id, email, name, admin, watchlist: [], prefs: {}, notes: [] }
    user.admin = admin
    user.email = email
    if (row) await db('UPDATE users SET email=?,body=? WHERE id=?', email, JSON.stringify(user), id)
    else
      await db(
        'INSERT INTO users(id,email,secret,body) VALUES (?,?,?,?)',
        id,
        email,
        '',
        JSON.stringify(user),
      )
    const session = token()
    await db('DELETE FROM sessions WHERE id=?', sid)
    await db('INSERT INTO sessions VALUES(?,?,?)', session, id, now + day * 14)
    return { session, result: true }
  }
}
export async function changeFirebasePassword(user: User, old: unknown, fresh: string) {
  const account = await identity('signInWithPassword', { email: user.email, password: str(old, 160) })
  check(user.id === 'firebase:' + account.localId, 'Account mismatch.', 403)
  await identity('update', { idToken: account.idToken, password: fresh })
}
