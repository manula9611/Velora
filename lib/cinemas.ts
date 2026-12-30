import { type DB, get, list, save, transaction } from './db'
import { type Data, type Hall, type Movie, type Screening, type Venue, minute } from './model'
import { datedProgramme } from './seed'
import { fetchPage, locations, type ProgrammePage, sourcePage } from './cinema-source'
import snapshot from './cinema-listings.json'

const interval = 4 * 60 * minute
export const initialPages = snapshot as unknown as ProgrammePage[]
const generated = (id: string) => /^(lk-)?\d{4}-\d\d-\d\d-v\dh\d-\d$/.test(id)
export function publicShow(s: Screening) {
  return !s.withdrawn && (!datedProgramme || !generated(s.id))
}

// Historical tickets keep their original screening and venue even when an offer changes.
export function publicData(d: Data): Data {
  if (!datedProgramme) return d
  const booked = new Set(d.orders.map((b) => b.show))
  if (d.hold) booked.add(d.hold.show)
  const admin = d.user?.admin
  const active = new Set<string>()
  d.shows = d.shows.filter((s) => {
    const visible = publicShow(s)
    if (visible && !s.cancelled && s.start > d.now && s.seller) active.add(s.movie)
    if (!visible) s.withdrawn = true
    return visible || admin || booked.has(s.id)
  })
  if (!admin) {
    const used = new Set(d.shows.map((s) => s.hall))
    d.halls = d.halls.filter((h) => !/^v\dh\d$/.test(h.id) || used.has(h.id))
    const branches = new Set(d.halls.map((h) => h.venue))
    d.venues = d.venues.filter((v) => !/^v\d$/.test(v.id) || branches.has(v.id))
    for (const movie of d.movies)
      if (movie.status === 'soon' && active.has(movie.id)) movie.status = 'showing'
  }
  for (const venue of d.venues)
    if (venue.others) venue.others = venue.others.filter((s) => s.start > d.now)
  return d
}

export async function publishPages(db: DB, pages: ProgrammePage[], now: number) {
  if (!pages.length) return
  const films = await list<Movie>(db, 'movies')
  const oldVenues = await list<Venue>(db, 'venues')
  const old = (await list<Screening>(db, 'shows')).filter((s) => s.seller && s.start > now)
  const changes: Screening[] = []
  for (const page of pages) {
    const location = locations.find((l) => l[0] === page.slug)
    if (!location) continue
    const [, id, name, address] = location
    const previous = oldVenues.find((v) => v.id === id)
    if (previous?.checked && previous.checked >= page.checked) continue
    const offers = page.sessions.filter(([, start]) => start > now)
    const venue: Venue = {
      id,
      name,
      address,
      open: true,
      source: sourcePage(page.slug),
      checked: page.checked,
      amenities: [...new Set(offers.map((row) => row[2]))].sort().join(' · '),
      others: [],
    }
    // A reusable demo seating template, independent inventory per show. The seller owns the actual map.
    const hall: Hall = {
      id: 'map-' + id,
      venue: id,
      name: 'Demo seating',
      rows: 9,
      cols: 16,
      aisles: [4, 12],
      custom: {},
    }
    const ids = new Set<string>()
    for (const [slug, start, format, fare, seller] of offers) {
      const movie = films.find((m) => m.listing === slug)
      if (!movie?.runtime || !['showing', 'soon'].includes(movie.status)) {
        venue.others!.push({ title: page.titles[slug], start, format, fare, seller })
        continue
      }
      // Include the fare in the identity. A price revision must never reprice an active hold.
      const key = ['offer', id, movie.id, start.toString(36), format.replaceAll(' ', ''), fare].join(
        '-',
      )
      ids.add(key)
      const prior = old.find((s) => s.id === key)
      if (prior && !prior.withdrawn && prior.seller === seller) continue
      const show: Screening = {
        id: key,
        movie: movie.id,
        hall: hall.id,
        start,
        format,
        language: movie.language,
        seller,
        end: start + movie.runtime * minute,
        trailers: 0,
        turnaround: 0,
        sold: [],
        held: [],
        prices: {
          Standard: fare,
          Child: fare,
          Premium: fare,
          VIP: fare,
          Recliner: fare,
          Couple: fare * 2,
        },
      }
      changes.push(show)
    }
    for (const s of old)
      if (s.hall === hall.id && !s.withdrawn && !ids.has(s.id)) changes.push({ ...s, withdrawn: true })
    await save(db, 'venues', venue)
    if (!previous) await save(db, 'halls', hall)
  }
  for (let i = 0; i < changes.length; i += 150) {
    const rows = changes.slice(i, i + 150)
    await db(
      'INSERT INTO shows (id,body) VALUES ' +
        rows.map(() => '(?,?)').join(',') +
        ' ON CONFLICT(id) DO UPDATE SET body=excluded.body',
      ...rows.flatMap((s) => [s.id, JSON.stringify(s)]),
    )
  }
}

export function needsUpdate(data: Data) {
  return (
    datedProgramme &&
    data.venues.some((v) => v.source && (!v.checked || v.checked + interval < data.now))
  )
}

// Claim a short shared lease before fetching. Network calls stay outside the seat-sale transaction.
export async function refreshCinemas() {
  const ticket = await transaction(async (db, now) => {
    const previous = await get<{ next: number }>(db, 'settings', 'cinemaRefresh')
    if (previous && previous.next > now) return false
    const lease = { id: 'cinemaRefresh', next: now + 30 * minute }
    await save(db, 'settings', lease)
    return true
  })
  if (!ticket) return
  const pages: ProgrammePage[] = []
  for (let i = 0; i < locations.length; i += 3) {
    const batch = await Promise.allSettled(locations.slice(i, i + 3).map(fetchPage))
    for (const result of batch) if (result.status === 'fulfilled') pages.push(result.value)
  }
  if (pages.length < locations.length)
    console.warn('Cinema pages refreshed', pages.length, 'of', locations.length)
  await transaction((db, now) => publishPages(db, pages, now))
}
