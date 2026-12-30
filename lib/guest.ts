import { publicData } from './cinemas'
import { programmeVersion } from './seed'
import { type DB, demo, transaction } from './db'
import { type Data, type Screening, type Movie, dateKey } from './model'

// A single statement sees one inventory snapshot, even if a sale commits mid-request.
// Only the seat number and occupancy leave the inventory table.
export async function guestSnapshot(db: DB, now: number, postgres: boolean): Promise<Data | null> {
  const end = postgres ? "CAST(body AS jsonb) ->> 'end'" : "json_extract(body, '$.end')"
  const rows = await db(
    `WITH upcoming AS (
       SELECT id, body FROM shows WHERE CAST(${end} AS BIGINT) > ?
     )
     SELECT 'setting' AS category, body, '' AS seat, '' AS kind FROM settings
        WHERE id IN ('programme', 'genres')
     UNION ALL SELECT 'movie', body, '', '' FROM movies
     UNION ALL SELECT 'venue', body, '', '' FROM venues
     UNION ALL SELECT 'hall', body, '', '' FROM halls
     UNION ALL SELECT 'show', body, '', '' FROM upcoming
     UNION ALL SELECT 'inventory', i.screening, i.seat, i.kind FROM inventory i
        JOIN upcoming s ON s.id = i.screening
        LEFT JOIN holds h ON h.id = i.claim
        WHERE i.kind = 'sold' OR (i.kind = 'held' AND h.expires > ?)`,
    now,
    now,
  )
  function collection<T>(category: string): T[] {
    return rows.filter((r) => r.category === category).map((r) => JSON.parse(r.body))
  }
  const settings = collection<{ id: string; date?: string; version?: string; values?: string[] }>(
    'setting',
  )
  const genres = settings.find((s) => s.id === 'genres')?.values
  const current = settings.find((s) => s.id === 'programme')
  if (!genres || current?.date !== dateKey(now) || current.version !== programmeVersion) return null
  const movies = collection<Movie>('movie')
    .filter((m) => ['showing', 'soon'].includes(m.status))
    .sort((a, b) => a.id.localeCompare(b.id))
  const published = new Set(movies.map((m) => m.id))
  const shows = collection<Screening>('show')
    .filter((s) => !s.cancelled && published.has(s.movie))
    .sort((a, b) => a.start - b.start)
  const index = new Map(shows.map((s) => [s.id, s]))
  for (const r of rows) {
    if (r.category !== 'inventory') continue
    const s = index.get(r.body)
    if (s) s[r.kind === 'sold' ? 'sold' : 'held'].push(r.seat)
  }
  return publicData({
    now,
    demo,
    genres,
    shows,
    movies,
    venues: collection('venue'),
    halls: collection('hall'),
    user: null,
    orders: [],
    plans: [],
    hold: null,
    sessions: 0,
  })
}

export async function guestCatalogue() {
  if (process.env.VERCEL === '1') {
    const { readCloud } = await import('./cloud')
    return guestSnapshot(readCloud, Date.now(), true)
  }
  return transaction((db, now) => guestSnapshot(db, now, !!process.env.DATABASE_URL))
}
