import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import assert from 'node:assert/strict'
import { installListings, type DB, get, list, save } from '../lib/db'
import { basePrices, dateKey, day, type Movie, type Screening, overlap, quote } from '../lib/model'
import { catalogue, halls, programme } from '../lib/seed'
import messages from '../app/messages.json'

test('Every playing title has bookable sessions, a translated synopsis and a matching published fare', () => {
  const now = Date.now(),
    films = catalogue(now)
  assert.equal(new Set(films.map((m) => m.id)).size, 24)
  for (const m of films) {
    assert.match(m.listing!, /^[a-z0-9-]+$/)
    const [si, ta] = messages[m.synopsis as keyof typeof messages]
    assert.match(si, /[\u0d80-\u0dff]/)
    assert.match(ta, /[\u0b80-\u0bff]/)
  }
  const shows = Array.from({ length: 7 }, (_, i) =>
    programme(dateKey(now + day * i), films, halls, []),
  ).flat()
  const playing = films.filter((m) => m.status === 'showing')
  assert.equal(playing.length, 16)
  assert.deepEqual(new Set(shows.map((s) => s.movie)), new Set(playing.map((m) => m.id)))
  assert.deepEqual(new Set(shows.map((s) => s.format)), new Set(['2D', '3D']))
  for (const [i, s] of shows.entries()) {
    assert.ok(!shows.slice(i + 1).some((t) => overlap(s, t)))
    const hall = halls.find((h) => h.id === s.hall)!
    assert.equal(quote(hall, s.prices, ['C5'], 0)?.total, s.format === '3D' ? 1200 : 1000)
  }
})

test('Catalogue upgrade preserves past screenings, tickets, holds and staff changes and can run twice', async () => {
  const sql = new DatabaseSync(':memory:')
  const db: DB = async (query, ...args) => sql.prepare(query).all(...args) as Record<string, string>[]
  try {
    for (const table of ['movies', 'shows', 'settings'])
      sql.exec('CREATE TABLE ' + table + ' (id TEXT PRIMARY KEY,body TEXT)')
    for (const table of ['bookings', 'inventory', 'holds'])
      sql.exec('CREATE TABLE ' + table + ' (screening TEXT)')
    sql.exec(
      'CREATE TABLE plans (body TEXT,expires INTEGER); CREATE TABLE activity (action TEXT,detail TEXT)',
    )
    const now = Date.now(),
      date = dateKey(now + day)
    const films = catalogue(now)
    for (const [art, title] of ['Nightfall', 'Drift', 'Orbit', 'After Rain'].entries()) {
      const film = { ...films[art], art, title, id: 'm' + art, credits: 'VELORA original demo artwork' }
      await save(db, 'movies', film)
    }
    const original = programme(date, films, halls, [])
      .slice(0, 8)
      .map((s, i) => ({
        ...s,
        id: s.id.slice(3),
        movie: i < 5 ? 'm0' : 'm' + (i - 4),
        prices: { ...basePrices },
      }))
    original[4].start = now - day
    original[4].end = now - day / 2
    original[5].prices.Standard = 1350
    for (const s of original) await save(db, 'shows', s)
    for (const [i, table] of ['bookings', 'holds', 'inventory'].entries())
      await db('INSERT INTO ' + table + ' VALUES (?)', original[i].id)
    await db('INSERT INTO activity VALUES (?,?)', 'movies', 'Orbit · showing → showing')
    await db('INSERT INTO plans VALUES (?,?)', JSON.stringify({ movie: 'm3' }), now + day)
    await installListings(db, now)
    await installListings(db, now)
    for (const [i, s] of original.entries())
      assert.deepEqual(await get(db, 'shows', s.id), i === 3 ? { ...s, cancelled: true } : s)
    const movies = await list<Movie>(db, 'movies')
    assert.equal(movies.length, 28)
    assert.equal(movies.find((m) => m.id === 'm0')?.title, 'Nightfall')
    assert.deepEqual(
      movies.filter((m) => m.status === 'archived').map((m) => m.id),
      ['m0'],
    )
    const next = programme(date, movies, halls, await list<Screening>(db, 'shows'))
    for (const s of next) assert.ok(!original.slice(0, 3).some((t) => overlap(s, t)))
    assert.ok(next.some((s) => s.start === original[3].start && s.hall === original[3].hall))
  } finally {
    sql.close()
  }
})
