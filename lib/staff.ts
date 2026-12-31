import {
  Booking,
  clock,
  dateLabel,
  Hall,
  minute,
  Movie,
  overlap,
  Prices,
  Screening,
  status,
  User,
  validLayout,
  Venue,
  basePrices,
} from './model'
import { DB, get, list, save, update } from './db'
import { token } from './seed'
import { cancel, check, integer, oneOf, Payload, release, str } from './service'

function rates(p: unknown) {
  check(p && typeof p === 'object', 'Missing prices.')
  const prices = { ...basePrices }
  for (const key of Object.keys(prices) as (keyof Prices)[])
    prices[key] = integer((p as Prices)[key], 1, 100000)
  return prices
}
export async function admin(db: DB, action: string, actor: User, p: Payload, now: number) {
  async function log(detail: string) {
    await db('INSERT INTO activity VALUES (?,?,?,?)', actor.email, action, detail, now)
    return true
  }
  const id = p.id ? str(p.id) : token()
  const shows = await list<Screening>(db, 'shows')
  const upcoming = shows.filter((s) => !s.cancelled && !s.withdrawn && s.end > now)
  if (['prices', 'showtimes/cancel'].includes(action))
    check(
      !shows.find((s) => s.id === id)?.seller,
      'Cinema listings are managed by the ticket provider.',
    )
  if (['halls', 'showtimes'].includes(action))
    check(
      ![id, p.hall].some((v) => typeof v === 'string' && v.startsWith('map-')),
      'Cinema listings are managed by the ticket provider.',
    )
  if (['venues', 'cinemas'].includes(action))
    check(
      !(await get<Venue>(db, 'venues', id))?.source,
      'Cinema listings are managed by the ticket provider.',
    )
  const halls = await list<Hall>(db, 'halls')
  const films = await list<Movie>(db, 'movies')
  const genres = (await get<{ id: string; values: string[] }>(db, 'settings', 'genres'))!
  switch (action) {
    case 'overview': {
      const orders = (await db('SELECT body,owner FROM bookings')).map((r) => ({
        ...JSON.parse(r.body),
        owner: r.owner,
      }))
      const users = (await db('SELECT id,email,body,suspended,version FROM users')).map((r) => ({
        id: r.id,
        email: r.email,
        admin: JSON.parse(r.body).admin,
        name: JSON.parse(r.body).name,
        suspended: !!Number(r.suspended),
        version: Number(r.version),
      }))
      const logs = (await db('SELECT * FROM activity ORDER BY stamp DESC LIMIT 500')).map((r) => ({
        ...r,
        stamp: Number(r.stamp),
      }))
      const attempts = (await db('SELECT * FROM payments ORDER BY stamp DESC')).map((r) => ({
        hold: r.source,
        outcome: r.outcome,
        stamp: Number(r.stamp),
      }))
      return { orders, users, logs, attempts, held: (await db('SELECT id FROM holds')).length }
    }
    case 'genres': {
      const name = str(p.name, 40)
      if (p.remove) {
        check(!films.some((m) => m.genre === name), 'Reassign movies using this genre first.')
        genres.values = genres.values.filter((v) => v !== name)
      } else {
        check(
          !genres.values.some((v) => v.toLowerCase() === name.toLowerCase()),
          'This genre already exists.',
        )
        genres.values.push(name)
      }
      await save(db, 'settings', genres)
      return log((p.remove ? 'Removed ' : 'Added ') + name)
    }
    case 'artwork': {
      const mime = oneOf(p.mime, ['image/webp', 'image/jpeg', 'image/png'])
      const content = str(p.content, 2900000)
      const bytes = Buffer.from(content, 'base64')
      const valid =
        mime === 'image/png'
          ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
          : mime === 'image/jpeg'
            ? bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
            : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'
      check(valid && bytes.length <= 2097152, 'Choose a PNG, JPEG or WebP up to 2 MB.')
      const key = token()
      await db('INSERT INTO artwork VALUES (?,?,?)', key, mime, content)
      await log('Uploaded ' + key + ' · ' + mime)
      return key
    }
    case 'movies': {
      const previous = films.find((m) => m.id === id)
      const movie: Movie = {
        id,
        title: str(p.title, 80),
        genre: oneOf(p.genre, genres.values),
        runtime: integer(p.runtime, 1, 360),
        status: oneOf(p.status, ['showing', 'soon', 'archived', 'draft']),
        language: str(p.language, 40),
        rating: str(p.rating, 10),
        synopsis: str(p.synopsis, 1600),
        cast: str(p.cast, 240),
        director: str(p.director),
        subtitles: str(p.subtitles, 60),
        release: str(p.release, 10),
        art: integer(p.art, 0, 123),
        listing: previous && previous.title === p.title ? previous.listing : undefined,
        credits: str(p.credits, 200),
        score: previous?.score || 0,
      }
      check(
        /^\d{4}-\d{2}-\d{2}$/.test(movie.release) && Number.isFinite(Date.parse(movie.release)),
        'Choose a release date.',
      )
      check(movie.art < 24 || movie.art >= 100, 'Artwork unavailable.')
      for (const k of ['posterId', 'backdropId'] as const)
        if (p[k]) {
          const key = str(p[k], 36)
          check((await db('SELECT id FROM artwork WHERE id=?', key)).length, 'Artwork unavailable.')
          movie[k] = key
        }
      const scheduled = upcoming.filter((s) => s.movie === id)
      if (scheduled.length)
        check(
          movie.status === 'showing' &&
            previous?.runtime === movie.runtime &&
            previous.title === movie.title,
          'Resolve ' +
            scheduled.length +
            ' scheduled shows before changing the title, runtime or publication.',
        )
      if (previous && previous.title !== movie.title)
        check(
          !shows.some((s) => s.movie === id),
          'Keep the original title on past tickets. Add a new film instead.',
        )
      await save(db, 'movies', movie)
      if (previous?.status === 'soon' && movie.status === 'showing') {
        for (const u of await list<User>(db, 'users'))
          if (u.watchlist.includes(id)) {
            u.notes.unshift(movie.title + ' is now showing.')
            await update(db, 'users', u)
          }
      }
      await log(movie.title + ' · ' + (previous?.status || 'New') + ' → ' + movie.status)
      return id
    }
    case 'cinemas': {
      const v: Venue = {
        id,
        name: str(p.name, 70),
        address: str(p.address, 200),
        open: p.open === true,
        amenities: str(p.amenities, 300),
      }
      const impacted = upcoming.filter((s) => halls.some((h) => h.id === s.hall && h.venue === id))
      check(
        v.open || !impacted.length,
        'Resolve ' + impacted.length + ' active screenings before closing.',
      )
      const old = await get<Venue>(db, 'venues', id)
      check(
        !old ||
          old.name === v.name ||
          !halls.some((h) => h.venue === id && shows.some((s) => s.hall === h.id)),
        'Branch names on existing screenings are locked.',
      )
      await save(db, 'venues', v)
      return log(v.name + ' · ' + (v.open ? 'Open' : 'Closed'))
    }
    case 'halls': {
      const venue = str(p.venue)
      check(
        !(await get<Venue>(db, 'venues', venue))?.source,
        'Cinema listings are managed by the ticket provider.',
      )
      check(await get(db, 'venues', venue), 'Select an existing cinema.')
      const h: Hall = {
        id,
        name: str(p.name, 64),
        venue,
        rows: integer(p.rows, 6, 16),
        cols: integer(p.cols, 6, 20),
        aisles: p.aisles as number[],
        custom: p.custom as Hall['custom'],
      }
      check(
        Array.isArray(h.aisles) && h.custom && typeof h.custom === 'object' && validLayout(h),
        'Check seat labels, aisles and adjacent pairs. Couple pairs start at odd numbers. Wheelchair spaces need a companion on the right.',
      )
      check(
        !halls.some(
          (o) => o.id !== id && o.venue === venue && o.name.toLowerCase() === h.name.toLowerCase(),
        ),
        'Use a unique hall name.',
      )
      check(
        !shows.some((s) => s.hall === id),
        'This layout is locked to existing shows. Save as a new hall version.',
      )
      await save(db, 'halls', h)
      return log(h.name + ' · ' + h.rows + ' × ' + h.cols)
    }
    case 'showtimes': {
      const m = films.find((f) => f.id === str(p.movie) && f.status === 'showing' && f.runtime > 0)
      const h = halls.find((v) => v.id === str(p.hall))
      check(
        m && h && (await get<Venue>(db, 'venues', h.venue))?.open,
        'Choose a published film and an open cinema.',
      )
      const start = integer(p.start, now + 1, now + 365 * 86400000)
      const trailers = integer(p.trailers, 0, 60),
        turnaround = integer(p.turnaround, 0, 90)
      const show: Screening = {
        id: token(),
        movie: m.id,
        hall: h.id,
        start,
        end: start + (trailers + m.runtime) * minute,
        trailers,
        turnaround,
        format: str(p.format, 40),
        language: str(p.language, 40),
        prices: rates(p.prices),
        sold: [],
        held: [],
      }
      const conflict = shows.find((s) => overlap(show, s))
      if (conflict) {
        const next = conflict.end + conflict.turnaround * minute
        check(
          false,
          'Conflicts with ' +
            films.find((f) => f.id === conflict.movie)?.title +
            '. Hall clears ' +
            dateLabel(next) +
            ' at ' +
            clock(next) +
            '.',
          409,
        )
      }
      await save(db, 'shows', show)
      await log(m.title + ' · ' + h.name + ' · ' + dateLabel(start) + ' ' + clock(start))
      return show.id
    }
    case 'prices': {
      const s = upcoming.find((s) => s.id === id && s.start > now)
      check(s, 'Select a future screening.')
      check(
        !(await db('SELECT seat FROM inventory WHERE screening=?', id)).length,
        'This show has sales or holds. Its prices are locked.',
      )
      const old = s.prices
      s.prices = rates(p.prices)
      await save(db, 'shows', s)
      return log(id + ' · ' + JSON.stringify(old) + ' → ' + JSON.stringify(s.prices))
    }
    case 'showtimes/cancel': {
      const s = upcoming.find((s) => s.id === id && s.start > now)
      check(s, 'Only future shows can be cancelled.')
      const bookings = await db('SELECT body,owner FROM bookings WHERE screening=?', id)
      const active = bookings.filter((b) => !JSON.parse(b.body).cancelled)
      check(active.length === p.count, 'Affected bookings changed. Review again.', 409)
      for (const row of active) {
        const b: Booking = JSON.parse(row.body)
        await cancel(db, b, now)
        const u = (await get<User>(db, 'users', row.owner))!
        u.notes.unshift(
          'Screening cancelled · ' + films.find((m) => m.id === s.movie)?.title + ' · ' + b.id,
        )
        await update(db, 'users', u)
      }
      for (const r of await db('SELECT id FROM holds WHERE screening=?', id)) await release(db, r.id)
      s.cancelled = true
      await save(db, 'shows', s)
      return log(id + ' cancelled · ' + active.length + ' orders')
    }
    case 'users': {
      const [r] = await db('SELECT * FROM users WHERE id=?', id)
      check(r && id !== actor.id, 'You cannot change your own access here.')
      check(Number(r.version) === p.version, 'This user changed. Refresh and review.', 409)
      const reason = str(p.reason, 200)
      if (!p.sessionsOnly)
        await db(
          'UPDATE users SET suspended=?,version=version+1 WHERE id=?',
          Number(!Number(r.suspended)),
          id,
        )
      await db('DELETE FROM sessions WHERE owner=?', id)
      return log(
        id +
          ' · ' +
          (p.sessionsOnly ? 'Ended sessions' : Number(r.suspended) ? 'Restored' : 'Suspended') +
          ' · ' +
          reason,
      )
    }
    case 'verify': {
      check(p.id, 'Enter a ticket reference.')
      const b = await get<Booking>(db, 'bookings', id.toUpperCase())
      if (!b) return { state: 'Invalid' }
      const s = shows.find((s) => s.id === b.show)!
      const state = status(b, s, now)
      if (state !== 'Active' || !p.admit)
        return { state: state === 'Checked in' ? 'Already used' : state, b }
      b.used = now
      await update(db, 'bookings', b)
      await log(b.id + ' · Accepted')
      return { state: 'Accepted', b }
    }
    default:
      check(false, 'Unknown staff operation.', 404)
  }
}
