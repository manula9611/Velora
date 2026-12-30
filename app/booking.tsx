'use client'
import { formatMessage, useText } from './i18n'
import { PreviewButton } from './seat-view'
import { splitCost } from '../lib/outings'
import { Copy } from 'lucide-react'
import { keepPass } from './wallet'
import { useState, useEffect, useRef, useMemo } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Download,
  CalendarPlus,
  LockKeyhole,
  Printer,
  Sparkles,
  Ticket,
  Accessibility,
  Minus,
  Plus,
  Armchair,
} from 'lucide-react'
import {
  Booking,
  Hold,
  Mode,
  Quote,
  clock,
  colOf,
  context,
  dateLabel,
  label,
  money,
  pair,
  price,
  quote,
  range,
  rowOf,
  finish,
  seatOptions,
  smartSeat,
  status,
  tier,
  tiers,
} from '../lib/model'
import {
  previewArt,
  Modal,
  Page,
  useApp,
  go,
  Empty,
  Field,
  Select,
  poster,
  Countdown,
  message,
} from './shared'

function Summary({ q }: { q: Quote }) {
  const tr = useText()

  return (
    <div className="stack invoice">
      {q.lines.map((l) => (
        <div className="between" key={l.seats.join()}>
          <span>
            {tr(l.seats.join(' + '))} · {tr(l.label)}
          </span>
          <b>{tr(money(l.price))}</b>
        </div>
      ))}
      <div className="between total">
        <b>{tr('Total')}</b>
        <strong>{tr(money(q.total))}</strong>
      </div>
    </div>
  )
}
function Steps({ at }: { at: number }) {
  const tr = useText()

  return (
    <ol className="steps" aria-label={tr('Booking progress')}>
      {['Seats', 'Review', 'Payment'].map((name, index) => (
        <li
          key={name}
          aria-current={index === at ? 'step' : undefined}
          className={index <= at ? 'reached' : ''}
        >
          <b>{index < at ? <Check size={15} /> : index + 1}</b>
          {tr(name)}
        </li>
      ))}
    </ol>
  )
}
export function SeatMap() {
  const tr = useText()

  const { d, id, query, act, toast, busy, login, t, now } = useApp()
  const s = d.shows.find((v) => v.id === id)
  const count = Number(query.get('party')),
    initialParty = Number.isInteger(count) && count >= 1 && count <= 12 ? count : 4
  const [party, group] = useState(initialParty),
    [kids, child] = useState(
      Math.min(initialParty, Math.max(0, Math.floor(Number(query.get('children')) || 0))),
    )
  const [budget, limit] = useState(query.get('budget') || ''),
    [mode, setMode] = useState<Mode>(query.get('party') ? 'Value' : 'Best overall'),
    [accessible, wheel] = useState(query.get('access') === '1')
  const [ids, set] = useState<string[]>(() => {
    if (!s || !query.has('party')) return []
    return (
      smartSeat(context(d, s).hall, s, party, budget ? +budget : Infinity, kids, 'Value', accessible)
        ?.seats || []
    )
  })
  const [zoom, scale] = useState(1),
    [list, display] = useState(false),
    [info, hint] = useState(''),
    [compare, setCompare] = useState(false),
    [highlight, light] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  }, [zoom, list])
  const max = budget === '' ? Infinity : Number(budget)
  const room = s && context(d, s).hall
  const options = useMemo(
    () => (s && room ? seatOptions(room, s, party, max, kids, mode, accessible) : []),
    [room, s, party, max, kids, mode, accessible],
  )
  if (!s || s.cancelled || s.withdrawn || s.start <= d.now)
    return (
      <Page title={tr('Screening unavailable')}>
        <Empty
          action={
            <a className="btn" href="#showtimes">
              {tr('All showtimes')}
            </a>
          }
        >
          {tr('Choose a future screening.')}
        </Empty>
      </Page>
    )
  const { movie, venue, hall } = context(d, s)
  const blocked = ids.some((id) => s.sold.includes(id) || s.held.includes(id))
  const q = quote(hall, s.prices, ids, kids)
  const suggested = options.at(0)
  const alternative = options.find((q) => !q.seats.some((id) => suggested?.seats.includes(id)))
  const choices = alternative ? [suggested!, alternative] : suggested ? [suggested] : []
  const selection = quote(hall, s.prices, ids, 0)
  const error = blocked
    ? 'Availability changed. Clear your selection and try another block.'
    : ids.length && !q
      ? 'Choose complete pairs and one standard seat per child.'
      : q && q.total > max
        ? 'This selection exceeds your budget.'
        : ''
  function choose(seat: string) {
    const group = pair(hall, seat)
    if (group.some((x) => s!.held.includes(x) || s!.sold.includes(x))) return
    const remove = ids.includes(seat)
    let next = remove ? ids.filter((x) => !group.includes(x)) : [...new Set([...ids, ...group])]
    if (remove && tier(hall, seat) === 'Wheelchair')
      next = next.filter((x) => x !== label(rowOf(seat), colOf(seat) + 1))
    if (remove && tier(hall, seat) === 'Companion') next = ids.filter((x) => x !== seat)
    if (next.length > 12) {
      toast('Select up to 12 seats per booking.')
      return
    }
    set(next)
    hint(
      seat +
        ' · ' +
        tier(hall, seat) +
        ' · ' +
        money(price(tier(hall, seat), s!.prices)) +
        (tier(hall, seat) === 'Couple' ? ' per pair' : ''),
    )
  }
  function recommend() {
    if (suggested) {
      set(suggested.seats)
      hint(suggested.reason)
    } else hint('No adjacent block fits these preferences. Try another time or adjust the group.')
  }
  async function reserve() {
    if (!q || error) return
    const hold = await act<Hold>('holds', { show: id, seats: q.seats, children: kids, total: q.total })
    if (hold) go('review/' + hold.id + '?show=' + id)
  }
  function seat(id: string) {
    const kind = tier(hall, id),
      selected = ids.includes(id),
      sold = s!.sold.includes(id),
      held = s!.held.includes(id)
    const state = sold ? 'Booked' : held ? 'Held' : selected ? 'Selected' : 'Available'
    const muted =
      !!highlight &&
      (highlight === 'access' ? !['Wheelchair', 'Companion'].includes(kind) : highlight !== kind)
    const description = [id, tr(kind), tr(state), tr(money(price(kind, s!.prices)))].join(' · ')
    return (
      <button
        type="button"
        key={id}
        data-seat={id}
        title={description}
        className={
          'seat ' + state + ' ' + kind + (muted && !selected && !sold && !held ? ' outside-tier' : '')
        }
        aria-label={description}
        aria-pressed={selected}
        disabled={sold || held}
        onClick={() => choose(id)}
        onFocus={() => hint(description)}
        onKeyDown={(e) => {
          const dir: Record<string, number[]> = {
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
          }
          const by = dir[e.key]
          if (!by) return
          e.preventDefault()
          for (let n = 1; n <= 20; n++) {
            const key = label(rowOf(id) + by[0] * n, colOf(id) + by[1] * n)
            const other = document.querySelector<HTMLButtonElement>('[data-seat="' + key + '"]')
            if (!other) break
            if (!other.disabled) {
              other.focus()
              break
            }
          }
        }}
      >
        {sold ? (
          <LockKeyhole />
        ) : held ? (
          <Clock />
        ) : selected ? (
          <Check />
        ) : kind === 'Wheelchair' ? (
          <Accessibility />
        ) : (
          !list && id
        )}
        {list && <span>{description}</span>}
      </button>
    )
  }
  return (
    <Page
      title={t('Choose seats')}
      eyebrow={tr(movie.title + ' · ' + venue.name + ' · ' + hall.name)}
      actions={
        <div className="stack small-gap">
          <strong>
            {tr(dateLabel(s.start))} · {tr(clock(s.start))} – {tr(finish(s))}
          </strong>
          <small>
            {s.format} · {tr(s.language)}
          </small>
        </div>
      }
    >
      {s.seller && (
        <aside className="provider-notice">
          <div>
            <strong>
              {tr('From {amount}', { amount: tr(money(s.prices.Standard)) })} · {venue.name}
            </strong>
            <small>
              {tr(
                'These seats are simulated. The cinema confirms availability, seat classes and the final price.',
              )}
            </small>
          </div>
          <a href={s.seller} className="btn primary" target="_blank" rel="noopener noreferrer">
            {tr('Book on BookMyShow')} ↗
          </a>
        </aside>
      )}
      <Steps at={0} />
      {compare && (
        <Modal title={tr('Compare seats')} close={() => setCompare(false)}>
          <small>
            {tr('Estimated position in')} {tr(hall.name)}
            {tr('. Each dot represents a seat. Prices include your whole group.')}
          </small>
          {choices.map((option, index) => {
            const centre = (colOf(option.seats[0]) + colOf(option.seats.at(-1)!)) / 2
            const offset = Math.abs(centre - (hall.cols + 1) / 2)
            return (
              <section key={option.seats.join()} className="view-option stack">
                <div className="between">
                  <b>{tr(index ? 'Alternative' : 'SmartSeat pick')}</b>
                  <strong className="gold">{tr(money(option.total))}</strong>
                </div>
                <div
                  className="view-grid"
                  aria-hidden="true"
                  style={{ gridTemplateColumns: 'repeat(' + hall.cols + ', 1fr)' }}
                >
                  {range(hall.rows * hall.cols).map((n) => (
                    <i
                      className={
                        option.seats.includes(label(Math.floor(n / hall.cols), (n % hall.cols) + 1))
                          ? 'lit'
                          : ''
                      }
                      key={n}
                    />
                  ))}
                </div>
                <small>
                  {tr(tier(hall, option.seats[0]))} ·{' '}
                  {tr('Row {row} of {rows}', { row: rowOf(option.seats[0]) + 1, rows: hall.rows })} ·{' '}
                  {tr(offset ? offset + ' seats off centre' : 'Centred')}
                </small>
                <button
                  className="btn"
                  onClick={() => {
                    set(option.seats)
                    hint(option.reason)
                    setCompare(false)
                  }}
                >
                  {tr('Select')} {tr(option.seats.join(', '))}
                </button>
              </section>
            )
          })}
          {choices.length < 2 && <p>{tr('No second separate block meets these preferences.')}</p>}
        </Modal>
      )}
      <div className="booking-grid">
        <div className="stack">
          <details
            className="panel smart-options"
            open={typeof window !== 'undefined' && window.innerWidth > 767}
          >
            <summary>
              {tr('SmartSeat ·')}{' '}
              {tr(party === 1 ? '{count} guest' : '{count} guests', { count: party })}
            </summary>
            <div className="stack compact">
              <div className="between wraprow">
                <span className="row gold">
                  <Sparkles />
                  {tr('Preferences')}
                </span>
                <label className="row check">
                  <input
                    type="checkbox"
                    checked={accessible}
                    onChange={(e) => wheel(e.target.checked)}
                  />
                  {tr('Wheelchair space')}
                </label>
              </div>
              <div className="fields">
                <Select
                  label={tr('Group size')}
                  options={range(12).map((i) => String(i + 1))}
                  value={String(party)}
                  on={(v) => {
                    group(+v)
                    child(Math.min(kids, +v))
                  }}
                />
                <Select
                  label={tr('Children')}
                  options={range(party <= 12 && party >= 0 ? party + 1 : 1).map(String)}
                  value={String(kids)}
                  on={(v) => child(+v)}
                />
                <Field label={tr('Budget · LKR')}>
                  <input
                    placeholder={tr('Any')}
                    type="number"
                    min={1}
                    value={budget}
                    onChange={(e) => limit(e.target.value)}
                  />
                </Field>
                <Select
                  label={tr('Preference')}
                  options={['Best overall', 'Best view', 'Value', 'Aisle', 'Group']}
                  value={mode}
                  on={(v) => setMode(v as Mode)}
                />
              </div>
              <div className="between wraprow">
                <small>
                  {tr(
                    suggested
                      ? suggested.seats.join(', ') + ' · ' + suggested.reason
                      : 'No adjacent seats fit these limits.',
                  )}
                </small>
                <button className="btn" disabled={!suggested} onClick={recommend}>
                  <Sparkles size={16} />
                  {tr('Select best seats')}
                </button>
              </div>
            </div>
          </details>
          <div className="panel stack map-panel">
            <div className="between wraprow smart-strip">
              <div>
                <b className="row">
                  <Sparkles size={17} />
                  SmartSeat
                </b>
                <small>
                  {tr(
                    suggested
                      ? suggested.seats.join(' · ') + ' / ' + money(suggested.total)
                      : 'Try different preferences',
                  )}
                </small>
              </div>
              <button className="btn" onClick={() => setCompare(true)} disabled={!suggested}>
                {tr('Compare seats')}
              </button>
            </div>
            <div className="between">
              <button className="link" onClick={() => display(!list)}>
                {tr(list ? 'Show seat map' : 'Show seat list')}
              </button>
              {!list && (
                <div className="row">
                  <button
                    className="icon circle"
                    aria-label={tr('Zoom out')}
                    onClick={() => scale(Math.max(0.8, zoom - 0.2))}
                  >
                    <Minus />
                  </button>
                  <small>{Math.round(zoom * 100)}%</small>
                  <button
                    className="icon circle"
                    aria-label={tr('Zoom in')}
                    onClick={() => scale(Math.min(1.8, zoom + 0.2))}
                  >
                    <Plus />
                  </button>
                </div>
              )}
            </div>
            <div className="seat-tools">
              <Select
                label={tr('Highlight seats')}
                value={highlight}
                on={light}
                all={tr('All prices')}
                options={[
                  ...tiers
                    .filter((v) => v !== 'Wheelchair' && v !== 'Companion')
                    .map(
                      (v) =>
                        [
                          v,
                          tr(v) +
                            ' · ' +
                            tr(money(price(v, s.prices))) +
                            (v === 'Couple' ? tr(' / pair') : ''),
                        ] as [string, string],
                    ),
                  ['access', tr('Accessible') + ' · ' + tr(money(s.prices.Standard))],
                ]}
              />
              <PreviewButton movie={movie} seats={ids} hall={hall} />
            </div>
            <div className="map-scroll" ref={scroller}>
              <div
                className={list ? 'seat-list' : 'seat-map'}
                style={{ '--size': Math.round(40 * zoom) + 'px' } as React.CSSProperties}
              >
                {!list && <div className="screen">{tr('Screen')}</div>}
                {range(hall.rows).map((r) => (
                  <div className="seat-row" key={r}>
                    <b>{String.fromCharCode(65 + r)}</b>
                    {range(hall.cols).map((c) => (
                      <div key={c} className={hall.aisles.includes(c) ? 'aisle' : ''}>
                        {seat(label(r, c + 1))}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="legend row wraprow">
              <span>
                <Armchair />
                {tr('Available')}
              </span>
              <span>
                <Check className="gold" />
                {tr('Selected')}
              </span>
              <span>
                <LockKeyhole />
                {tr('Booked')}
              </span>
              <span>
                <Clock />
                {tr('Held')}
              </span>
              <span>
                <Accessibility />
                {tr('Accessible')}
              </span>
            </div>
            <small aria-live="polite">
              {tr(info || 'Select a seat for its category and price. Swipe to move across the map.')}
            </small>
            <details>
              <summary>{tr('Seat categories & prices')}</summary>
              {s.seller && (
                <p>
                  {tr(
                    'The demo uses the advertised starting fare for every seat, including children. A pair costs twice that fare.',
                  )}
                </p>
              )}
              {s.id.startsWith('lk-') && s.prices.Standard === (s.format === '3D' ? 1200 : 1000) && (
                <p>
                  {tr(
                    'Standard fares follow the published Majestic Colombo rates. Showtimes, seat upgrades and child rates are simulated.',
                  )}{' '}
                  <a
                    className="gold"
                    href="https://ceylontheatres.com/movie/dinga-sin-2d/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {tr('Published fares')} ↗
                  </a>
                </p>
              )}
              <div className="fields">
                {tiers.map((kind) => (
                  <small className={'tier ' + kind} key={kind}>
                    {tr(kind)} · {tr(money(price(kind, s.prices)))}
                    {tr(kind === 'Couple' ? ' / pair' : '')}
                  </small>
                ))}
              </div>
              <p>
                {tr('Children ·')} {tr(money(s.prices.Child))}{' '}
                {tr(
                  'on standard seats. Couples occupy two seats. Companion seats require the neighbouring wheelchair space.',
                )}
              </p>
            </details>
          </div>
        </div>
        <aside className="panel stack seat-summary" aria-live="polite">
          <ScreeningInfo show={s.id} />
          <div className="between">
            <h3>
              {tr(ids.length === 1 ? '{count} seat selected' : '{count} seats selected', {
                count: ids.length,
              })}
            </h3>
            <button
              className="link"
              onClick={() => {
                set([])
                hint('')
              }}
            >
              {tr('Clear')}
            </button>
          </div>
          {ids.length ? (
            <>
              <b className="gold">{tr(selection?.seats.join(' · ') || ids.join(' · '))}</b>
              {q && (
                <div className="breakdown">
                  <Summary q={q} />
                  <PreviewButton compact movie={movie} seats={ids} hall={hall} />
                </div>
              )}
            </>
          ) : (
            <p>{tr('Choose seats manually or let SmartSeat find a block for your group.')}</p>
          )}
          {error && (
            <p className="error" role="alert">
              {tr(error)}
            </p>
          )}
          {d.hold && d.hold.expires > now ? (
            <a className="btn primary" href={'#review/' + d.hold.id}>
              {tr('Resume checkout')}
            </a>
          ) : (
            <button
              className="btn primary"
              disabled={!q || !!error || busy}
              onClick={() => (d.user ? reserve() : login(reserve))}
            >
              {t('Review selection')} <span className="mobile">{tr(q ? money(q.total) : '')}</span>
              <ArrowRight size={17} />
            </button>
          )}
          <small>
            {tr('SeatLock starts after review is requested. Seats are held for up to 5 minutes.')}
          </small>
        </aside>
      </div>
    </Page>
  )
}
function ScreeningInfo({ show }: { show: string }) {
  const tr = useText()

  const { d } = useApp()
  const s = d.shows.find((s) => s.id === show)!
  const { movie, hall, venue } = context(d, s)
  return (
    <div className="row film-summary">
      <img src={poster(movie)} alt="" />
      <div>
        <h2>{movie.title}</h2>
        <p>
          {tr(venue.name)} · {tr(hall.name)} · {s.format} · {tr(s.language)}
        </p>
        <small>
          {tr(dateLabel(s.start, true))} · {tr(clock(s.start))} – {tr(finish(s))}
        </small>
      </div>
    </div>
  )
}
export function BookingFlow() {
  const tr = useText()

  const { d, id, query, path, now, act, toast, refresh, busy } = useApp()
  const [outcome, scenario] = useState('Success'),
    [unknown, uncertain] = useState(false)
  const b = d.orders.find((b) => b.id === id || b.hold === id)
  const h = d.hold?.id === id ? d.hold : null
  const sid = h?.show || query.get('show')
  const retry = sid ? 'seats/' + sid : 'showtimes'
  const valid = h && h.expires > now
  if (b) return <TicketView booking={b} />
  if (['confirmed', 'pass', 'order'].includes(path))
    return (
      <Page title={tr('Booking unavailable')} narrow>
        <Empty
          action={
            <a className="btn" href="#history">
              {tr('My bookings')}
            </a>
          }
        >
          {tr('No matching booking in this account.')}
        </Empty>
      </Page>
    )
  if (!valid || path === 'failed')
    return (
      <Page
        title={
          valid ? 'Payment declined' : query.get('cancel') ? 'Payment cancelled' : 'SeatLock expired'
        }
        narrow
      >
        <div className="panel stack">
          {sid && d.shows.some((s) => s.id === sid) && <ScreeningInfo show={sid} />}
          <p>
            {tr(
              valid
                ? 'The simulated payment was declined. Your selection is still held.'
                : 'The reservation has been released. No payment was taken.',
            )}
          </p>
          {valid && <Countdown end={h.expires} />}
          <a className="btn primary" href={'#' + (valid ? 'checkout/' + id + '?show=' + sid : retry)}>
            {tr(valid ? 'Retry payment' : 'Choose seats')}
          </a>
        </div>
      </Page>
    )
  async function pay() {
    try {
      const res = await act<{ id?: string }>('payments', { id, outcome }, true)
      go(
        res?.id
          ? 'confirmed/' + res.id
          : 'failed/' + id + '?show=' + sid + (outcome === 'Cancel' ? '&cancel=1' : ''),
      )
    } catch (e) {
      try {
        const fresh = await refresh()
        const order = fresh.orders.find((b) => b.hold === id)
        if (order) go('confirmed/' + order.id)
        else toast(message(e))
      } catch {
        uncertain(true)
      }
    }
  }
  const checkout = path === 'checkout'
  return (
    <Page
      title={checkout ? 'Simulated checkout' : 'Review booking'}
      narrow
      eyebrow={tr('VELORA tickets')}
      actions={<Countdown end={h.expires} />}
    >
      <Steps at={checkout ? 2 : 1} />
      <div className="panel stack receipt">
        <ScreeningInfo show={h.show} />
        <Summary q={h} />
        {checkout ? (
          <>
            <Field label={tr('Simulated payment outcome')}>
              <select value={outcome} onChange={(e) => scenario(e.target.value)}>
                <option>{tr('Success')}</option>
                <option>{tr('Decline')}</option>
                <option>{tr('Cancel')}</option>
              </select>
            </Field>
            <p>{tr('Demo only. No card information is collected and no money changes hands.')}</p>
            {unknown ? (
              <button
                className="btn primary"
                onClick={() =>
                  refresh()
                    .then(() => uncertain(false))
                    .catch(() => toast('Still offline. Reconnect to check your booking.'))
                }
              >
                {tr('Check payment status')}
              </button>
            ) : (
              <button className="btn primary" disabled={busy} onClick={pay}>
                {tr(
                  busy
                    ? 'Checking…'
                    : outcome === 'Cancel'
                      ? 'Cancel payment'
                      : 'Simulate payment · ' + money(h.total),
                )}
              </button>
            )}
            <a className="link" href={'#review/' + id + '?show=' + sid}>
              {tr('Back to review')}
            </a>
          </>
        ) : (
          <>
            <a className="btn primary" href={'#checkout/' + id + '?show=' + sid}>
              {tr('Continue to checkout')} <ArrowRight />
            </a>
            <button
              className="link"
              disabled={busy}
              onClick={async () => {
                if (
                  confirm(tr('Release these seats and return to the map?')) &&
                  (await act('holds/release', { id }))
                )
                  go(retry)
              }}
            >
              {tr('Release and change seats')}
            </button>
          </>
        )}
      </div>
    </Page>
  )
}
function TicketView({ booking: b }: { booking: Booking }) {
  const tr = useText()

  const { d, path, act, now, toast, busy, refresh } = useApp()
  const [qr, render] = useState('')
  const s = d.shows.find((s) => s.id === b.show)!
  const { movie: m, hall, venue } = context(d, s)
  const state = status(b, s, now),
    active = state === 'Active'
  useEffect(() => {
    if (active)
      import('qrcode')
        .then(({ default: qrCode }) =>
          qrCode.toDataURL(b.id, { width: 360, margin: 4, errorCorrectionLevel: 'M' }),
        )
        .then(render)
        .catch(() => toast('QR unavailable. Use the reference at the entrance.'))
  }, [active, b.id])
  const name = tr(venue.name + ' · ' + hall.name)
  function calendar() {
    const stamp = (n: number) => new Date(n).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
    const escape = (s: string) => s.replace(/[\\,;]/g, (k) => '\\' + k).replace(/[\r\n]+/g, ' ')
    const file = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//VELORA//Cinema//EN',
      'BEGIN:VEVENT',
      'UID:' + b.id + '@velora.test',
      'DTSTAMP:' + stamp(now),
      'DTSTART:' + stamp(s.start),
      'DTEND:' + stamp(s.end),
      'SUMMARY:' + escape(m.title),
      'LOCATION:' + escape(name),
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([file], { type: 'text/calendar' }))
    a.download = b.id + '.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  async function pdf() {
    try {
      const { jsPDF } = await import('jspdf')
      const doc = new jsPDF({ unit: 'mm', format: [110, 210] })
      doc.setFillColor(14, 16, 22)
      doc.rect(0, 0, 110, 210, 'F')
      doc.setTextColor(245, 199, 107)
      doc.setFontSize(15)
      doc.text('VELORA    /    CinemaPass', 9, 15)
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(18)
      doc.text(doc.splitTextToSize(m.title, 90).slice(0, 2), 9, 31)
      doc.setFontSize(11)
      const lines = [
        name,
        tr(dateLabel(s.start, true)) + '    ' + clock(s.start) + '    ' + s.format,
        b.seats.join('  '),
        [...new Set(b.lines.map((l) => tr(l.label)))].join(' / '),
        tr(money(b.total)),
      ]
      const localized = document.documentElement.lang !== 'en'
      async function renderLines(rows: string[], y: number) {
        // Let the browser shape joined glyphs before adding the text to the PDF.
        await document.fonts.ready
        const canvas = document.createElement('canvas')
        canvas.width = 1100
        canvas.height = rows.length * 84
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = '#0e1016'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = 'white'
        ctx.font = '42px ' + getComputedStyle(document.body).fontFamily
        rows.forEach((row, i) => ctx.fillText(row, 4, i * 84 + 56, 1080))
        doc.addImage(canvas.toDataURL(), 'PNG', 9, y, 92, (canvas.height / 1100) * 92)
      }
      if (localized) await renderLines(lines, 48)
      else doc.text(lines, 9, 51, { lineHeightFactor: 1.65 })
      doc.addImage(qr, 'PNG', 21, 90, 68, 68)
      doc.setFont('courier', 'bold')
      doc.setFontSize(14)
      doc.text(b.id, 55, 167, { align: 'center' })
      doc.setFontSize(10)
      if (localized) await renderLines([tr('DEMO PASS /') + ' ' + tr(state)], 176)
      else doc.text('DEMO PASS  /  ' + state.toUpperCase(), 55, 182, { align: 'center' })
      doc.save(b.id + '.pdf')
    } catch {
      toast('Download failed. Use Print to save your ticket.')
    }
  }
  const [equal, equally] = useState(true)
  const shares = equal ? splitCost(b.total, b.seats.length) : b.lines.map((line) => line.price)
  const info = [
    m.title,
    tr(name),
    tr(dateLabel(s.start, true)) + ' · ' + clock(s.start) + ' – ' + tr(finish(s)),
    ...shares.map(
      (amount, i) =>
        (equal ? tr('Guest') + ' ' + (i + 1) : tr(b.lines[i].label)) + ' · ' + tr(money(amount)),
    ),
    tr('Total') + ' · ' + tr(money(b.total)),
  ]
  let itinerary = ''
  try {
    const saved = JSON.parse(sessionStorage.getItem('velora-pair') || 'null')
    if (saved?.shows?.includes(s.id) && saved.path.startsWith('double?')) itinerary = saved.path
  } catch {}
  const confirmed = path !== 'order' && path !== 'pass'
  return (
    <Page
      title={confirmed ? 'Booking confirmed' : path === 'order' ? 'Booking details' : 'CinemaPass'}
      narrow
      eyebrow={confirmed ? 'Simulated payment successful' : 'VELORA tickets'}
      actions={confirmed ? <CheckCircle2 className="gold" size={34} /> : null}
    >
      <div className="panel pass stack">
        <img src={previewArt(m)} alt="" className="pass-art" />
        <div className="between">
          <b className="gold">VELORA / CinemaPass</b>
          <span className="tag">{tr(state)}</span>
        </div>
        <ScreeningInfo show={s.id} />
        <b>{tr(b.seats.join(' · '))}</b>
        <small>
          {tr([...new Set(b.lines.map((l) => l.label))].join(' · '))} · {tr(money(b.total))}
        </small>
        <div className="code stack">
          {active && qr && <img src={qr} alt={tr('Ticket QR for ' + b.id)} />}
          <strong className="mono">{b.id}</strong>
          {active && (
            <small>
              {s.start > now ? (
                <>
                  {tr('Starts in')} <Countdown long end={s.start} />
                </>
              ) : (
                tr('Screening in progress')
              )}
            </small>
          )}
        </div>
      </div>
      <div className="row wraprow">
        {confirmed && (
          <a className="btn primary" href={'#pass/' + b.id}>
            <Ticket />
            {tr('Open ticket')}
          </a>
        )}
        {active && (
          <>
            <button className={'btn ' + (!confirmed ? 'primary' : '')} onClick={pdf} disabled={!qr}>
              <Download />
              {tr('Download PDF')}
            </button>
            <button className="btn" onClick={() => print()}>
              <Printer />
              {tr('Print')}
            </button>
            <button className="btn" onClick={calendar}>
              <CalendarPlus />
              {tr('Calendar')}
            </button>
          </>
        )}
      </div>
      {itinerary && (
        <a className="link" href={'#' + itinerary}>
          {tr('Back to double feature')} →
        </a>
      )}
      {active && b.seats.length > 1 && (
        <details className="panel costs">
          <summary>{tr('Split the cost')}</summary>
          <div className="stack">
            <div className="row tabs">
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  className={v === equal ? 'selected' : ''}
                  aria-pressed={v === equal}
                  onClick={() => equally(v)}
                >
                  {tr(v ? 'Equal shares' : 'By ticket')}
                </button>
              ))}
            </div>
            {shares.map((amount, i) => (
              <div className="between cost-share" key={i}>
                <span>
                  {equal
                    ? tr('Guest') + ' ' + (i + 1)
                    : b.lines[i].seats.join(' + ') + ' · ' + tr(b.lines[i].label)}
                </span>
                <b>{tr(money(amount))}</b>
              </div>
            ))}
            <div className="between">
              <b>{tr('Total')}</b>
              <strong className="gold">{tr(money(b.total))}</strong>
            </div>
            <small>
              {tr(
                'For planning only. The copy omits seat numbers, the booking reference and the QR code. No money is requested.',
              )}
            </small>
            <button
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(info.join('\n'))
                  toast('Cost breakdown copied')
                } catch {
                  window.prompt(tr('Copy breakdown'), info.join('\n'))
                }
              }}
            >
              <Copy size={17} />
              {tr('Copy breakdown')}
            </button>
          </div>
        </details>
      )}
      {active && (
        <details className="panel">
          <summary>{tr('Offline CinemaPass')}</summary>
          <p>
            {tr(
              'Save this pass only on a personal device. Anyone using this browser can see it offline. Sign out here to clear saved passes. Staff still verify admission online.',
            )}
          </p>
          <div className="row wraprow">
            <button
              className="btn"
              disabled={!qr}
              onClick={async () => {
                try {
                  await keepPass(refresh, b, qr)
                  toast('Saved on this device. Bookmark the offline wallet.')
                } catch {
                  toast('Offline storage unavailable. Download the PDF instead.')
                }
              }}
            >
              {tr('Save offline')}
            </button>
            <a className="link" href="/wallet/pass.html">
              {tr('Open offline wallet')}
            </a>
          </div>
        </details>
      )}
      {path === 'order' ? (
        <div className="panel stack">
          <Summary q={b} />
          <div className="row wraprow">
            <a className="btn" href={'#pass/' + b.id}>
              {tr('Open ticket')}
            </a>
            <a className="btn" href={'#showtimes/' + m.id}>
              {tr('Book again')}
            </a>
          </div>
          {active && s.start > now && (
            <button
              className="link danger"
              disabled={busy}
              onClick={async () => {
                if (
                  confirm(
                    formatMessage(
                      tr(
                        'Cancel {title} for {seats} · {total} · {reference}? This releases the seats.',
                      ),
                      {
                        title: m.title,
                        seats: b.seats.join(', '),
                        total: tr(money(b.total)),
                        reference: b.id,
                      },
                    ),
                  ) &&
                  (await act('bookings/cancel', { id: b.id }))
                )
                  toast('Booking cancelled.')
              }}
            >
              {tr('Cancel booking')}
            </button>
          )}
          {!!b.used && (
            <Select
              label={tr('Your rating')}
              value={String(b.rating || '')}
              all={tr('Rate this film')}
              options={range(5).map((i) => [String(i + 1), '★'.repeat(i + 1)])}
              on={(v) => {
                if (v) act('bookings/rate', { id: b.id, rating: +v })
              }}
            />
          )}
        </div>
      ) : (
        <a className="link" href={'#order/' + b.id}>
          {tr('Manage booking')}
        </a>
      )}
      <a className="link" href="#tickets">
        {tr('All tickets')}
      </a>
    </Page>
  )
}
