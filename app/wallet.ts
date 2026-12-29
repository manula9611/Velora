import { translate } from './i18n'
import { Data, Booking, context, clock, dateLabel, status } from '../lib/model'
const key = 'velora-offline-v1'
type Pass = {
  id: string
  title: string
  place: string
  time: string
  seats: string
  end: number
  qr: string
  checked: number
}
function read(): Pass[] {
  return JSON.parse(localStorage.getItem(key) || '[]')
}
export function syncWallet(data: Data) {
  try {
    if (!data.user) {
      localStorage.removeItem(key)
      return
    }
    const saved = read()
    if (!saved.length) return
    const valid = saved.flatMap((p) => {
      const order = data.orders.find((b) => b.id === p.id)
      const show = order && data.shows.find((s) => s.id === order.show)
      if (!order || !show || show.cancelled || status(order, show, data.now) !== 'Active') return []
      return [{ ...p, checked: data.now }]
    })
    localStorage.setItem(key, JSON.stringify(valid))
  } catch {}
}
export async function keepPass(refresh: () => Promise<Data>, order: Booking, qr: string) {
  if (!navigator.serviceWorker) throw Error('Storage unavailable')
  const registration = await navigator.serviceWorker.register('/wallet/sw.js', {
    scope: '/wallet/',
    updateViaCache: 'none',
  })
  const worker = registration.active || registration.installing || registration.waiting
  if (!worker) throw Error('Wallet unavailable')
  if (worker.state !== 'activated')
    await new Promise<void>((resolve, reject) => {
      function check() {
        if (worker!.state === 'activated') resolve()
        if (worker!.state === 'redundant') reject(new Error('Installation failed'))
      }
      worker!.addEventListener('statechange', check)
      check()
    })
  const d = await refresh()
  const latest = d.orders.find((o) => o.id === order.id)
  const show = d.shows.find((s) => s.id === order.show)
  if (!d.user || !latest || !show || show.cancelled || status(latest, show, d.now) !== 'Active')
    throw Error('Ticket inactive')
  const { movie, hall, venue } = context(d, show)
  const local = (s: string) => translate(localStorage.getItem('velora-language') || 'English', s)
  const entry: Pass = {
    id: order.id,
    title: movie.title,
    place: local(venue.name + ' · ' + hall.name),
    time: local(dateLabel(show.start, true)) + ' · ' + clock(show.start),
    seats: order.seats.join(' · '),
    end: show.end,
    qr,
    checked: d.now,
  }
  localStorage.setItem(
    key,
    JSON.stringify([...read().filter((p) => p.id !== order.id && p.end > d.now), entry]),
  )
}
