import { DB, bulk, demo, get, list, matches, password, saveOrders, transaction, update } from './db'
import { createHash } from 'node:crypto'
import { publicData, publicShow } from './cinemas'
import { guestCatalogue } from './guest'
import { groupResults } from './planning'
import { ref, token } from './seed'
import {
  Booking,
  Data,
  day,
  Filters,
  Hall,
  Hold,
  minute,
  Movie,
  Plan,
  quote,
  Screening,
  User,
  Venue,
} from './model'
import { firebaseEnabled, firebaseLogin, changeFirebasePassword } from './firebase'
import { admin } from './staff'
export class Failure extends Error {
  constructor(
    message: string,
    public code = 400,
  ) {
    super(message)
  }
}
export function check(condition: unknown, message = 'Invalid details.', code = 400): asserts condition {
  if (!condition) throw new Failure(message, code)
}
export function str(x: unknown, max = 120, min = 1) {
  check(
    typeof x === 'string' && x.trim().length >= min && x.trim().length <= max,
    'Check the required fields and text lengths.',
  )
  return x.trim()
}
export function integer(x: unknown, min: number, max: number) {
  check(
    Number.isInteger(x) && Number(x) >= min && Number(x) <= max,
    'Expected a whole number between ' + min + ' and ' + max + '.',
  )
  return Number(x)
}
export function values(v: unknown, max = 20) {
  check(Array.isArray(v) && v.length <= max)
  return v.map((x) => str(x, 64))
}
export function oneOf<T extends string>(v: unknown, choices: readonly T[]): T {
  check(typeof v === 'string' && choices.includes(v as T), 'Choose a valid option.')
  return v as T
}
export type Payload = Record<string, unknown>
export async function release(db: DB, id: string) {
  await db("DELETE FROM inventory WHERE claim=? AND kind='held'", id)
  await db('DELETE FROM holds WHERE id=?', id)
}
export async function cancel(db: DB, b: Booking, now: number) {
  check(!b.used && !b.cancelled, 'This ticket was already checked in or cancelled.', 409)
  b.cancelled = now
  await db("DELETE FROM inventory WHERE claim=? AND kind='sold'", b.id)
  await update(db, 'bookings', b)
}
async function current(db: DB, sid: string): Promise<User | null> {
  const row = (
    await db(
      'SELECT users.body FROM users JOIN sessions ON users.id=sessions.owner WHERE sessions.id=? AND users.suspended=0',
      sid,
    )
  )[0]
  if (!row) return null
  const u: User = JSON.parse(row.body)
  if (firebaseEnabled) {
    if (!u.id.startsWith('firebase:')) return null
    u.admin = u.id === 'firebase:' + process.env.VELORA_ADMIN_UID?.trim()
  }
  return u
}
// A shared link exposes totals. The voter can also see their own choice.
type StoredPlan = Omit<Plan, 'poll'> & { ballot?: { options: string[]; votes: Record<string, string> } }
function voter(plan: string, uid: string) {
  return createHash('sha256')
    .update(plan + ':' + uid)
    .digest('hex')
}
function publicPlan({ id, expires, filters, ballot }: StoredPlan, uid: string): Plan {
  const result: Plan = { id, expires, filters }
  if (ballot) {
    const { options, votes } = ballot
    result.poll = {
      options,
      counts: options.map((s) => Object.values(votes).filter((v) => v === s).length),
      choice: uid ? votes[voter(id, uid)] : undefined,
    }
  }
  return result
}
async function state(db: DB, user: User | null, now: number): Promise<Data> {
  const uid = user?.id || ''
  const orders = user ? await list<Booking>(db, 'bookings', 'WHERE owner=?', uid) : []
  const ownedShows = new Set(orders.map((order) => order.show))
  const hold = user ? (await list<Hold>(db, 'holds', 'WHERE owner=?', uid))[0] || null : null
  if (hold) ownedShows.add(hold.show)
  const movies = (await list<Movie>(db, 'movies')).sort((a, b) => a.id.localeCompare(b.id))
  const published = new Set(
    movies.filter((m) => ['showing', 'soon'].includes(m.status)).map((m) => m.id),
  )
  const shows = (await list<Screening>(db, 'shows')).filter(
    (s) =>
      user?.admin || (!s.cancelled && s.end > now && published.has(s.movie)) || ownedShows.has(s.id),
  )
  const index = new Map(shows.map((s) => [s.id, s]))
  const ownedFilms = new Set([...ownedShows].map((id) => index.get(id)?.movie))
  for (const r of await db('SELECT screening,kind,seat FROM inventory')) {
    const s = index.get(r.screening)
    if (s) s[r.kind === 'sold' ? 'sold' : 'held'].push(r.seat)
  }
  return publicData({
    now,
    user,
    demo,
    orders,
    shows: shows.sort((a, b) => a.start - b.start),
    movies: movies.filter(
      (m) => user?.admin || ['showing', 'soon'].includes(m.status) || ownedFilms.has(m.id),
    ),
    genres: (await get<{ values: string[] }>(db, 'settings', 'genres'))!.values,
    venues: await list<Venue>(db, 'venues'),
    halls: await list<Hall>(db, 'halls'),
    hold,
    plans: user
      ? (await list<StoredPlan>(db, 'plans', 'WHERE owner=?', uid)).map((p) => publicPlan(p, uid))
      : [],
    sessions: user ? (await db('SELECT id FROM sessions WHERE owner=?', uid)).length : 0,
  })
}
async function auth(db: DB, action: string, p: Payload, now: number, sid: string) {
  const email = str(p.email, 180).toLowerCase(),
    raw = str(p.password, 160)
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.')
  const [attempt] = await db('SELECT hits FROM attempts WHERE id=?', email)
  check(Number(attempt?.hits || 0) < 10, 'Too many attempts. Try again in ten minutes.', 429)
  let [row] = await db('SELECT * FROM users WHERE email=?', email)
  let id = row?.id
  if (action === 'auth/register') {
    check(!row, 'This email already has an account. Try signing in.', 409)
    check(raw.length >= 8, 'Use a password with at least 8 characters.')
    id = token()
    const user: User = {
      id,
      email,
      name: str(p.name, 64),
      admin: false,
      prefs: {},
      notes: [],
      watchlist: [],
    }
    await db(
      'INSERT INTO users (id,email,secret,body) VALUES (?,?,?,?)',
      id,
      email,
      password(raw),
      JSON.stringify(user),
    )
  } else if (!row || Number(row.suspended) || !matches(raw, row.secret)) {
    await db(
      'INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET hits=attempts.hits+1',
      email,
      now + 10 * minute,
    )
    return { error: 'Email or password is incorrect, or this account is unavailable.', code: 401 }
  }
  const session = token()
  await db('DELETE FROM attempts WHERE id=?', email)
  await db('DELETE FROM sessions WHERE id=?', sid)
  await db('INSERT INTO sessions VALUES (?,?,?)', session, id, now + day * 14)
  return { session, result: true }
}
async function profile(db: DB, u: User, p: Payload, sid: string) {
  if (p.name !== undefined) u.name = str(p.name, 64)
  if (p.genres !== undefined) u.prefs.genres = values(p.genres, 80)
  if (p.branch !== undefined) u.prefs.branch = str(p.branch, 64, 0)
  if (p.language !== undefined) u.prefs.language = oneOf(p.language, ['English', 'සිංහල', 'தமிழ்'])
  if (p.theme !== undefined) u.prefs.theme = oneOf(p.theme, ['light', 'dark', 'system'])
  for (const k of ['contrast', 'motion'] as const) if (typeof p[k] === 'boolean') u.prefs[k] = p[k]
  if (p.newPassword) {
    const fresh = str(p.newPassword, 160, 8)
    if (firebaseEnabled) await changeFirebasePassword(u, p.currentPassword, fresh)
    else {
      const [row] = await db('SELECT secret FROM users WHERE id=?', u.id)
      check(matches(str(p.currentPassword, 160), row.secret), 'Current password does not match.')
      await db('UPDATE users SET secret=? WHERE id=?', password(fresh), u.id)
    }
  }
  if (p.endOthers || p.newPassword) await db('DELETE FROM sessions WHERE owner=? AND id<>?', u.id, sid)
  if (p.clearNotes) u.notes = []
  await update(db, 'users', u)
  return true
}
async function reserve(db: DB, u: User, p: Payload, now: number) {
  const s = await get<Screening>(db, 'shows', str(p.show))
  check(s && !s.cancelled && s.start > now, 'This screening is no longer available.', 409)
  const h = (await get<Hall>(db, 'halls', s.hall))!
  const ids = values(p.seats, 12),
    q = quote(h, s.prices, ids, integer(p.children, 0, 12))
  check(q, 'Choose available seats, complete pairs and a standard seat for every child.')
  check(q.total === p.total, 'Prices changed. Review the new total.', 409)
  const [old] = await list<Hold>(db, 'holds', 'WHERE owner=?', u.id)
  if (old) {
    if (old.show === s.id && old.seats.join() === q.seats.join() && q.children === old.children)
      return old
    throw new Failure('You already have a SeatLock. Resume or release that selection first.', 409)
  }
  const movie = await get<Movie>(db, 'movies', s.movie)
  check(
    publicShow(s) && (movie?.status === 'showing' || (s.seller && movie?.status === 'soon')),
    'This screening is no longer available.',
    409,
  )
  const busy = await db('SELECT seat FROM inventory WHERE screening=?', s.id)
  check(
    !busy.some((r) => ids.includes(r.seat)),
    'Some seats were just taken. No seats were held. Please select again.',
    409,
  )
  const hold: Hold = { ...q, id: token(), show: s.id, expires: Math.min(now + 5 * minute, s.start) }
  await db(
    'INSERT INTO holds VALUES (?,?,?,?,?)',
    hold.id,
    u.id,
    s.id,
    hold.expires,
    JSON.stringify(hold),
  )
  await bulk(
    db,
    'inventory',
    ids.map((id) => [s.id, id, hold.id, 'held']),
  )
  return hold
}
async function payment(db: DB, u: User, p: Payload, now: number) {
  const id = str(p.id),
    outcome = oneOf(p.outcome, ['Success', 'Decline', 'Cancel'])
  const [prior] = await list<Booking>(db, 'bookings', 'WHERE owner=? AND source=?', u.id, id)
  if (prior) return prior
  const [h] = await list<Hold>(db, 'holds', 'WHERE owner=? AND id=?', u.id, id)
  check(h && h.expires > now, 'Your hold has expired. Please choose seats again.', 409)
  const s = (await get<Screening>(db, 'shows', h.show))!
  const hall = (await get<Hall>(db, 'halls', s.hall))!
  const q = quote(hall, s.prices, h.seats, h.children)
  const claims = await db(
    "SELECT seat FROM inventory WHERE screening=? AND claim=? AND kind='held'",
    s.id,
    id,
  )
  check(
    q &&
      s.start > now &&
      !s.cancelled &&
      q.total === h.total &&
      q.seats.every((seat) => claims.some((r) => seat === r.seat)),
    'The screening or reservation changed.',
    409,
  )
  await db('INSERT INTO payments VALUES (?,?,?)', id, outcome, now)
  if (outcome !== 'Success') {
    if (outcome === 'Cancel') await release(db, id)
    return { outcome }
  }
  const b: Booking = {
    ...q,
    id: ref(),
    hold: id,
    show: s.id,
    created: now,
    used: 0,
    cancelled: 0,
    rating: 0,
  }
  await release(db, id)
  await saveOrders(db, [{ ...b, owner: u.id }])
  return b
}
function planFilters(p: Payload): Filters {
  const people = integer(p.people, 1, 12)
  const clock = (v: unknown) => {
    const t = str(v, 5, 0)
    check(!t || /^([01]\d|2[0-3]):[0-5]\d$/.test(t))
    return t
  }
  const date = (v: unknown) => {
    const t = str(v, 10)
    check(/^\d{4}-\d\d-\d\d$/.test(t))
    return t
  }
  return {
    people,
    children: integer(p.children, 0, people),
    budget: integer(p.budget, 1, 10000000),
    from: clock(p.from),
    until: clock(p.until),
    date: date(p.date),
    last: date(p.last),
    venue: str(p.venue, 64, 0),
    ...(Array.isArray(p.venues) && p.venues.length
      ? { venues: p.venues.slice(0, 32).map((v) => str(v, 64)) }
      : {}),
    movie: str(p.movie, 64, 0),
  }
}
async function actions(db: DB, action: string, u: User, p: Payload, sid: string, now: number) {
  switch (action) {
    case 'profile':
      return profile(db, u, p, sid)
    case 'watchlist': {
      const id = str(p.id)
      check(await get<Movie>(db, 'movies', id), 'Movie unavailable.', 404)
      u.watchlist = u.watchlist.includes(id)
        ? u.watchlist.filter((k) => k !== id)
        : [...u.watchlist, id]
      await update(db, 'users', u)
      return true
    }
    case 'groups': {
      const plan: StoredPlan = { id: token(), filters: planFilters(p), expires: now + 2 * day }
      if (p.options !== undefined) {
        const options = [...new Set(values(p.options, 3))]
        check(options.length >= 2, 'Pick two or three different shows.')
        const data = await state(db, null, now)
        const eligible = groupResults(
          { ...data, shows: data.shows.filter((s) => options.includes(s.id)) },
          plan.filters,
        )
        check(
          eligible.results.length === options.length,
          'Availability changed. Refresh the shortlist.',
          409,
        )
        plan.ballot = { options, votes: {} }
      }
      await db('INSERT INTO plans VALUES (?,?,?,?)', plan.id, u.id, JSON.stringify(plan), plan.expires)
      return publicPlan(plan, u.id)
    }
    case 'groups/vote': {
      const plan = await get<StoredPlan>(db, 'plans', str(p.id, 64))
      check(plan?.ballot, 'This poll expired or was revoked.', 404)
      const { options, votes } = plan.ballot
      const uid = voter(plan.id, u.id)
      if (p.show === '') delete votes[uid]
      else {
        const show = oneOf(p.show, options)
        const data = await state(db, null, now)
        check(
          groupResults({ ...data, shows: data.shows.filter((s) => s.id === show) }, plan.filters)
            .results.length,
          'This show no longer fits the plan.',
          409,
        )
        check(votes[uid] || Object.keys(votes).length < 100, 'The poll is full.')
        votes[uid] = show
      }
      await update(db, 'plans', plan)
      return publicPlan(plan, u.id)
    }
    case 'groups/revoke':
      await db('DELETE FROM plans WHERE owner=? AND id=?', u.id, str(p.id))
      return true
    case 'holds':
      return reserve(db, u, p, now)
    case 'holds/release': {
      const [hold] = await db('SELECT id FROM holds WHERE owner=? AND id=?', u.id, str(p.id))
      if (hold) await release(db, hold.id)
      return true
    }
    case 'payments':
      return payment(db, u, p, now)
    case 'bookings/cancel':
    case 'bookings/rate': {
      const [b] = await list<Booking>(db, 'bookings', 'WHERE owner=? AND id=?', u.id, str(p.id))
      check(b, 'Booking not found.', 404)
      if (action === 'bookings/rate') {
        check(b.used && !b.cancelled, 'Rate a film after check-in.')
        b.rating = integer(p.rating, 1, 5)
        await update(db, 'bookings', b)
      } else {
        const show = (await get<Screening>(db, 'shows', b.show))!
        check(show.start > now, 'The screening has already started.', 409)
        await cancel(db, b, now)
      }
      return true
    }
    default:
      check(action.startsWith('admin/'), 'Unknown operation.', 404)
      check(u.admin, 'Staff access required.', 403)
      return admin(db, action.slice(6), u, p, now)
  }
}
export type Reply = { result?: unknown; session?: string; error?: string; code?: number }
export function request(
  action: string,
  sid = '',
  payload: Payload = {},
  method = 'POST',
): Promise<Reply> {
  if (firebaseEnabled && method === 'POST' && (action === 'auth/register' || action === 'auth/login')) {
    return firebaseLogin(action, payload).then((login) => transaction((db, now) => login(db, sid, now)))
  }
  if (!sid && method === 'GET' && action === 'state') {
    return guestCatalogue().then(async (snapshot) => ({
      // The first visit after midnight may need to publish the new day's shows.
      result: snapshot ?? (await transaction((db, now) => state(db, null, now))),
    }))
  }
  return transaction<Reply>(async (db, now) => {
    const u = sid ? await current(db, sid) : null
    if (method === 'GET') {
      if (action === 'state') return { result: await state(db, u, now) }
      if (action.startsWith('groups/')) {
        const plan = await get<StoredPlan>(db, 'plans', action.slice(7))
        check(plan, 'This plan expired or was revoked.', 404)
        return { result: publicPlan(plan, u?.id || '') }
      }
      check(action === 'admin/overview', 'Unknown endpoint.', 404)
    } else {
      if (action === 'auth/login' || action === 'auth/register')
        return auth(db, action, payload, now, sid)
      if (action === 'auth/logout') {
        await db('DELETE FROM sessions WHERE id=?', sid)
        return { session: '', result: true }
      }
    }
    check(u, 'Sign in to continue.', 401)
    return { result: await actions(db, action, u, payload, sid, now) }
  })
}
