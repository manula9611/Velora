import { createHash } from 'node:crypto'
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
    const scheduled = new Set(d.shows.map((s) => s.movie))
    d.movies = d.movies.filter((m) => m.art !== -1 || scheduled.has(m.id))
    const used = new Set(d.shows.map((s) => s.hall))
    d.halls = d.halls.filter((h) => !/^v\dh\d$/.test(h.id) || used.has(h.id))
    const branches = new Set(d.halls.map((h) => h.venue))
    d.venues = d.venues.filter((v) => !/^v\d$/.test(v.id) || branches.has(v.id))
    for (const movie of d.movies)
      if (movie.status === 'soon' && active.has(movie.id)) movie.status = 'showing'
  }
  return d
}

// Timetables sometimes list a film before its editorial details and artwork arrive.
// A legacy listing has no slug. The title and seller path identify it across dates.
const filmPath = (url: string) => url.slice(0, url.lastIndexOf('/'))
function timetableMovie(title: string, seller: string, slug?: string): Movie {
  const film = filmPath(seller) + ':' + title
  const id = 'title-' + createHash('sha256').update(film).digest('hex').slice(0, 16)
  const language = slug?.match(/-(sinhala|tamil|arabic|english|hindi)(?:-eap)?$/)?.[1]
  return {
    id,
    listing: slug,
    title,
    language: language ? language[0].toUpperCase() + language.slice(1) : 'TBC',
    status: 'showing',
    art: -1,
    runtime: 0,
    release: '',
    rating: 'TBC',
    score: 0,
    genre: 'Not listed',
    synopsis: 'Not listed',
    cast: 'Not listed',
    director: 'Not listed',
    subtitles: 'Not listed',
    credits: 'fdfs.lk',
  }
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
    // A deployed database can have a newer timetable than the bundled snapshot.
    // Convert just its unbookable rows without withdrawing or repricing existing shows.
    const backfill = previous?.checked && previous.checked >= page.checked ? previous : null
    const legacy = backfill?.others
    if (backfill && !legacy?.length) continue
    const offers = legacy
      ? legacy
          .filter((o) => o.start > now)
          .map((o) => ({
            ...o,
            slug: page.sessions.find(
              ([slug, , , , seller]) =>
                page.titles[slug] === o.title && filmPath(seller) === filmPath(o.seller),
            )?.[0],
          }))
      : page.sessions
          .filter(([, start]) => start > now)
          .map(([slug, start, format, fare, seller]) => ({
            slug,
            title: page.titles[slug],
            start,
            format,
            fare,
            seller,
          }))
    const venue: Venue = backfill
      ? { ...backfill, others: undefined }
      : {
          id,
          name,
          address,
          open: true,
          source: sourcePage(page.slug),
          checked: page.checked,
          amenities: [...new Set(offers.map((row) => row.format))].sort().join(' · '),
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
    for (const { slug, title, start, format, fare, seller } of offers) {
      let movie = slug ? films.find((m) => m.listing === slug) : undefined
      if (!movie) {
        if (!title?.trim()) continue
        const entry = timetableMovie(title, seller, slug)
        movie = films.find((m) => m.id === entry.id)
        if (!movie) {
          movie = entry
          await save(db, 'movies', movie)
          films.push(movie)
        } else if (!movie.listing && slug && movie.art === -1) {
          movie.listing = slug
          movie.language = entry.language
          await save(db, 'movies', movie)
        }
      }
      if (!['showing', 'soon'].includes(movie.status)) continue
      // Include the fare in the identity. A price revision must never reprice an active hold.
      const key = ['offer', id, movie.id, start.toString(36), format.replaceAll(' ', ''), fare].join(
        '-',
      )
      if (ids.has(key)) continue
      ids.add(key)
      const prior = old.find((s) => s.id === key)
      if (prior && !prior.withdrawn && prior.seller === seller && prior.language === movie.language)
        continue
      const show: Screening = {
        id: key,
        movie: movie.id,
        hall: hall.id,
        start,
        format,
        language: movie.language,
        seller,
        // Without a published runtime, expire admission at the start and show the finish as TBC.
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
    if (!backfill)
      for (const s of old)
        if (s.hall === hall.id && !s.withdrawn && !ids.has(s.id))
          changes.push({ ...s, withdrawn: true })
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
