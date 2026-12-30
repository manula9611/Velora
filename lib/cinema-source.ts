import { dateKey, day, localDate } from './model'

// Only these public cinema pages are fetched. The IDs belong to fdfs.lk.
export const locations = [
  ['regal-gampaha', 'nfc-regal-gampaha', 'Regal Gampaha', 'Gampaha'],
  ['majestic-city', 'nfc-majestic-city', 'Majestic City', 'Bambalapitiya, Colombo'],
  [
    'cinesha-cinema-misty-lite',
    'nfc-cinesha-cinema-misty-lite',
    'Misty Lite 3D Cinema',
    'Nawalapitiya, Kandy',
  ],
  ['aqua-lite-3d-negombo', 'lite-aqua-negombo', 'Aqua Lite 3D Cinema', 'Negombo'],
  [
    'pvr-cinemas-one-galle-face',
    'pvr-ogf',
    'PVR Cinemas – One Galle Face',
    'Level 6, One Galle Face Mall, 1A Centre Road, Colombo',
  ],
  ['regal-katubedda', 'nfc-regal-katubedda', 'Regal Katubedda', 'Katubedda, Colombo'],
  ['regal-dematagoda', 'nfc-regal-dematagoda', 'Regal Dematagoda', 'Dematagoda, Colombo'],
  [
    'majestic-cineplex-jaffna',
    'ceylon-majestic-jaffna',
    'Majestic Cineplex Jaffna',
    'Cargills Square, Hospital Road, Jaffna',
  ],
  ['regal-nuwara-eliya', 'nfc-regal-nuwara-eliya', 'Regal Nuwara Eliya', 'Nuwara Eliya'],
  ['regal-bandarawela', 'nfc-regal-bandarawela', 'Regal Bandarawela', 'Bandarawela, Badulla'],
] as const
export type Location = (typeof locations)[number]
export type Session = [film: string, start: number, format: string, price: number, seller: string]
export type ProgrammePage = {
  slug: string
  checked: number
  titles: Record<string, string>
  sessions: Session[]
}
export const sourcePage = (slug: string) => 'https://fdfs.lk/theatres/' + slug

// Read the public timetable as data. Never execute scripts or follow arbitrary URLs.
export function parseTheatre(html: string, location: Location, checked: number): ProgrammePage {
  const [slug, theatre] = location
  const parts: string[] = []
  for (const match of html.matchAll(/<script[^>]*>self\.__next_f\.push\((\[.*?\])\)<\/script>/gs)) {
    const [kind, content] = JSON.parse(match[1])
    if (kind === 1 && typeof content === 'string') parts.push(content)
  }
  const payload = parts.join('').match(/"movies":(\[.*?\]),"showtimes":(\[.*?\])/s)
  if (!payload) throw Error('Missing public programme for ' + slug)
  const movies = JSON.parse(payload[1])
  const shows = JSON.parse(payload[2])
  if (!Array.isArray(movies) || !Array.isArray(shows) || shows.length > 1200)
    throw Error('Unexpected timetable')
  const titles: Record<string, string> = {}
  const ids = new Map<string, string>()
  for (const film of movies) {
    if (
      typeof film.id === 'string' &&
      typeof film.slug === 'string' &&
      /^[a-z0-9-]{2,120}$/.test(film.slug) &&
      typeof film.title === 'string' &&
      film.title.length <= 160
    ) {
      ids.set(film.id, film.slug)
      titles[film.slug] = film.title
    }
  }
  const selected = new Map<string, Session>()
  const today = dateKey(checked)
  for (const row of shows) {
    const { date, time, format, price, bookingUrl } = row
    const film = ids.get(row.movieId)
    if (
      row.theatreId !== theatre ||
      !film ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      !['2D', '3D', 'IMAX', 'IMAX 3D', '4DX'].includes(format) ||
      !Number.isInteger(price) ||
      price < 1 ||
      price > 50000 ||
      typeof bookingUrl !== 'string' ||
      !/^https:\/\/lk\.bookmyshow\.com\/buytickets\/[a-zA-Z0-9/_-]{5,320}$/.test(bookingUrl) ||
      !bookingUrl.endsWith('/' + date.replaceAll('-', ''))
    )
      continue
    const start = localDate(date, time)
    if (
      !Number.isFinite(start) ||
      dateKey(start) !== date ||
      date < today ||
      start > checked + 31 * day
    )
      continue
    // Different seating classes can share the same time and format. Quote the lowest advertised fare.
    const key = film + ':' + start + ':' + format
    const previous = selected.get(key)
    if (!previous || price < previous[3]) selected.set(key, [film, start, format, price, bookingUrl])
  }
  if (!selected.size) throw Error('No verified screening offers for ' + slug)
  return {
    slug,
    checked,
    titles,
    sessions: [...selected.values()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])),
  }
}

export async function fetchPage(location: Location) {
  const response = await fetch(sourcePage(location[0]), {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(5500),
  })
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html'))
    throw Error('Cinema page unavailable')
  const html = await response.text()
  if (html.length > 3000000) throw Error('Unexpected cinema page size')
  return parseTheatre(html, location, Date.now())
}
