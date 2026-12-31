import test from 'node:test'
import { request } from '../lib/service'
import { transaction } from '../lib/db'
import { type Data, type Hold, type Booking, day } from '../lib/model'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { type DB, get, list, save } from '../lib/db'
import {
  type Screening,
  type Venue,
  type Movie,
  localDate,
  dateKey,
  quote,
  type Hall,
  fits,
  finish,
} from '../lib/model'
import { groupResults } from '../lib/planning'
import { doubleFeatures } from '../lib/outings'
import { initialPages, publishPages } from '../lib/cinemas'
import { locations, parseTheatre } from '../lib/cinema-source'
import { catalogue } from '../lib/seed'

test('Timetable parser validates offers and selects the lowest matching price', () => {
  const now = localDate('2026-12-30', '12:00')
  const row = {
    movieId: 'test',
    theatreId: locations[0][1],
    date: '2026-12-31',
    time: '19:15',
    format: '3D',
    price: 1100,
    bookingUrl: 'https://lk.bookmyshow.com/buytickets/film/20261231',
  }
  const html = (shows: unknown[]) =>
    '<script>self.__next_f.push(' +
    JSON.stringify([
      1,
      JSON.stringify({ movies: [{ id: 'test', slug: 'test-film', title: 'Test' }], showtimes: shows }),
    ]) +
    ')</script>'
  const invalid = [
    { ...row, price: 0 },
    { ...row, price: -1 },
    { ...row, bookingUrl: 'https://example.com/20261231' },
    { ...row, bookingUrl: row.bookingUrl + '2' },
    { ...row, theatreId: 'other' },
    { ...row, time: '28:15' },
  ]
  const page = parseTheatre(html([...invalid, { ...row, price: 2200 }, row]), locations[0], now)
  assert.deepEqual(page.sessions, [
    ['test-film', localDate(row.date, row.time), '3D', 1100, row.bookingUrl],
  ])
  assert.throws(() => parseTheatre(html(invalid), locations[0], now))
  assert.throws(() => parseTheatre('No connection', locations[0], now))
})

test('All cinemas preserve published fares, seller dates and times through a refresh', async () => {
  const local = new DatabaseSync(':memory:')
  const db: DB = async (query, ...args) => local.prepare(query).all(...args) as Record<string, string>[]
  try {
    for (const table of ['venues', 'halls', 'shows', 'movies'])
      local.exec('CREATE TABLE ' + table + ' (id TEXT PRIMARY KEY, body TEXT)')
    const now = initialPages[0].checked
    const films = catalogue(now)
    for (const movie of films) await save(db, 'movies', movie)
    assert.equal(initialPages.length, 10)
    await publishPages(db, initialPages, now)
    await publishPages(db, initialPages, now)
    const published = await list<Movie>(db, 'movies'),
      shows = await list<Screening>(db, 'shows'),
      halls = await list<Hall>(db, 'halls'),
      venues = await list<Venue>(db, 'venues')
    assert.equal(venues.length, 10)
    assert.ok(venues.every((v) => !v.others?.length))
    for (const m of films)
      assert.deepEqual(
        published.find((p) => p.id === m.id),
        m,
      )
    let expected = 0
    for (const page of initialPages) {
      const venue = venues.find((v) => v.source?.endsWith('/' + page.slug))!
      const hall = halls.find((h) => h.venue === venue.id)!
      assert.ok(venue.checked)
      assert.ok(page.sessions.length)
      for (const [slug, start, format, price, seller] of page.sessions) {
        if (start <= now) continue
        expected++
        assert.equal(new URL(seller).hostname, 'lk.bookmyshow.com')
        assert.ok(seller.endsWith(dateKey(start).replaceAll('-', '')))
        const movie = published.find((m) => m.listing === slug)
        assert.ok(movie, 'Missing bookable film: ' + slug)
        const s = shows.find(
          (s) => s.hall === hall.id && s.start === start && s.movie === movie.id && s.format === format,
        )!
        assert.equal(s.seller, seller)
        assert.equal(s.prices.Standard, price)
        assert.equal(quote(hall, s.prices, ['C5', 'C6'])?.total, 2 * price)
      }
    }
    assert.equal(shows.length, expected)
    const page = initialPages[0]
    const first = page.sessions.find((s) => s[1] > now)!
    const old = shows.find((s) => s.start === first[1] && s.seller === first[4])!
    const updated = {
      ...page,
      checked: now + 1000,
      sessions: page.sessions.map((row) =>
        row === first ? ([row[0], row[1], row[2], row[3] + 100, row[4]] as typeof row) : row,
      ),
    }
    await publishPages(db, [updated], now)
    await publishPages(db, [page], now)
    assert.deepEqual(await get<Screening>(db, 'shows', old.id), { ...old, withdrawn: true })
    const fresh = (await list<Screening>(db, 'shows')).filter(
      (s) => s.start === old.start && s.hall === old.hall && s.movie === old.movie && !s.withdrawn,
    )
    assert.equal(fresh.length, 1)
    assert.equal(fresh[0].prices.Standard, old.prices.Standard + 100)
    assert.notEqual(fresh[0].id, old.id)
  } finally {
    local.close()
  }
})

test('A saved timetable can sell a previously external-only session without losing its newer offers', async () => {
  process.env.DATABASE_URL = ''
  process.env.VELORA_SQLITE = ':memory:'
  process.env.VELORA_DEMO_PASSWORD = 'TestGuest01'
  const session = (
    await request('auth/login', '', { email: 'demo@velora.test', password: 'TestGuest01' })
  ).session!
  const state = async () => (await request('state', session, {}, 'GET')).result as Data
  const page = initialPages[1]
  const checked = Math.max(page.checked, Date.now()) + 1000
  const date = dateKey(checked + 2 * day)
  const start = localDate(date, '18:00')
  const seller = 'https://lk.bookmyshow.com/buytickets/new-film/' + date.replaceAll('-', '')
  const published = await transaction(async (db, now) => {
    const v = (await list<Venue>(db, 'venues')).find((v) => v.source?.endsWith('/' + page.slug))!
    const old = (await list<Screening>(db, 'shows')).filter((s) => s.hall === 'map-' + v.id)
    const offer = { title: 'New film', start, seller, fare: 850, format: '2D' }
    const saved: Venue = {
      ...v,
      checked,
      others: [offer, { ...offer, start: now - day }],
    }
    await save(db, 'venues', saved)
    await publishPages(db, [page], now)
    await publishPages(db, [page], now)
    const after = (await list<Screening>(db, 'shows')).filter((s) => s.hall === 'map-' + v.id)
    assert.deepEqual(
      after.filter((s) => s.seller !== seller),
      old,
    )
    assert.equal(after.length, old.length + 1)
    assert.equal((await get<Venue>(db, 'venues', v.id))?.checked, checked)
    return after.find((s) => s.seller === seller)!
  })
  const data = await state()
  const movie = data.movies.find((m) => m.id === published.movie)!
  assert.equal(movie.title, 'New film')
  assert.equal(movie.runtime, 0)
  assert.equal(movie.language, 'TBC')
  assert.equal(finish(published), 'TBC')
  assert.ok(fits(published, '17:00', ''))
  assert.ok(!fits(published, '17:00', '23:00'))
  const filters = { date, movie: movie.id, people: 1, budget: 5000, venue: '' }
  assert.equal(
    groupResults(data, { ...filters, last: date, children: 0, from: '', until: '' }).results.length,
    0,
  )
  assert.equal(doubleFeatures(data, { ...filters, breakMinutes: 0, access: false }).length, 0)
  const held = (
    await request('holds', session, { show: published.id, children: 0, seats: ['D8'], total: 850 })
  ).result as Hold
  // The next update supplies the missing film slug. The same reservation must survive.
  await transaction((db, now) =>
    publishPages(
      db,
      [
        {
          slug: page.slug,
          checked: checked + 1,
          titles: { 'new-film-tamil': movie.title },
          sessions: [['new-film-tamil', start, '2D', 850, seller]],
        },
      ],
      now,
    ),
  )
  const refreshed = await state()
  assert.equal(refreshed.hold?.id, held.id)
  assert.equal(refreshed.movies.find((m) => m.listing === 'new-film-tamil')?.id, movie.id)
  assert.equal(refreshed.shows.find((s) => s.id === published.id)?.language, 'Tamil')
  const payment = (await request('payments', session, { id: held.id, outcome: 'Success' }))
    .result as Booking
  assert.equal(payment.total, 850)
  assert.equal(payment.show, published.id)
  const booked = await state()
  assert.ok(booked.orders.some((b) => b.id === payment.id))
  assert.deepEqual(booked.shows.find((s) => s.id === published.id)?.sold, ['D8'])
})

test('A fare update preserves existing holds and tickets but prevents new sales at the old fare', async () => {
  process.env.DATABASE_URL = ''
  process.env.VELORA_SQLITE = ':memory:'
  process.env.VELORA_DEMO_PASSWORD = 'TestGuest01'
  const session = (
    await request('auth/login', '', { email: 'demo@velora.test', password: 'TestGuest01' })
  ).session!
  const state = async (sid = '') => (await request('state', sid, {}, 'GET')).result as Data
  const page = initialPages[0]
  const checked = Math.max(Date.now(), page.checked) + 100
  const time = localDate(dateKey(checked + 2 * day), '14:15')
  const seller = 'https://lk.bookmyshow.com/buytickets/film/' + dateKey(time).replaceAll('-', '')
  const change = (price: number, offset: number) =>
    transaction((db, now) =>
      publishPages(
        db,
        [
          {
            ...page,
            checked: checked + offset,
            sessions: [['ekageyi-sokari-sinhala', time, '2D', price, seller]],
          },
        ],
        now,
      ),
    )
  await change(800, 1)
  const before = (await state()).shows.find((s) => s.seller === seller)!
  const input = { show: before.id, children: 0, seats: ['C5'], total: 800 }
  const held = (await request('holds', session, input)).result as Hold
  await change(900, 2)
  const newState = await state()
  assert.equal(
    newState.shows.some((s) => s.id === before.id),
    false,
  )
  assert.equal(newState.shows.find((s) => s.seller === seller)!.prices.Standard, 900)
  assert.equal((await state(session)).hold?.total, 800)
  const booking = (await request('payments', session, { id: held.id, outcome: 'Success' }))
    .result as Booking
  assert.equal(booking.total, 800)
  assert.equal((await state(session)).shows.find((s) => s.id === booking.show)?.prices.Standard, 800)
  await assert.rejects(request('holds', session, { ...input, seats: ['C6'] }), /no longer available/)
})
