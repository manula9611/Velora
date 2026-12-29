import {
  basePrices,
  Booking,
  dateKey,
  day,
  Hall,
  label,
  localDate,
  minute,
  Movie,
  overlap,
  quote,
  range,
  Screening,
  Venue,
} from './model'
import { randomBytes } from 'node:crypto'

const titles: [string, string, number, string, string, number, string][] = [
  [
    'Nightfall',
    'Adventure',
    110,
    'PG',
    'English',
    8.7,
    'A pilot follows a lost signal beyond the edge of a dying world, where one last flight could change the fate of humanity.',
  ],
  [
    'Drift',
    'Drama',
    105,
    '12+',
    'English',
    8.4,
    'On the streets of Tokyo, a former racing champion has one night to repay a debt and make peace with his past.',
  ],
  [
    'Orbit',
    'Mystery',
    98,
    'PG',
    'English',
    8.9,
    'An astronaut wakes up alone above a distant planet. Every orbit brings a new message from a crew that vanished years ago.',
  ],
  [
    'After Rain',
    'Drama',
    105,
    'PG',
    'Sinhala',
    8.2,
    'Two childhood friends return to the hills after the monsoon and find a letter that changes everything they remember about their last summer.',
  ],
  [
    'The Wildwood',
    'Family',
    94,
    'G',
    'English',
    8.6,
    'A curious fox and a flightless bird brave the enchanted forest to return a missing star to the sky.',
  ],
  [
    'Red Tide',
    'Thriller',
    118,
    '16+',
    'Tamil',
    8.1,
    'As a crimson moon rises over the coast, a rescue diver races to uncover the truth behind a missing fishing boat.',
  ],
  [
    'Signal',
    'Mystery',
    105,
    '12+',
    'English',
    7.9,
    'A forest ranger hears an impossible transmission coming from an abandoned tower deep in the hills.',
  ],
  [
    'The Last Over',
    'Comedy',
    113,
    'G',
    'Sinhala',
    8.3,
    'A neighbourhood team gets the chance to play their heroes. First, they need to find their missing captain.',
  ],
  [
    'Night Train',
    'Mystery',
    115,
    '12+',
    'Tamil',
    8.2,
    'When a whistle sounds in an empty carriage, a detective starts questioning every passenger on the overnight express.',
  ],
  [
    'Lotus',
    'Biography',
    123,
    'PG',
    'Tamil',
    8.6,
    'A young dancer defies tradition and finds her own voice on the stage of a changing city.',
  ],
  [
    'Midnight Run',
    'Action',
    109,
    '12+',
    'English',
    8.4,
    'A courier has until midnight to cross the city with a package that everyone wants to intercept.',
  ],
  [
    'Paper Boats',
    'Family',
    89,
    'G',
    'Sinhala',
    8.8,
    'A tiny bear sails downstream in a boat made of maps, hoping to find a place that feels like home.',
  ],
  [
    'Monsoon Club',
    'Comedy',
    103,
    'PG',
    'Sinhala',
    7.8,
    'One umbrella, three cousins and a wedding across town. What could go wrong on the wettest day of the year?',
  ],
  [
    'Salt',
    'Documentary',
    97,
    'G',
    'Tamil',
    8.1,
    'Three generations of fishermen tell the story of their coast through a season of changing tides.',
  ],
  [
    'Static',
    'Horror',
    102,
    '16+',
    'English',
    7.7,
    'A radio picks up whispers in a house that has been empty for a century. At dusk, the voices start calling visitors by name.',
  ],
  [
    'Skybound',
    'Fantasy',
    126,
    'PG',
    'English',
    8.5,
    'A runaway knight and the last dragon of the valley soar beyond the clouds to find a lost kingdom.',
  ],
  [
    'Glass River',
    'Drama',
    104,
    'PG',
    'Sinhala',
    8.1,
    'A photographer returns to a river village to piece together a memory lost beneath the water.',
  ],
  [
    'North',
    'Adventure',
    105,
    'PG',
    'English',
    8.3,
    'Two mountaineers leave the marked trail to answer a call from the highest ridge in the range.',
  ],
  [
    'Lantern',
    'Family',
    92,
    'G',
    'English',
    8.5,
    'With only a talking panda and a magic lantern, a young explorer goes looking for a missing constellation.',
  ],
  [
    'Echo',
    'Horror',
    105,
    '16+',
    'Tamil',
    7.9,
    'A composer records a voice in his studio that always speaks one second before he does.',
  ],
  [
    'Golden Hour',
    'Romance',
    107,
    'PG',
    'Sinhala',
    8.2,
    'A pair of strangers take the long road to the beach on the last day of summer.',
  ],
  [
    'Blackout',
    'Action',
    114,
    '12+',
    'English',
    8.0,
    'A city goes dark, giving a retired agent one chance to get a witness to safety.',
  ],
  [
    'Harbour',
    'Drama',
    109,
    'G',
    'Tamil',
    8.4,
    'A mother and daughter build a new life beside the harbour as their town prepares for a festival.',
  ],
  [
    'Neon Sky',
    'Fantasy',
    118,
    'PG',
    'English',
    8.5,
    'A singer in a city of synthetic memories discovers a melody that can bring back the stars.',
  ],
]
const names = [
  'Kiran Silva',
  'Anya Perera',
  'Sasha Dean',
  'Theo Hale',
  'Kavya Raman',
  'Milan Jay',
  'Maya Chen',
  'Devi Rajan',
  'Leo Malik',
  'Amara Fernando',
  'Faye West',
  'Ashan Rai',
]
export function catalogue(now: number): Movie[] {
  return titles.map(([title, genre, runtime, rating, language, score, synopsis], i) => ({
    id: 'm' + i,
    title,
    genre,
    runtime,
    rating,
    language,
    score,
    synopsis,
    art: i,
    cast: names[i % 12] + ', ' + names[(i + 1) % 12],
    director: names[(i + 5) % 12],
    status: i < 16 ? 'showing' : 'soon',
    subtitles: language === 'English' ? 'Sinhala' : 'English',
    release: dateKey(now + (i < 16 ? -30 + i : (i - 12) * 3) * day),
    credits: 'VELORA original demo artwork',
  }))
}
export const venues: Venue[] = ['Gampaha', 'Colombo', 'Kandy', 'Negombo'].map((name, i) => ({
  name,
  id: 'v' + i,
  open: true,
  address: ['18 Station Road', '42 Marine Drive', '9 Lake Road', '32 Sea Street'][i] + ', ' + name,
  amenities:
    'Step-free entry · Parking · ' + ['Premium · 3D', 'Dolby Atmos · Premium · 3D', 'Premium', '3D'][i],
}))
export const halls: Hall[] = venues.flatMap((v, i) =>
  range([3, 4, 3, 2][i]).map((j) => ({
    id: v.id + 'h' + j,
    name: 'Hall ' + (j + 1),
    venue: v.id,
    rows: [9, 9, 10, 8][j],
    cols: [12, 16, 14, 10][j],
    aisles: [[6], [4, 12], [4, 10], [4]][j],
    custom: {},
  })),
)
export function programme(date: string, movies: Movie[], rooms: Hall[], existing: Screening[]) {
  const shows: Screening[] = []
  const index = Math.round(localDate(date) / day)
  halls.forEach((initial, i) => {
    const h = rooms.find((v) => v.id === initial.id)
    if (!h) return
    const times =
      i === 1
        ? ['10:00', '15:00', '18:30', '20:45']
        : i === 0
          ? ['10:30', '14:00', '17:45', '21:00']
          : ['10:15', '13:30', '17:15', '20:30']
    times.forEach((time, j) => {
      let art = (index + i * 3 + j * 5) % 16
      if (i === 1) art = [4, 0, 0, 0][j]
      if (!i && j === 2) art = 2
      if (i === 3 && j === 2) art = 0
      const m = movies.find((m) => m.id === 'm' + art && m.status === 'showing')
      if (!m) return
      const start = localDate(date, time)
      const s: Screening = {
        id: date + '-' + h.id + '-' + j,
        movie: m.id,
        hall: h.id,
        start,
        end: start + (m.runtime + 15) * minute,
        trailers: 15,
        turnaround: 10,
        format: i % 3 === 0 ? '3D' : '2D',
        language: m.language,
        prices: basePrices,
        held: [],
        sold: [],
      }
      if (!existing.some((t) => t.id === s.id || overlap(t, s)) && !shows.some((t) => overlap(t, s)))
        shows.push(s)
    })
  })
  return shows
}
export const token = () => randomBytes(18).toString('hex')
export const ref = () => 'VL-' + randomBytes(6).toString('hex').toUpperCase()
export function samples(shows: Screening[], now: number) {
  const orders: Required<Booking>[] = []
  const past = shows.filter((s) => s.end < now),
    future = shows.filter(
      (s) => s.start > now && dateKey(s.start) === dateKey(now + day) && s.hall !== 'v0h1',
    )
  for (let i = 0; i < 120; i++) {
    const historical = i < 100
    const show = historical
      ? past[Math.floor((i * past.length) / 100)]
      : i === 119
        ? shows.find((s) => s.id === dateKey(now + day) + '-v0h1-2')!
        : future[i - 100]
    const hall = halls.find((h) => h.id === show.hall)!
    const seats =
      i === 119
        ? ['B3', 'B4', 'C9', 'C10', 'D6', 'D7', 'F3', 'F4', 'G10', 'G11', 'H5', 'H6']
        : i === 100 || i === 101
          ? range(hall.rows * hall.cols - (i === 101 ? 3 : 0)).map((k) =>
              label(Math.floor(k / hall.cols), 1 + (k % hall.cols)),
            )
          : range(1 + (i % 4)).map((k) => label(1 + (i % (hall.rows - 2)), k + 3))
    const q = quote(hall, show.prices, seats)!
    const cancelled = historical && i % 11 === 0 ? show.start - day : 0
    const used = historical && !cancelled && i % 9 !== 0 ? show.start - 4 * minute : 0
    orders.push({
      ...q,
      owner: 'u' + (i % 10),
      id: ref(),
      hold: token(),
      show: show.id,
      created: Math.min(now, show.start - 2 * day),
      used,
      cancelled,
      rating: 0,
    })
  }
  return orders
}
