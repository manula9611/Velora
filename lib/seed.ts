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

import listings from './films.json'
// Only the isolated competition databases use a fixed reference timetable.
export const datedProgramme = process.env.VERCEL === '1' || process.env.VELORA_FIXTURES !== '1'
export const programmeVersion = datedProgramme ? 'cinema-lk-1' : 'lk-2026-12'
export function catalogue(_now: number): Movie[] {
  return (listings as Movie[]).map((movie) => ({ ...movie }))
}
export function publishedPrices(format: string) {
  // Majestic Colombo adult rates. Seat upgrades and child tickets belong to the demo.
  return { ...basePrices, Standard: format === '3D' ? 1200 : 1000 }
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
      // The longest features need the final slot so they cannot displace the next session.
      if (j < 3 && (art === 11 || art === 12)) art -= 6
      if (j === 3 && (i === 4 || i === 5)) art = i + 7
      const m = movies.find(
        (m) => m.id === 'lk' + String(art).padStart(2, '0') && m.status === 'showing',
      )
      if (!m) return
      const start = localDate(date, time)
      const format = [2, 14].includes(art) ? '3D' : '2D'
      const s: Screening = {
        id: 'lk-' + date + '-' + h.id + '-' + j,
        movie: m.id,
        hall: h.id,
        start,
        end: start + (m.runtime + 15) * minute,
        trailers: 15,
        turnaround: 10,
        format,
        language: m.language,
        prices: publishedPrices(format),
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
        ? shows.find((s) => s.id === 'lk-' + dateKey(now + day) + '-v0h1-2')!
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
