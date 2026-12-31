import './fixed-programme'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  basePrices,
  Booking,
  clock,
  Data,
  dateKey,
  day,
  finish,
  fits,
  Hold,
  localDate,
  minute,
  overlap,
  quote,
  Screening,
  smartSeat,
  seatOptions,
  validLayout,
  Plan,
  StaffData,
} from '../lib/model'
import { groupResults, initialGroupPlan, hallSlot, nextScreenings } from '../lib/planning'
import { venues, halls, programme, catalogue } from '../lib/seed'
import { guestSnapshot } from '../lib/guest'
import { transaction } from '../lib/db'
import { request, Payload } from '../lib/service'

process.env.DATABASE_URL = ''
process.env.VELORA_SQLITE = ':memory:'
process.env.VELORA_DEMO_PASSWORD = 'TestGuest01'
process.env.VELORA_ADMIN_PASSWORD = 'TestStaff01'
const h = halls[1],
  date = dateKey(Date.now() + day),
  films = catalogue(Date.now())
const s = programme(date, films, halls, []).find((s) => s.hall === h.id && clock(s.start) === '18:30')!
const block = ['F7', 'F8', 'F9', 'F10']
const input = { show: s.id, seats: block, children: 0, total: 4000 }
const getState = async (sid = '') => (await request('state', sid, {}, 'GET')).result as Data
const send = async <T>(op: string, sid: string, p: Payload = {}) =>
  (await request(op, sid, p)).result as T
const register = async (email: string) =>
  (await request('auth/register', '', { email, name: 'QA Guest', password: 'Example27!' })).session!
const login = async (email: string, password: string) =>
  (await request('auth/login', '', { email, password })).session!
const shift = (start: number): Screening => ({ ...s, start, end: start + 125 * minute })
const plan = {
  people: 4,
  children: 0,
  budget: 4500,
  date,
  last: date,
  from: '17:00',
  until: '21:00',
  venue: '',
  movie: 'lk00',
}
const data: Data = {
  movies: films,
  halls,
  venues,
  shows: [s],
  now: localDate(date),
  orders: [],
  genres: [],
  hold: null,
  user: null,
  plans: [],
  sessions: 0,
  demo: true,
}
test('First group visit skips late, full and over-budget sessions before choosing the earliest usable evening', () => {
  const tomorrow = shift(s.start + day)
  const late = shift(localDate(date, '20:30'))
  const full = {
    ...s,
    sold: Array.from(
      { length: h.rows * h.cols },
      (_, i) => String.fromCharCode(65 + Math.floor(i / h.cols)) + ((i % h.cols) + 1),
    ),
  }
  const premium = { ...s, prices: { ...s.prices, Standard: 1200 } }
  for (const first of [late, full, premium, { ...s, cancelled: true }]) {
    const filters = initialGroupPlan({ ...data, shows: [first, tomorrow] })
    assert.equal(filters.date, dateKey(tomorrow.start))
    assert.equal(filters.last, filters.date)
  }
  assert.equal(initialGroupPlan(data).date, date)
  assert.equal(initialGroupPlan({ ...data, shows: [] }).date, date)
})
test('Alternatives change just one limit, preserving cinema and group size', () => {
  const limited = { ...plan, budget: 3999 }
  const { results, alternatives } = groupResults(data, limited)
  assert.equal(results.length, 0)
  assert.deepEqual(alternatives[0].change, { key: 'budget', value: 4000, delta: 1 })
  assert.equal(groupResults(data, { ...limited, from: '18:45' }).alternatives.length, 0)
  assert.equal(groupResults(data, { ...plan, venues: ['v1', 'v2'] }).results.length, 0)
  assert.deepEqual(groupResults(data, { ...plan, venues: ['v1', 'v0'] }).results[0].q.seats, block)
  assert.equal(groupResults(data, { ...plan, from: '18:45' }).alternatives[0].change?.value, '18:30')
  assert.equal(groupResults(data, { ...plan, until: '20:30' }).alternatives[0].change?.value, '20:35')
  assert.equal(groupResults(data, { ...plan, until: '20:35' }).results.length, 1)
})
test('The nearest available screening ignores cancelled, full and past shows', () => {
  const earlier = shift(s.start - minute)
  assert.equal(nextScreenings({ ...data, shows: [s, earlier] }).get(s.movie)?.start, earlier.start)
  assert.equal(
    nextScreenings({
      ...data,
      shows: [
        { ...s, cancelled: true },
        { ...s, held: Array(h.cols * h.rows).fill('A1') },
      ],
    }).size,
    0,
  )
  assert.equal(nextScreenings({ ...data, now: s.start }).size, 0)
  const closed = { ...h, id: 'closed-hall', venue: 'closed-venue' }
  const mixed = nextScreenings({
    ...data,
    venues: [...data.venues, { ...data.venues[0], id: closed.venue, open: false }],
    halls: [...data.halls, closed],
    shows: [
      { ...earlier, hall: closed.id },
      { ...earlier, hall: 'missing' },
      { ...earlier, withdrawn: true },
      s,
    ],
  })
  assert.equal(mixed.get(s.movie), s)
})
test('Comparison offers separate blocks subject to the same budget and access rules', () => {
  const options = seatOptions(h, s, 4, 4000)
  const other = options.find((o) => o.seats.every((id) => !block.includes(id)))
  assert.equal(other?.total, 4000)
  assert.ok(seatOptions(h, s, 2, 4000, 0, 'Group', true).every((o) => o.seats.includes('A1')))
  assert.equal(seatOptions(h, s, 4, 3999).length, 0)
})
test('Hall scheduling skips consecutive conflicts and allows a show when cleanup ends', () => {
  const later = shift(s.end + 10 * minute)
  assert.equal(hallSlot([s], h.id, later.start, 135).free, later.start)
  assert.equal(hallSlot([later, s], h.id, s.start, 135).free, later.end + 10 * minute)
  assert.equal(hallSlot([{ ...s, cancelled: true }], h.id, s.start, 135).free, s.start)
  assert.equal(hallSlot([s], h.id, s.start - 135 * minute, 135).conflicts.length, 0)
  assert.equal(hallSlot([s], h.id, s.start - 134 * minute, 135).conflicts.length, 1)
})
test('Reference finish includes trailers exactly once', () => {
  assert.equal(s.end - s.start, 125 * minute)
  assert.equal(finish(s), '20:35')
  assert.ok(fits(s, '18:30', '20:35'))
  assert.ok(!fits(s, '18:31', '21:00'))
  assert.ok(!fits(s, '18:00', '20:34'))
  assert.ok(overlap(s, shift(s.end + 9 * minute)))
  assert.ok(!overlap(s, shift(s.end + 10 * minute)))
  assert.ok(!overlap(s, { ...s, hall: 'other' }))
})
test('Overnight screenings include the next date', () => {
  const late = shift(localDate(date, '23:40'))
  assert.match(finish(late), /^01:45 · /)
  assert.ok(fits(late, '23:30', '01:45'))
  assert.ok(!fits(late, '23:30', '01:44'))
})
test('Seed has 24 films, four hall layouts, 48 daily screenings', () => {
  assert.equal(films.length, 24)
  assert.equal(films.filter((f) => f.status === 'showing').length, 16)
  assert.equal(new Set(films.map((f) => f.genre)).size, 12)
  assert.equal(new Set(halls.map((h) => h.cols)).size, 4)
  const programmeToday = programme(date, films, halls, [])
  assert.equal(programmeToday.length, 48)
  assert.ok(halls.every(validLayout))
  for (const a of programmeToday) assert.ok(!programmeToday.some((b) => a !== b && overlap(a, b)))
})
test('Aisles, missing pairs, and unknown labels are rejected', () => {
  assert.ok(!validLayout({ ...h, aisles: [1] }))
  assert.ok(!validLayout({ ...h, aisles: [2, 2] }))
  assert.ok(!validLayout({ ...h, custom: { F7: 'Couple' } }))
  assert.ok(!validLayout({ ...h, custom: { Z100: 'Standard' } }))
})
test('SmartSeat recommends the example four seats within budget', () => {
  assert.deepEqual(smartSeat(h, s, 4, 4500)?.seats, block)
  assert.equal(smartSeat(h, s, 4, 3999), null)
  assert.equal(smartSeat(h, s, 4, 3650, 1)?.total, 3650)
  assert.equal(smartSeat(h, s, 4, 4000, 0, 'Value')?.total, 4000)
  assert.ok(smartSeat(h, s, 2, 2500, 0, 'Best overall', true)?.seats.includes('A1'))
})
test('SmartSeat cannot cross an aisle or sell occupied positions', () => {
  for (const mode of ['Best overall', 'Value', 'Group', 'Aisle', 'Best view'] as const) {
    const result = smartSeat({ ...h, aisles: [8] }, s, 4, 4500, 0, mode)!
    assert.ok(!result.seats.includes('F8') || !result.seats.includes('F9'))
    assert.ok(
      !smartSeat(h, { ...s, sold: ['F8'], held: ['F9'] }, 4, 4500, 0, mode)?.seats.some(
        (k) => k === 'F8' || k === 'F9',
      ),
    )
  }
})
test('Pricing across categories, children, duplicate labels and paired seats', () => {
  assert.equal(quote(h, basePrices, ['F1', 'F2', 'F3'], 1)?.total, 2650)
  assert.equal(quote(h, basePrices, ['G1', 'H1', 'I3'])?.total, 5400)
  assert.equal(quote(h, basePrices, ['I1', 'I2'])?.total, 3200)
  assert.equal(quote(h, basePrices, ['I1', 'I2'])?.lines.length, 1)
  for (const seats of [['I1'], ['I2'], ['A2'], ['A0'], ['F17'], ['F7', 'F7'], ['J1'], []])
    assert.equal(quote(h, basePrices, seats), null)
  assert.equal(quote(h, basePrices, ['G1'], 1), null)
  assert.equal(quote(h, basePrices, ['F1'], 2), null)
})
test('Server session, ownership, booking concurrency and operations', async (t) => {
  const a = await register('one@velora.test'),
    b = await register('two@velora.test'),
    admin = await login('admin@velora.test', 'TestStaff01')
  const before = await getState()
  assert.equal(before.user, null)
  assert.equal(before.orders.length, 0)
  assert.equal((await send<StaffData>('admin/overview', admin)).orders.length, 120)
  await t.test('Public reads match the signed-out catalogue without disclosing a session', async () => {
    const signedOut = await getState('not-an-active-session')
    assert.deepEqual({ ...before, now: 0 }, { ...signedOut, now: 0 })
    await transaction(async (db, now) => {
      assert.equal(await guestSnapshot(db, now + day, false), null)
    })
  })
  await t.test('Accounts and role checks', async () => {
    assert.equal((await getState(a)).user?.admin, false)
    assert.equal((await getState(admin)).user?.admin, true)
    await assert.rejects(register('one@velora.test'), /already has an account/)
    await assert.rejects(register('invalid'), /valid email/)
    await assert.rejects(send('holds', '', input), /Sign in/)
    for (const route of ['showtimes', 'movies', 'verify', 'users', 'overview', 'prices', 'halls'])
      await assert.rejects(send('admin/' + route, a), /Staff access/)
    assert.ok(
      (await request('auth/login', '', { email: 'one@velora.test', password: 'incorrect' })).error,
    )
    const session = await login('one@velora.test', 'Example27!')
    assert.equal((await getState(a)).sessions, 2)
    await send('profile', a, { theme: 'light', genres: ['Mystery'], endOthers: true })
    assert.equal((await getState(a)).user?.prefs.theme, 'light')
    assert.equal((await getState(session)).user, null)
    await send('watchlist', a, { id: 'lk00' })
    assert.deepEqual((await getState(a)).user?.watchlist, ['lk00'])
    assert.deepEqual((await getState(b)).user?.watchlist, [])
  })
  await t.test('Revocable sharing contains only safe fields', async () => {
    const f = {
      date,
      last: date,
      people: 4,
      children: 0,
      budget: 4500,
      from: '17:00',
      until: '21:00',
      venue: '',
      movie: '',
    }
    const plan = await send<Plan>('groups', a, { ...f, email: 'private' })
    assert.deepEqual(plan.filters, f)
    assert.deepEqual((await request('groups/' + plan.id, '', {}, 'GET')).result, plan)
    await send('groups/revoke', b, { id: plan.id })
    assert.equal((await getState(a)).plans.length, 1)
    await send('groups/revoke', a, { id: plan.id })
    await assert.rejects(request('groups/' + plan.id, '', {}, 'GET'), /expired or was revoked/)
  })
  await t.test(
    'Poll choices remain private, replaceable and revocable without holding inventory',
    async () => {
      const filters = { ...plan, movie: '', venues: ['v0', 'v1'] }
      const state = await getState()
      const options = groupResults(state, filters).results.map((r) => r.s.id)
      assert.ok(options.length >= 2)
      await assert.rejects(send('groups', a, { ...filters, options: [options[0], 'fake'] }))
      const poll = await send<Plan>('groups', a, { ...filters, options })
      const id = poll.id
      const vote = (session: string, show: string) => send<Plan>('groups/vote', session, { id, show })
      await assert.rejects(vote('', options[0]), /Sign in/)
      await assert.rejects(vote(b, 'fake'))
      await vote(a, options[0])
      await vote(a, options[0])
      await vote(b, options[0])
      const moved = await vote(b, options[1])
      assert.equal(moved.poll?.choice, options[1])
      const publicView = (await request('groups/' + id, '', {}, 'GET')).result as Plan
      assert.equal(publicView.poll?.choice, undefined)
      assert.deepEqual(publicView.poll?.counts.slice(0, 2), [1, 1])
      assert.equal('ballot' in publicView, false)
      assert.equal('ballot' in (await getState(a)).plans[0], false)
      assert.equal((await getState(a)).hold, null)
      assert.equal((await vote(a, '')).poll?.counts[0], 0)
      await send('groups/revoke', a, { id })
      await assert.rejects(vote(b, options[0]), /expired or was revoked/)
    },
  )
  await t.test('Invalid pricing and missing groups do not claim seats', async () => {
    await assert.rejects(send('holds', a, { ...input, total: 1 }), /Prices changed/)
    await assert.rejects(send('holds', a, { ...input, seats: ['I1'] }), /complete pairs/)
    assert.equal((await getState(a)).hold, null)
  })
  await t.test('Two sessions race and only the full winning group is held', async () => {
    const both = await Promise.allSettled([
      send<Hold>('holds', a, input),
      send<Hold>('holds', b, { ...input, seats: ['F9', 'F10', 'F11', 'F12'] }),
    ])
    assert.equal(both.filter((x) => x.status === 'fulfilled').length, 1)
    const state = await getState(a)
    assert.deepEqual(state.hold?.seats, block)
    assert.deepEqual(
      (await getState(b)).shows.find((t) => t.id === s.id)?.held.sort(),
      [...block].sort(),
    )
    assert.equal((await getState(b)).hold, null)
    assert.ok(state.hold!.expires - state.now <= 300000)
    assert.equal((await send<Hold>('holds', a, input)).id, state.hold?.id)
    await send('holds/release', b, { id: state.hold?.id })
    assert.ok((await getState(a)).hold)
  })
  const id = (await getState(a)).hold!.id
  await t.test('Decline, retry, duplicate submission and cross-account payment', async () => {
    await assert.rejects(send('payments', b, { id, outcome: 'Success' }), /expired/)
    await send('payments', a, { id, outcome: 'Decline' })
    assert.equal((await getState(a)).hold!.id, id)
    const pay = () => send<Booking>('payments', a, { id, outcome: 'Success' })
    const [one, two] = await Promise.all([pay(), pay()])
    assert.equal(one.id, two.id)
    assert.equal(one.total, 4000)
    assert.equal((await getState(a)).orders.length, 1)
    assert.equal((await getState(b)).orders.length, 0)
    assert.deepEqual(
      (await getState(b)).shows
        .find((t) => t.id === s.id)
        ?.sold.filter((id) => block.includes(id))
        .sort(),
      [...block].sort(),
    )
    await assert.rejects(send('holds', b, input), /No seats were held/)
    await assert.rejects(send('bookings/cancel', b, { id: one.id }), /not found/)
  })
  await t.test('Check-in once, deny duplicates, forbid cancellation and allow rating', async () => {
    const ref = (await getState(a)).orders[0].id
    const verify = (admit: boolean) =>
      send<{ state: string }>('admin/verify', admin, { id: ref, admit })
    assert.equal((await verify(false)).state, 'Active')
    assert.deepEqual((await Promise.all([verify(true), verify(true)])).map((r) => r.state).sort(), [
      'Accepted',
      'Already used',
    ])
    await assert.rejects(send('bookings/cancel', a, { id: ref }), /checked in/)
    await send('bookings/rate', a, { id: ref, rating: 4 })
    assert.equal((await getState(a)).orders[0].rating, 4)
    assert.equal(
      (await send<{ state: string }>('admin/verify', admin, { id: 'VL-NONE' })).state,
      'Invalid',
    )
  })
  const other = { ...input, show: 'lk-' + date + '-v0h1-3' }
  await t.test(
    'Inventory independence, expiry, payment cancellation and ticket invalidation',
    async () => {
      const hold = await send<Hold>('holds', b, other)
      await transaction(async (db, now) => {
        const read = async (when: number) => {
          const snapshot = await guestSnapshot(db, when, false)
          assert.ok(snapshot)
          assert.equal(snapshot.hold, null)
          assert.ok(!JSON.stringify(snapshot).includes(hold.id))
          return snapshot.shows.find((s) => s.id === hold.show)!.held
        }
        assert.ok((await read(now)).includes(hold.seats[0]))
        await db('UPDATE holds SET expires=? WHERE id=?', now, hold.id)
        assert.ok(!(await read(now)).includes(hold.seats[0]))
      })
      await assert.rejects(send('payments', b, { id: hold.id, outcome: 'Success' }), /expired/)
      assert.equal((await getState(b)).hold, null)
      const next = await send<Hold>('holds', a, other)
      await send('payments', a, { id: next.id, outcome: 'Cancel' })
      assert.equal((await getState(a)).hold, null)
      const last = await send<Hold>('holds', a, other)
      const order = await send<Booking>('payments', a, { id: last.id, outcome: 'Success' })
      await send('bookings/cancel', a, { id: order.id })
      assert.equal((await getState(b)).shows.find((t) => t.id === other.show)?.sold.length, 0)
      assert.equal(
        (await send<{ state: string }>('admin/verify', admin, { id: order.id, admit: true })).state,
        'Cancelled',
      )
    },
  )
  await t.test('Movie publication, overlap detection, pricing and screening cancellation', async () => {
    const movie = await send<string>('admin/movies', admin, {
      ...films[0],
      title: 'Test movie',
      id: '',
    })
    const body = { ...s, start: localDate(dateKey(Date.now() + 10 * day), '18:30'), movie }
    const show = await send<string>('admin/showtimes', admin, body)
    assert.ok((await getState()).shows.some((s) => s.id === show))
    await assert.rejects(send('admin/showtimes', admin, body), /Conflicts/)
    await assert.rejects(send('admin/showtimes', admin, { ...body, start: 1 }))
    await assert.rejects(
      send('admin/prices', admin, { id: show, prices: { ...basePrices, Child: -1 } }),
    )
    await send('admin/prices', admin, { id: show, prices: basePrices })
    const hold = await send<Hold>('holds', b, { ...input, show })
    await assert.rejects(send('admin/prices', admin, { id: show, prices: basePrices }), /locked/)
    const order = await send<Booking>('payments', b, { id: hold.id, outcome: 'Success' })
    await assert.rejects(send('admin/showtimes/cancel', admin, { id: show, count: 0 }), /changed/)
    await send('admin/showtimes/cancel', admin, { id: show, count: 1 })
    assert.ok((await getState(b)).orders.find((o) => o.id === order.id)?.cancelled)
    assert.ok((await getState(b)).user?.notes.length)
    await send('admin/movies', admin, {
      ...films[0],
      title: 'Test movie',
      id: movie,
      status: 'archived',
    })
    assert.ok(!(await getState()).movies.some((m) => m.id === movie))
  })
  await t.test('Suspend, session expiry, logout and attempt limiting', async () => {
    const uid = (await getState(b)).user!.id
    await send('admin/users', admin, { id: uid, version: 1, reason: 'Test suspension' })
    assert.equal((await getState(b)).user, null)
    assert.ok(!(await login('two@velora.test', 'Example27!')))
    await send('auth/logout', a)
    assert.equal((await getState(a)).user, null)
    await transaction(async (db) => {
      await db('UPDATE sessions SET expires=0 WHERE id=?', admin)
    })
    assert.equal((await getState(admin)).user, null)
    for (let i = 0; i < 10; i++) await login('missing@velora.test', 'wrong')
    await assert.rejects(login('missing@velora.test', 'wrong'), /Too many/)
  })
})
