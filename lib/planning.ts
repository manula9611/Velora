import {
  Data,
  Hall,
  Screening,
  Filters,
  clock,
  context,
  dateKey,
  day,
  fits,
  localDate,
  minute,
  smartSeat,
} from './model'

export function nextScreenings(d: Data) {
  const next = new Map<string, Screening>()
  const open = new Set(d.venues.filter((v) => v.open).map((v) => v.id))
  const capacity = new Map<string, number>()
  for (const hall of d.halls) {
    if (open.has(hall.venue)) capacity.set(hall.id, hall.rows * hall.cols)
  }
  for (const s of d.shows) {
    if (
      s.cancelled ||
      s.withdrawn ||
      s.start <= d.now ||
      (next.get(s.movie)?.start ?? Infinity) <= s.start
    )
      continue
    if ((capacity.get(s.hall) ?? 0) > s.held.length + s.sold.length) next.set(s.movie, s)
  }
  return next
}

// Only reuse an empty room's recommendation within one search. Each occupied
// screening needs its own seat check even when its layout and prices match.
export function valueSeats(people: number, budget: number, children: number, accessible = false) {
  const empty = new Map<string, ReturnType<typeof smartSeat>>()
  return (hall: Hall, show: Screening) => {
    const quote = () => smartSeat(hall, show, people, budget, children, 'Value', accessible)
    if (show.sold.length || show.held.length) return quote()
    const key = hall.id + ':' + JSON.stringify(show.prices)
    if (!empty.has(key)) empty.set(key, quote())
    return empty.get(key) ?? null
  }
}

// Availability changes throughout the evening. Pick a date only when the
// planner opens for the first time, so a refresh never changes a visitor's filters.
export function initialGroupPlan(d: Data): Filters {
  const defaults = {
    from: '17:00',
    until: '21:00',
    venue: '',
    people: 4,
    children: 0,
    budget: 4500,
    movie: '',
  }
  const find = valueSeats(defaults.people, defaults.budget, defaults.children)
  // Both catalogue reads return sessions in start-time order.
  const first = d.shows.find((s) => {
    if (s.cancelled || s.withdrawn || s.start <= d.now || !fits(s, defaults.from, defaults.until))
      return false
    const { hall, venue } = context(d, s)
    return venue.open && !!find(hall, s)
  })
  const date = dateKey(first?.start ?? d.now)
  return { ...defaults, date, last: date }
}

export function groupResults(d: Data, f: Filters) {
  const findSeats = valueSeats(f.people, Infinity, f.children)
  const venues = f.venues?.length ? f.venues : f.venue ? [f.venue] : []
  const firstDay = localDate(f.date),
    afterLast = localDate(f.last) + day
  const matches = d.shows.flatMap((s) => {
    if (
      s.cancelled ||
      s.withdrawn ||
      s.start <= d.now ||
      s.end === s.start ||
      s.start < firstDay ||
      s.start >= afterLast ||
      (f.movie && s.movie !== f.movie)
    )
      return []
    const { hall, venue, movie } = context(d, s)
    if (!venue.open || (venues.length && !venues.includes(venue.id))) return []
    const q = findSeats(hall, s)
    if (!q) return []
    const date = dateKey(s.start)
    const start = f.from ? localDate(date, f.from) : 0
    const end = f.until ? localDate(date, f.until) + (f.until < f.from ? day : 0) : Infinity
    const changes = [
      { key: 'from', value: clock(s.start), delta: (start - s.start) / minute },
      { key: 'until', value: clock(s.end), delta: (s.end - end) / minute },
      { key: 'budget', value: q.total, delta: q.total - f.budget },
    ] as const
    const needed = changes.filter((c) => c.delta > 0)
    if (needed.length > 1) return []
    const change = needed.at(0)
    const updated = change ? { ...f, [change.key]: change.value } : f
    if (!fits(s, updated.from, updated.until)) return []
    return [{ s, hall, venue, movie, q, change }]
  })
  const exact = matches
    .filter((r) => !r.change)
    .sort(
      (a, b) =>
        a.q.total - b.q.total ||
        b.q.score - a.q.score ||
        (f.until ? b.s.start - a.s.start : a.s.start - b.s.start) ||
        b.movie.score - a.movie.score ||
        a.s.id.localeCompare(b.s.id),
    )
  const alternatives = ['from', 'until', 'budget'].flatMap((key) =>
    matches
      .filter((r) => r.change?.key === key)
      .sort((a, b) => a.change!.delta - b.change!.delta || a.s.start - b.s.start)
      .slice(0, 1),
  )
  return { results: exact.slice(0, 3), alternatives }
}

// Cleaning can push the next available slot into the following day.
export function hallSlot(shows: Screening[], hall: string, start: number, duration: number) {
  let free = start
  const conflicts: Screening[] = []
  for (const s of shows
    .filter((s) => !s.cancelled && s.hall === hall)
    .sort((a, b) => a.start - b.start)) {
    const ready = s.end + s.turnaround * minute
    if (free < ready && free + duration * minute > s.start) {
      conflicts.push(s)
      free = ready
    }
  }
  return { free, conflicts }
}
