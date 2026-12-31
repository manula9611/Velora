export type Movie = {
  id: string
  title: string
  genre: string
  runtime: number
  rating: string
  language: string
  score: number
  synopsis: string
  cast: string
  director: string
  subtitles: string
  release: string
  art: number
  credits: string
  listing?: string
  posterId?: string
  backdropId?: string
  status: 'showing' | 'soon' | 'archived' | 'draft'
}
export type ExternalShow = {
  title: string
  start: number
  format: string
  fare: number
  seller: string
}
export type Venue = {
  id: string
  name: string
  address: string
  amenities: string
  open: boolean
  source?: string
  checked?: number
  others?: ExternalShow[]
}
export const tiers = [
  'Standard',
  'Premium',
  'VIP',
  'Recliner',
  'Couple',
  'Wheelchair',
  'Companion',
] as const
export type Tier = (typeof tiers)[number]
export type Prices = Record<'Child' | 'Standard' | 'Premium' | 'VIP' | 'Recliner' | 'Couple', number>
export const basePrices: Prices = {
  Standard: 1000,
  Child: 650,
  Premium: 1400,
  VIP: 1800,
  Recliner: 2200,
  Couple: 3200,
}
export type Hall = {
  id: string
  venue: string
  name: string
  rows: number
  cols: number
  aisles: number[]
  custom: Record<string, Tier>
}
export type Screening = {
  id: string
  movie: string
  hall: string
  start: number
  end: number
  trailers: number
  turnaround: number
  format: string
  language: string
  prices: Prices
  sold: string[]
  held: string[]
  seller?: string
  withdrawn?: boolean
  cancelled?: boolean
}
export type Line = { seats: string[]; label: string; price: number }
export type Quote = { seats: string[]; lines: Line[]; total: number; children: number }
export type Hold = Quote & { id: string; show: string; expires: number }
export type Booking = Quote & {
  id: string
  show: string
  created: number
  used: number
  cancelled: number
  rating: number
  hold: string
  owner?: string
}
export type Filters = {
  people: number
  children: number
  budget: number
  from: string
  until: string
  venue: string
  venues?: string[]
  date: string
  last: string
  movie: string
}
export type Plan = {
  id: string
  expires: number
  filters: Filters
  poll?: { options: string[]; counts: number[]; choice?: string }
}
export type User = {
  id: string
  name: string
  email: string
  admin: boolean
  watchlist: string[]
  prefs: Prefs
  notes: string[]
}
export type Prefs = {
  theme?: string
  language?: string
  genres?: string[]
  branch?: string
  contrast?: boolean
  motion?: boolean
}
export type Data = {
  movies: Movie[]
  venues: Venue[]
  halls: Hall[]
  shows: Screening[]
  genres: string[]
  user: User | null
  hold: Hold | null
  orders: Booking[]
  plans: Plan[]
  now: number
  sessions: number
  demo: boolean
}
export type StaffData = {
  orders: Booking[]
  users: (Pick<User, 'id' | 'name' | 'email' | 'admin'> & { suspended: boolean; version: number })[]
  logs: { actor: string; action: string; detail: string; stamp: number }[]
  held: number
  attempts: { hold: string; outcome: string; stamp: number }[]
}
export const minute = 60000,
  day = 86400000
export function dateKey(time = Date.now()) {
  return new Date(time + 330 * minute).toISOString().slice(0, 10)
}
export function localDate(key: string, clock = '00:00') {
  return Date.parse(key + 'T' + clock + ':00+05:30')
}
export function clock(time: number) {
  return new Date(time + 330 * minute).toISOString().slice(11, 16)
}
// The translation catalogue expects these English abbreviations. Use the
// same local day as the schedule, even when the visitor lives abroad.
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
export function dateLabel(time: number | string, year = false) {
  const stamp = typeof time === 'string' ? localDate(time) : time
  const date = new Date(stamp + 330 * minute)
  if (Number.isNaN(date.getTime())) return 'Invalid date'
  const dayName = weekdays[date.getUTCDay()]
  const dayMonth = date.getUTCDate() + ' ' + months[date.getUTCMonth()]
  return year ? dayName + ', ' + dayMonth + ' ' + date.getUTCFullYear() : dayName + ' ' + dayMonth
}
export function finish(s: Screening) {
  if (s.end === s.start) return 'TBC'
  return clock(s.end) + (dateKey(s.end) !== dateKey(s.start) ? ' · ' + dateLabel(s.end) : '')
}
let amounts: Intl.NumberFormat | undefined
export function money(amount: number) {
  if (Number.isSafeInteger(amount)) return 'LKR ' + String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  amounts ??= new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
  return 'LKR ' + amounts.format(amount)
}
export const duration = (n: number) => (n ? Math.floor(n / 60) + 'h ' + (n % 60) + 'm' : 'TBC')
export function range(n: number) {
  return Array.from({ length: n }, (_, i) => i)
}
export function context(data: Data, s: Screening) {
  const movie = data.movies.find((m) => m.id === s.movie)!,
    hall = data.halls.find((h) => h.id === s.hall)!
  const venue = data.venues.find((v) => v.id === hall.venue)!
  return { movie, hall, venue, left: hall.rows * hall.cols - s.sold.length - s.held.length }
}
export const label = (row: number, col: number) => String.fromCharCode(65 + row) + col
export const colOf = (seat: string) => Number(seat.slice(1))
export const rowOf = (seat: string) => seat.charCodeAt(0) - 65
export function tier(h: Hall, seat: string): Tier {
  if (h.custom[seat]) return h.custom[seat]
  const r = rowOf(seat),
    c = colOf(seat)
  if (!r && c <= 2) return c === 1 ? 'Wheelchair' : 'Companion'
  if (r === h.rows - 1) return c <= 2 ? 'Couple' : 'Recliner'
  if (r === h.rows - 2) return 'VIP'
  if (r === h.rows - 3) return 'Premium'
  return 'Standard'
}
export function pair(h: Hall, seat: string) {
  const t = tier(h, seat),
    c = colOf(seat)
  if (t === 'Couple') return [label(rowOf(seat), c - (1 - (c % 2))), label(rowOf(seat), c + (c % 2))]
  if (t === 'Companion') return [label(rowOf(seat), c - 1), seat]
  return [seat]
}
export function validLayout(h: Hall) {
  if (
    !Number.isInteger(h.rows) ||
    h.rows < 6 ||
    h.rows > 16 ||
    !Number.isInteger(h.cols) ||
    h.cols < 6 ||
    h.cols > 20
  )
    return false
  if (
    !h.aisles.length ||
    new Set(h.aisles).size !== h.aisles.length ||
    h.aisles.some((a) => !Number.isInteger(a) || a < 1 || a >= h.cols)
  )
    return false
  const ids = range(h.rows * h.cols).map((i) => label(Math.floor(i / h.cols), (i % h.cols) + 1))
  if (Object.keys(h.custom).some((k) => !ids.includes(k) || !tiers.includes(h.custom[k]))) return false
  return ids.every((id) => {
    const t = tier(h, id),
      group = pair(h, id)
    if (t === 'Wheelchair')
      return colOf(id) < h.cols && tier(h, label(rowOf(id), colOf(id) + 1)) === 'Companion'
    if (group.length === 1) return true
    return (
      ids.includes(group[0]) &&
      ids.includes(group[1]) &&
      !h.aisles.includes(colOf(group[0])) &&
      (t === 'Companion'
        ? tier(h, group[0]) === 'Wheelchair'
        : group.every((x) => tier(h, x) === 'Couple'))
    )
  })
}
export function price(t: Tier, p: Prices) {
  return t === 'Wheelchair' || t === 'Companion' ? p.Standard : p[t]
}
export function quote(h: Hall, p: Prices, ids: string[], children = 0): Quote | null {
  if (!ids.length || !Number.isInteger(children) || children < 0 || new Set(ids).size !== ids.length)
    return null
  const seats = [...ids].sort((a, b) => rowOf(a) - rowOf(b) || colOf(a) - colOf(b))
  const lines: Line[] = []
  let kids = children
  for (const id of seats) {
    if (
      !/^[A-P][1-9]\d?$/.test(id) ||
      rowOf(id) >= h.rows ||
      colOf(id) > h.cols ||
      !pair(h, id).every((v) => seats.includes(v))
    )
      return null
    const t = tier(h, id)
    if (t === 'Couple' && colOf(id) % 2 === 0) continue
    const child = t === 'Standard' && kids > 0
    if (child) kids--
    lines.push({
      seats: t === 'Couple' ? pair(h, id) : [id],
      label: child ? 'Child' : t,
      price: child ? p.Child : price(t, p),
    })
  }
  if (kids) return null
  return { seats, children, lines, total: lines.reduce((t, l) => t + l.price, 0) }
}
export type Mode = 'Best overall' | 'Best view' | 'Value' | 'Aisle' | 'Group'
type Block = Quote & { score: number; reason: string }
function rankSeats(
  bestOnly: boolean,
  h: Hall,
  s: Screening,
  n: number,
  budget = Infinity,
  children = 0,
  mode: Mode = 'Best overall',
  accessible = false,
) {
  const blocks: Block[] = []
  const compare = (a: Block, b: Block) =>
    (mode === 'Value' ? a.total - b.total : 0) ||
    b.score - a.score ||
    a.total - b.total ||
    a.seats[0].localeCompare(b.seats[0])
  const taken = new Set([...s.sold, ...s.held])
  if (!Number.isInteger(n) || n < 1 || n > h.cols) return []
  for (let r = 0; r < h.rows; r++)
    for (let c = 1; c <= h.cols - n + 1; c++) {
      if (h.aisles.some((a) => a >= c && a < c + n - 1)) continue
      const ids = range(n).map((i) => label(r, i + c))
      if (
        ids.some((id) => taken.has(id)) ||
        ids.some((id) => tier(h, id) === 'Wheelchair') !== accessible
      )
        continue
      const q = quote(h, s.prices, ids, children)
      if (!q || q.total > budget) continue
      const centre = 1 - Math.abs(c + (n - 1) / 2 - (h.cols + 1) / 2) / (h.cols / 2)
      const distance = 1 - Math.abs(r - Math.round((h.rows - 1) * 0.6)) / h.rows
      const aisle =
        c === 1 || c + n - 1 === h.cols || h.aisles.includes(c - 1) || h.aisles.includes(c + n - 1)
      const value = Math.min(1, (n * s.prices.Standard) / q.total)
      let score = 30 * centre + 25 * distance + 20 + 15 * value + (aisle ? 0 : 10)
      if (mode === 'Best view') score = centre * 50 + distance * 50
      if (mode === 'Aisle' && !aisle) continue
      if (mode === 'Group') score = centre * 50 + distance * 35 + value * 15
      const candidate = { ...q, score, reason: '' }
      if (bestOnly && blocks.length && compare(candidate, blocks[0]) >= 0) continue
      candidate.reason = [
        centre > 0.85 ? 'Near the centre' : 'Row ' + ids[0][0],
        distance > 0.88 ? 'balanced viewing distance' : '',
        aisle ? 'beside an aisle' : '',
        n > 1 ? 'all together' : '',
      ]
        .filter(Boolean)
        .join(' · ')
      if (bestOnly) blocks[0] = candidate
      else blocks.push(candidate)
    }
  return bestOnly ? blocks : blocks.sort(compare)
}
type SeatRequest = Parameters<typeof rankSeats> extends [boolean, ...infer Rest] ? Rest : never
export function seatOptions(...args: SeatRequest) {
  return rankSeats(false, ...args)
}
export function smartSeat(...args: SeatRequest) {
  return rankSeats(true, ...args).at(0) ?? null
}
export function status(b: Booking, s: Screening, now = Date.now()) {
  return b.cancelled ? 'Cancelled' : b.used ? 'Checked in' : s.end <= now ? 'Expired' : 'Active'
}
export function fits(s: Screening, from: string, until: string) {
  const d = dateKey(s.start)
  return (
    (!from || s.start >= localDate(d, from)) &&
    (!until || (s.end > s.start && s.end <= localDate(d, until) + (from && until < from ? day : 0)))
  )
}
export function overlap(a: Screening, b: Screening) {
  return (
    a.hall === b.hall &&
    !a.cancelled &&
    !b.cancelled &&
    a.start < b.end + b.turnaround * minute &&
    b.start < a.end + a.turnaround * minute
  )
}
