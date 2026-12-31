import { context, Data, dateKey, minute, tier } from './model'

import { valueSeats } from './planning'

export type Outing = {
  date: string
  venue: string
  movie: string
  people: number
  budget: number
  breakMinutes: number
  access: boolean
}

export function splitCost(amount: number, people: number) {
  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    !Number.isInteger(people) ||
    people < 1 ||
    people > 12
  )
    return []
  const share = Math.floor(amount / people)
  return Array.from({ length: people }, (_, i) => share + Number(i < amount % people))
}

export function doubleFeatures(d: Data, plan: Outing) {
  const { date, people, venue, movie, breakMinutes, budget, access } = plan
  if (
    !Number.isInteger(people) ||
    people < 1 ||
    people > 12 ||
    !Number.isFinite(budget) ||
    budget < 0 ||
    !Number.isInteger(breakMinutes) ||
    breakMinutes < 0 ||
    breakMinutes > 120
  )
    return []
  // Quote each screening once, even when it could open several different pairs.
  const findSeats = valueSeats(people, budget, 0, access)
  const shows = d.shows
    .flatMap((s) => {
      if (
        s.cancelled ||
        s.withdrawn ||
        s.start <= d.now ||
        s.end === s.start ||
        dateKey(s.start) !== date
      )
        return []
      const ctx = context(d, s)
      if (!ctx.venue.open || ctx.movie.status !== 'showing' || (venue && ctx.venue.id !== venue))
        return []
      // A returning group keeps the amount it paid, even when its first show has sold out.
      const booked = d.orders.find(
        (b) =>
          !b.cancelled &&
          b.show === s.id &&
          b.seats.length === people &&
          (!access || b.seats.some((id) => tier(ctx.hall, id) === 'Wheelchair')),
      )
      const q = booked ? { ...booked, score: 100 } : findSeats(ctx.hall, s)
      return q ? [{ ...ctx, s, q, booked }] : []
    })
    .sort((a, b) => a.s.start - b.s.start)
  const pairs = []
  for (let i = 0; i < shows.length; i++) {
    const a = shows[i]
    for (let j = i + 1; j < shows.length; j++) {
      const b = shows[j]
      const gap = (b.s.start - a.s.end) / minute
      if (gap > 120) break
      if (gap < breakMinutes || a.venue.id !== b.venue.id || a.s.movie === b.s.movie) continue
      if (movie && a.s.movie !== movie && b.s.movie !== movie) continue
      const cost = a.q.total + b.q.total
      if (cost <= budget) pairs.push({ a, b, gap, cost, key: a.s.id + '~' + b.s.id })
    }
  }
  return pairs.sort(
    (x, y) =>
      x.cost - y.cost ||
      x.gap - y.gap ||
      y.a.q.score + y.b.q.score - x.a.q.score - x.b.q.score ||
      x.a.s.start - y.a.s.start ||
      x.key.localeCompare(y.key),
  )
}
