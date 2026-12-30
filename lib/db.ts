import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { scryptSync, timingSafeEqual } from 'node:crypto'
import postgres from 'postgres'
import { initialPages, publishPages } from './cinemas'
import {
  datedProgramme,
  programmeVersion,
  catalogue,
  halls,
  programme,
  samples,
  token,
  venues,
} from './seed'
import { basePrices, Booking, dateKey, day, Hall, Movie, range, Screening, User, Venue } from './model'

type Row = Record<string, string>
type Bind = number | string
export type DB = (sql: string, ...values: Bind[]) => Promise<Row[]>
const schema = [
  'CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, body TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, secret TEXT NOT NULL, body TEXT NOT NULL, suspended INTEGER DEFAULT 0, version INTEGER DEFAULT 1)',
  'CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), expires BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS artwork (id TEXT PRIMARY KEY, mime TEXT NOT NULL, content TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS movies (id TEXT PRIMARY KEY, body TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS venues (id TEXT PRIMARY KEY, body TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS halls (id TEXT PRIMARY KEY, body TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS shows (id TEXT PRIMARY KEY, body TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS holds (id TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE REFERENCES users(id), screening TEXT NOT NULL REFERENCES shows(id), expires BIGINT NOT NULL, body TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), screening TEXT NOT NULL REFERENCES shows(id), source TEXT NOT NULL UNIQUE, body TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS inventory (screening TEXT NOT NULL REFERENCES shows(id), seat TEXT NOT NULL, claim TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY(screening,seat))',
  'CREATE INDEX IF NOT EXISTS inventory_claim ON inventory(claim)',
  'CREATE TABLE IF NOT EXISTS payments (source TEXT NOT NULL, outcome TEXT NOT NULL, stamp BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(id),body TEXT NOT NULL,expires BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS activity (actor TEXT NOT NULL,action TEXT NOT NULL,detail TEXT NOT NULL,stamp BIGINT NOT NULL)',
]
export function password(raw: string, salt = token()) {
  return salt + '.' + scryptSync(raw, salt, 64).toString('hex')
}
export function matches(raw: string, saved: string) {
  return timingSafeEqual(Buffer.from(password(raw, saved.split('.')[0])), Buffer.from(saved))
}
export async function bulk(db: DB, table: string, rows: Bind[][]) {
  for (let i = 0; i < rows.length; i += 250) {
    const group = rows.slice(i, i + 250)
    await db(
      'INSERT INTO ' +
        table +
        ' VALUES ' +
        group.map((row) => '(' + row.map(() => '?').join(',') + ')').join(','),
      ...group.flat(),
    )
  }
}
type Collection =
  'settings' | 'movies' | 'venues' | 'halls' | 'shows' | 'users' | 'bookings' | 'plans' | 'holds'
export async function list<T>(db: DB, table: Collection, where = '', ...args: Bind[]): Promise<T[]> {
  return (await db('SELECT body FROM ' + table + ' ' + where, ...args)).map((r) => JSON.parse(r.body))
}
export async function get<T>(db: DB, table: Collection, id: string) {
  return (await list<T>(db, table, 'WHERE id=?', id))[0] as T | undefined
}
export async function save(db: DB, table: Collection, obj: { id: string }) {
  await db(
    'INSERT INTO ' + table + ' (id,body) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
    obj.id,
    JSON.stringify(obj),
  )
}
export async function update(db: DB, table: Collection, obj: { id: string }) {
  await db('UPDATE ' + table + ' SET body=? WHERE id=?', JSON.stringify(obj), obj.id)
}
export async function saveOrders(db: DB, orders: Required<Booking>[]) {
  await bulk(
    db,
    'bookings',
    orders.map(({ owner, ...b }) => [b.id, owner, b.show, b.hold, JSON.stringify(b)]),
  )
  await bulk(
    db,
    'inventory',
    orders.flatMap((b) => (b.cancelled ? [] : b.seats.map((id) => [b.show, id, b.id, 'sold']))),
  )
}
const hosted = process.env.VERCEL === '1'
export const demo =
  !hosted &&
  !process.env.FIREBASE_WEB_API_KEY &&
  !process.env.VELORA_ADMIN_PASSWORD &&
  !process.env.VELORA_DEMO_PASSWORD
async function seed(db: DB, now: number) {
  const movies = catalogue(now)
  const users = range(11).map((i): User => ({
    id: 'u' + i,
    name: [
      'Maya Silva',
      'Lina',
      'Arun',
      'Devin',
      'Kavya',
      'Amara',
      'Sam',
      'Ash',
      'Nadia',
      'Ravi',
      'Cinema staff',
    ][i],
    email: (i === 10 ? 'admin' : i === 0 ? 'demo' : 'guest' + i) + '@velora.test',
    admin: i === 10,
    watchlist: [],
    prefs: {},
    notes: [],
  }))
  const guestPW = process.env.VELORA_DEMO_PASSWORD || 'Movies27!'
  const staffPW = process.env.VELORA_ADMIN_PASSWORD || 'Cinema27!'
  await bulk(
    db,
    'users(id,email,secret,body)',
    users.map((u) => [
      u.id,
      u.email,
      hosted ? '' : password(u.admin ? staffPW : guestPW),
      JSON.stringify(u),
    ]),
  )
  for (const [name, records] of Object.entries({ movies, halls, venues })) {
    await bulk(
      db,
      name,
      records.map((r: { id: string }) => [r.id, JSON.stringify(r)]),
    )
  }
  const genres = { id: 'genres', values: [...new Set(movies.map((m) => m.genre))].sort() }
  await save(db, 'settings', genres)
  if (datedProgramme) return
  const shows = [...range(10).map((i) => -1 - i * 5), ...range(8)]
    .sort((a, b) => a - b)
    .flatMap((i) => programme(dateKey(now + i * day), movies, halls, []))
  await bulk(
    db,
    'shows',
    shows.map((s) => [s.id, JSON.stringify(s)]),
  )
  const orders = samples(shows, now)
  await saveOrders(db, orders)
  await bulk(
    db,
    'payments',
    orders.map((o) => [o.hold, 'Success', o.created]),
  )
}
// The old catalogue has issued tickets. Keep its IDs and occupied screenings intact.
// Only untouched, unclaimed automatic slots may give way to the new programme.
const demoTitles = [
  'Nightfall',
  'Drift',
  'Orbit',
  'After Rain',
  'The Wildwood',
  'Red Tide',
  'Signal',
  'The Last Over',
  'Night Train',
  'Lotus',
  'Midnight Run',
  'Paper Boats',
  'Monsoon Club',
  'Salt',
  'Static',
  'Skybound',
  'Glass River',
  'North',
  'Lantern',
  'Echo',
  'Golden Hour',
  'Blackout',
  'Harbour',
  'Neon Sky',
]
export async function installListings(db: DB, now: number) {
  const existing = await list<Movie>(db, 'movies')
  const additions = catalogue(now).filter((m) => !existing.some((x) => x.id === m.id))
  const original = existing.filter(
    (m) =>
      m.id === 'm' + m.art &&
      m.title === demoTitles[m.art] &&
      m.status === (m.art < 16 ? 'showing' : 'soon') &&
      m.credits === 'VELORA original demo artwork' &&
      !m.posterId &&
      !m.backdropId,
  )
  const oldIds = new Set(original.map((m) => m.id))
  const protectedIds = new Set(
    (
      await db(
        'SELECT screening FROM bookings UNION SELECT screening FROM holds UNION SELECT screening FROM inventory',
      )
    ).map((r) => r.screening),
  )
  const plans = await db('SELECT body FROM plans WHERE expires>?', now)
  const staff = await db("SELECT detail FROM activity WHERE action IN ('movies','showtimes','prices')")
  const future = (await list<Screening>(db, 'shows')).filter(
    (s) => s.start > now && !s.cancelled && oldIds.has(s.movie),
  )
  const editable = new Set(
    original
      .filter(
        (m) =>
          !staff.some((r) => r.detail.startsWith(m.title + ' · ')) &&
          !plans.some((p) => p.body.includes('"' + m.id + '"')),
      )
      .map((m) => m.id),
  )
  for (const s of future) {
    if (
      Object.entries(basePrices).some(
        ([key, value]) => s.prices[key as keyof typeof basePrices] !== value,
      ) ||
      !/^\d{4}-\d{2}-\d{2}-v\dh\d-[0-3]$/.test(s.id) ||
      staff.some((r) => r.detail.includes(s.id)) ||
      plans.some((p) => p.body.includes(s.id))
    )
      editable.delete(s.movie)
  }
  const retired = future.filter((s) => editable.has(s.movie) && !protectedIds.has(s.id))
  async function storeRows(table: 'shows' | 'movies', rows: (Movie | Screening)[]) {
    for (let i = 0; i < rows.length; i += 200) {
      const batch = rows.slice(i, i + 200)
      await db(
        'INSERT INTO ' +
          table +
          ' (id,body) VALUES ' +
          batch.map(() => '(?,?)').join(',') +
          ' ON CONFLICT(id) DO UPDATE SET body=excluded.body',
        ...batch.flatMap((r) => [r.id, JSON.stringify(r)]),
      )
    }
  }
  await storeRows(
    'shows',
    retired.map((s) => ({ ...s, cancelled: true })),
  )
  const archived = original
    .filter((m) => editable.has(m.id))
    .map((m) => ({ ...m, status: 'archived' as const }))
  await storeRows('movies', [...archived, ...additions])
  const genres = await get<{ values: string[] }>(db, 'settings', 'genres')
  const merged = {
    id: 'genres',
    values: [...new Set([...(genres?.values || []), ...additions.map((m) => m.genre)])].sort(),
  }
  await save(db, 'settings', merged)
}
async function init(db: DB, now: number) {
  if (!hosted) for (const sql of schema) await db(sql)
  const last = await get<{ date: string; version?: string }>(db, 'settings', 'programme')
  if (last?.date === dateKey(now) && last.version === programmeVersion) return
  if (!last) await seed(db, now)
  if (datedProgramme) {
    if (last && !last.version) await installListings(db, now)
    if (last?.version !== programmeVersion) await publishPages(db, initialPages, now)
  } else if (last) {
    const upgrading = last.version !== programmeVersion
    if (upgrading) await installListings(db, now)
    const films = await list<Movie>(db, 'movies')
    const open = (await list<Venue>(db, 'venues')).filter((v) => v.open)
    const rooms = (await list<Hall>(db, 'halls')).filter((h) => open.some((v) => h.venue === v.id))
    const old = await list<Screening>(db, 'shows')
    for (let i = 0; i < 8; i++) {
      const date = dateKey(now + day * i)
      const next = programme(date, films, rooms, old).filter((s) => !upgrading || s.start > now)
      await bulk(
        db,
        'shows',
        next.map((s) => [s.id, JSON.stringify(s)]),
      )
    }
  }
  const setting = { id: 'programme', version: programmeVersion, date: dateKey(now) }
  await save(db, 'settings', setting)
}
const globalStore = globalThis as typeof globalThis & {
  velora?: {
    local?: DatabaseSync
    pg?: ReturnType<typeof postgres>
    ready?: string
    queue: Promise<unknown>
  }
}
const store = (globalStore.velora ??= { queue: Promise.resolve() } as NonNullable<
  typeof globalStore.velora
>)
async function serial<T>(run: (db: DB, now: number) => Promise<T>) {
  let today = ''
  const work = async (db: DB) => {
    const now = Date.now()
    today = programmeVersion + dateKey(now)
    if (store.ready !== today) await init(db, now)
    await db(
      "DELETE FROM inventory WHERE kind='held' AND claim IN (SELECT id FROM holds WHERE expires<=?)",
      now,
    )
    await db('DELETE FROM holds WHERE expires<=?', now)
    await db('DELETE FROM sessions WHERE expires<=?', now)
    await db('DELETE FROM attempts WHERE expires<=?', now)
    await db('DELETE FROM plans WHERE expires<=?', now)
    return run(db, Date.now())
  }
  let result: T
  if (hosted) {
    const { runCloud } = await import('./cloud')
    result = await runCloud(work)
  } else if (process.env.DATABASE_URL) {
    const pg = (store.pg ??= postgres(process.env.DATABASE_URL, { max: 3, prepare: false }))
    result = (await pg.begin(async (tx) => {
      await tx.unsafe('SELECT pg_advisory_xact_lock(270435)')
      return work(async (sql, ...args) => {
        let i = 0
        return [
          ...(await tx.unsafe(
            sql.replace(/\?/g, () => '$' + ++i),
            args,
          )),
        ] as Row[]
      })
    })) as T
  } else {
    if (!store.local) {
      mkdirSync('data', { recursive: true })
      store.local = new DatabaseSync(process.env.VELORA_SQLITE || 'data/velora.sqlite')
      store.local.exec('PRAGMA busy_timeout=8000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;')
    }
    const local = store.local
    local.exec('BEGIN IMMEDIATE')
    try {
      result = await work(async (sql, ...args) => local.prepare(sql).all(...args) as Row[])
      local.exec('COMMIT')
    } catch (e) {
      local.exec('ROLLBACK')
      throw e
    }
  }
  store.ready = today
  return result
}
// The queue is local to this process. PostgreSQL workers also take the transaction lock.
export function transaction<T>(run: (db: DB, now: number) => Promise<T>) {
  const task = store.queue.then(() => serial(run))
  store.queue = task.catch(() => {})
  return task
}
