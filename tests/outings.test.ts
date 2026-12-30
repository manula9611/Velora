import test from 'node:test'
import assert from 'node:assert/strict'
import { type Data, dateKey, day, minute, localDate, seatOptions, smartSeat, clock } from '../lib/model'
import { catalogue, programme, halls, venues } from '../lib/seed'
import { doubleFeatures, splitCost } from '../lib/outings'
import { groupResults, valueSeats } from '../lib/planning'

const date = dateKey(Date.now() + day)
const movies = catalogue(Date.now())
const shows = programme(date, movies, halls, [])
const data: Data = {
  movies,
  shows,
  halls,
  venues,
  genres: [],
  plans: [],
  orders: [],
  now: localDate(date),
  user: null,
  hold: null,
  sessions: 0,
  demo: true,
}
const initial = { people: 2, budget: 5000, date, venue: '', movie: '', breakMinutes: 20, access: false }
test('Double features respect hall availability, distinct movies, venue, interval and total', () => {
  const matches = doubleFeatures(data, initial)
  assert.ok(matches.length > 1)
  for (const { a, b, cost, gap } of matches) {
    assert.equal(a.venue.id, b.venue.id)
    assert.notEqual(a.movie.id, b.movie.id)
    assert.equal(b.s.start - a.s.end, gap * minute)
    assert.ok(gap >= 20 && gap <= 120)
    assert.equal(cost, a.q.total + b.q.total)
    assert.ok(cost <= initial.budget)
  }
  assert.equal(doubleFeatures(data, { ...initial, budget: matches[0].cost - 1 }).length, 0)
  assert.equal(doubleFeatures(data, { ...initial, people: 0 }).length, 0)
})
test('Accessible mode requires a wheelchair and companion on both screenings', () => {
  const matches = doubleFeatures(data, { ...initial, access: true })
  assert.ok(matches.length)
  for (const { a, b } of matches) {
    assert.deepEqual(a.q.seats, ['A1', 'A2'])
    assert.deepEqual(b.q.seats, ['A1', 'A2'])
  }
  const pair = matches[0]
  const unavailable = { ...data, shows: [pair.a.s, { ...pair.b.s, held: ['A1'] }] }
  assert.equal(doubleFeatures(unavailable, { ...initial, access: true }).length, 0)
})
test('A cancelled show or a closed venue cannot be part of an itinerary', () => {
  const { a, b } = doubleFeatures(data, initial)[0]
  assert.equal(
    doubleFeatures({ ...data, shows: [{ ...a.s, cancelled: true }, b.s] }, initial).length,
    0,
  )
  assert.equal(
    doubleFeatures({ ...data, venues: venues.map((v) => ({ ...v, open: false })) }, initial).length,
    0,
  )
})
test('Equal shares account for every rupee and never differ by more than one', () => {
  for (let n = 1; n <= 12; n++) {
    const shares = splitCost(4001, n)
    assert.equal(
      shares.reduce((x, y) => x + y, 0),
      4001,
    )
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 1)
  }
  assert.deepEqual(splitCost(4000, 0), [])
})
test('A single recommendation matches the first ranked alternative', () => {
  for (const mode of ['Aisle', 'Best overall', 'Best view', 'Value', 'Group'] as const)
    for (const n of [1, 2, 4, 7]) {
      const s = { ...shows[0], held: ['D1', 'E5'], sold: ['C2'] }
      const args = [halls[0], s, n, 5800, 0, mode] as const
      assert.deepEqual(smartSeat(...args), seatOptions(...args)[0] ?? null)
    }
})
test('Group ranking follows seat quality and deadlines even if movie IDs change', () => {
  const renamed = {
    ...data,
    movies: movies.map((m) => ({ ...m, id: 'film' + m.id })),
    shows: shows.map((s) => ({ ...s, movie: 'film' + s.movie })),
  }
  const filters = {
    ...initial,
    children: 0,
    last: date,
    people: 4,
    budget: 4500,
    from: '17:00',
    until: '21:00',
  }
  const { results } = groupResults(renamed, filters)
  assert.equal(clock(results[0].s.start), '18:30')
  assert.deepEqual(results[0].q.seats, ['F7', 'F8', 'F9', 'F10'])
})

test('A sold-out first film keeps the paid seats and price in the returning group’s itinerary', () => {
  const { a, b } = doubleFeatures(data, initial)[0]
  const booked = {
    ...a.q,
    id: 'paid',
    show: a.s.id,
    created: data.now,
    used: 0,
    cancelled: 0,
    rating: 0,
    hold: 'prior',
  }
  const full = {
    ...a.s,
    sold: Array.from(
      { length: a.hall.rows * a.hall.cols },
      (_, n) => String.fromCharCode(65 + Math.floor(n / a.hall.cols)) + ((n % a.hall.cols) + 1),
    ),
  }
  const pair = { ...data, shows: [full, b.s] }
  assert.equal(doubleFeatures(pair, initial).length, 0)
  const [returning] = doubleFeatures({ ...pair, orders: [booked] }, initial)
  assert.equal(returning.a.booked?.id, 'paid')
  assert.deepEqual(returning.a.q.seats, booked.seats)
  assert.equal(returning.cost, booked.total + b.q.total)
})

test('Planner quotes track occupied seats and screening-specific pricing', () => {
  const hall = halls[1]
  const show = { ...shows.find((s) => s.hall === hall.id)!, held: [], sold: [] }
  const find = valueSeats(2, 10000, 0)
  const initial = find(hall, show)!
  assert.ok(initial)
  for (const variant of [
    { ...show, held: initial.seats },
    { ...show, sold: initial.seats },
    { ...show, prices: { ...show.prices, Standard: 100 } },
    { ...show, id: 'second' },
  ])
    assert.deepEqual(find(hall, variant), smartSeat(hall, variant, 2, 10000, 0, 'Value'))
})
