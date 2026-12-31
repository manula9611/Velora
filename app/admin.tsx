'use client'
import { Marquee, Recovery } from './states'
import { formatMessage, useText } from './i18n'
import { useEffect, useRef, useState } from 'react'
import { hallSlot } from '../lib/planning'
import {
  LayoutDashboard,
  Clapperboard,
  MapPin,
  Armchair,
  CalendarDays,
  Tags,
  Ticket,
  Users,
  ChartColumn,
  History,
  Camera,
  Download,
  Plus,
  ScanLine,
} from 'lucide-react'
import { api, useApp, Page, Empty, Select, Field, go, poster, schedule, message } from './shared'
import {
  basePrices,
  Booking,
  clock,
  context,
  dateKey,
  dateLabel,
  day,
  Hall,
  label,
  localDate,
  minute,
  money,
  Prices,
  range,
  Screening,
  StaffData,
  status,
  Tier,
  tier,
  tiers,
  Venue,
} from '../lib/model'
import { Bars, counts } from './personal'
const tabs: Record<string, string> = {
  overview: 'Overview',
  movies: 'Movies',
  cinemas: 'Cinemas',
  halls: 'Halls & seats',
  showtimes: 'Showtimes',
  prices: 'Prices',
  bookings: 'Bookings',
  users: 'Users',
  verify: 'Verify tickets',
  reports: 'Reports',
  logs: 'Activity',
}
const sectionIcons: Record<string, typeof Camera> = {
  overview: LayoutDashboard,
  movies: Clapperboard,
  cinemas: MapPin,
  halls: Armchair,
  showtimes: CalendarDays,
  prices: Tags,
  bookings: Ticket,
  users: Users,
  verify: ScanLine,
  reports: ChartColumn,
  logs: History,
}
export function Admin() {
  const tr = useText()

  const { d, id } = useApp()
  const [data, set] = useState<StaffData>(),
    [error, fail] = useState('')
  const page = Object.hasOwn(tabs, id) ? id : 'overview'
  useEffect(() => {
    if (!d.user?.admin) return
    let live = true
    api<StaffData>('admin/overview')
      .then((r) => {
        if (live) {
          set(r)
          fail('')
        }
      })
      .catch((e) => {
        if (live) fail(message(e))
      })
    return () => {
      live = false
    }
  }, [d])
  if (id && !Object.hasOwn(tabs, id)) return <Recovery />
  if (!d.user?.admin)
    return (
      <Page title={tr('Staff access required')}>
        <Empty>{tr('Sign in with a cinema administrator account.')}</Empty>
      </Page>
    )
  return (
    <Page
      eyebrow={tr('Cinema admin · Simulated data')}
      title={tr(tabs[page])}
      actions={
        page !== 'verify' && (
          <a className="btn primary" href="#admin/verify">
            <ScanLine />
            {tr('Verify ticket')}
          </a>
        )
      }
    >
      <div className="admin-grid">
        <nav className="stack subnav" aria-label={tr('Staff workspace')}>
          {Object.entries(tabs).map(([k, name]) => {
            const Icon = sectionIcons[k]
            return (
              <a key={k} className={page === k ? 'active' : ''} href={'#admin/' + k}>
                <Icon size={18} />
                {tr(name)}
              </a>
            )
          })}
        </nav>
        <div className="stack admin-content">
          {error ? (
            <p className="error">{tr(error)}</p>
          ) : !data ? (
            <Marquee />
          ) : page === 'movies' ? (
            <MovieEditor />
          ) : page === 'cinemas' ? (
            <Cinemas />
          ) : page === 'halls' ? (
            <Rooms />
          ) : page === 'showtimes' || page === 'prices' ? (
            <Programme data={data} />
          ) : page === 'verify' ? (
            <Verification />
          ) : ['overview', 'reports'].includes(page) ? (
            <Reports data={data} />
          ) : (
            <Directory data={data} />
          )}
        </div>
      </div>
    </Page>
  )
}
function MovieEditor() {
  const tr = useText()

  const { d, act, busy, toast, query } = useApp()
  const [q, set] = useState(''),
    [genre, change] = useState('')
  const edit = query.get('edit')
  const m = d.movies.find((m) => m.id === edit)
  const [art, choose] = useState(m?.art ?? 0)
  const [posterId, setPoster] = useState(m?.posterId),
    [backdropId, setBackdrop] = useState(m?.backdropId)
  async function upload(file: File | undefined, save: (id: string) => void) {
    if (!file) return
    if (file.size > 2097152) {
      toast('The maximum size is 2 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = async () => {
      const id = await act<string>('admin/artwork', {
        mime: file.type,
        content: String(reader.result).split(',')[1],
      })
      if (id) {
        save(id)
        toast('Artwork uploaded')
      }
    }
    reader.onerror = () => toast('Could not read that image.')
    reader.readAsDataURL(file)
  }
  if (edit)
    return (
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const data = Object.fromEntries(new FormData(e.currentTarget))
          const status = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
          const id = await act<string>('admin/movies', {
            ...data,
            id: m?.id,
            runtime: Number(data.runtime),
            art,
            status,
            posterId,
            backdropId,
          })
          if (id) {
            toast('Movie saved')
            go('admin/movies')
          }
        }}
      >
        <h2>{tr(m ? 'Edit movie' : 'Add movie')}</h2>
        <div className="fields">
          <label>
            {tr('Title')}
            <input required name="title" defaultValue={m?.title} maxLength={80} />
          </label>
          <label>
            {tr('Genre')}
            <select name="genre" defaultValue={m?.genre}>
              {d.genres.map((g) => (
                <option key={g} value={g}>
                  {tr(g)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr('Runtime (min)')}
            <input
              type="number"
              name="runtime"
              required
              defaultValue={m?.runtime || 110}
              min={1}
              max={360}
            />
          </label>
          <label>
            {tr('Rating')}
            <input required name="rating" defaultValue={m?.rating || 'PG'} />
          </label>
          <label>
            {tr('Language')}
            <input required name="language" defaultValue={m?.language || 'English'} />
          </label>
          <label>
            {tr('Subtitles')}
            <input required name="subtitles" defaultValue={m?.subtitles || 'Sinhala'} />
          </label>
          <label>
            {tr('Release date')}
            <input type="date" required name="release" defaultValue={m?.release || dateKey(d.now)} />
          </label>
          <label>
            {tr('Director')}
            <input required name="director" defaultValue={m?.director} />
          </label>
          <label>
            {tr('Cast')}
            <input required name="cast" defaultValue={m?.cast} />
          </label>
        </div>
        <label>
          {tr('Synopsis')}
          <textarea name="synopsis" required defaultValue={m?.synopsis} maxLength={1600} />
        </label>
        <label>
          {tr('Artwork credits')}
          <input required name="credits" defaultValue={m?.credits || 'VELORA original demo artwork'} />
        </label>
        <div className="fields">
          <Field label={tr('Poster · up to 2 MB')}>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => upload(e.target.files?.[0], setPoster)}
            />
          </Field>
          <Field label={tr('Backdrop · up to 2 MB')}>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => upload(e.target.files?.[0], setBackdrop)}
            />
          </Field>
        </div>
        <div className="row wraprow">
          {[posterId, backdropId].map(
            (key, i) =>
              key && (
                <img
                  key={i}
                  src={'/api/artwork/' + key}
                  style={{ height: 110, maxWidth: '100%', objectFit: 'contain' }}
                  alt={i ? 'Backdrop preview' : 'Poster preview'}
                />
              ),
          )}
        </div>
        <small>
          {tr(
            'Use artwork you have permission to share. Uploads are public. Choosing a demo poster replaces both uploads on this movie.',
          )}
        </small>
        <details>
          <summary>{tr('Choose demo artwork')}</summary>
          <div className="art-options">
            {range(24).map((i) => (
              <button
                type="button"
                className={art === i ? 'active' : ''}
                onClick={() => {
                  choose(i)
                  setPoster(undefined)
                  setBackdrop(undefined)
                }}
                key={i}
              >
                <img src={'/art/film-' + i + '.webp'} alt={tr('Artwork ' + (i + 1))} />
              </button>
            ))}
          </div>
        </details>
        <div className="row wraprow">
          <button className="btn primary" disabled={busy} value="showing">
            {tr('Publish movie')}
          </button>
          <button className="btn" value="soon">
            {tr('Coming soon')}
          </button>
          <button className="btn" value="draft">
            {tr('Save draft')}
          </button>
          <a className="link" href="#admin/movies">
            {tr('Cancel')}
          </a>
        </div>
      </form>
    )
  return (
    <>
      <div className="row wraprow">
        <input
          className="grow"
          placeholder={tr('Search movies')}
          type="search"
          aria-label={tr('Search movies')}
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <a className="btn primary" href="#admin/movies?edit=new">
          <Plus />
          {tr('Add movie')}
        </a>
      </div>
      <details className="panel">
        <summary>{tr('Manage genres')}</summary>
        <div className="stack">
          <div className="row">
            <input
              aria-label={tr('New genre')}
              value={genre}
              onChange={(e) => change(e.target.value)}
              placeholder={tr('New genre')}
            />
            <button
              className="btn"
              onClick={async () => {
                if (await act('admin/genres', { name: genre })) change('')
              }}
            >
              {tr('Add')}
            </button>
          </div>
          <div className="row wraprow">
            {d.genres.map((g) => (
              <button
                className="chip"
                key={g}
                onClick={() => {
                  if (confirm(tr('Remove ' + g + '?'))) act('admin/genres', { name: g, remove: true })
                }}
              >
                {tr(g)} ×
              </button>
            ))}
          </div>
        </div>
      </details>
      {d.movies
        .filter((m) => m.title.toLowerCase().includes(q.toLowerCase()))
        .map((m) => (
          <div className="between panel wraprow" key={m.id}>
            <a className="row film-summary" href={'#film/' + m.id}>
              <img src={poster(m)} alt="" />
              <div>
                <h3>{m.title}</h3>
                <small>
                  {tr(m.status)} ·{' '}
                  {m.runtime ? (
                    <>
                      {m.runtime} {tr('min ·')}
                    </>
                  ) : (
                    <>{tr('TBC')} ·</>
                  )}{' '}
                  {schedule(d).filter((s) => s.movie === m.id).length} {tr('upcoming')}
                </small>
              </div>
            </a>
            <div className="row wraprow">
              <a className="btn" href={'#admin/movies?edit=' + m.id}>
                {tr('Edit')}
              </a>
              {m.runtime > 0 && (
                <a className="link" href={'#admin/showtimes?movie=' + m.id}>
                  {tr('Schedule')}
                </a>
              )}
              {m.status !== 'archived' && (
                <button
                  className="link danger"
                  onClick={() => {
                    if (confirm(tr('Archive ' + m.title + '?')))
                      act('admin/movies', { ...m, status: 'archived' })
                  }}
                >
                  {tr('Archive')}
                </button>
              )}
            </div>
          </div>
        ))}
    </>
  )
}
function Cinemas() {
  const tr = useText()

  const { d, act } = useApp()
  const [editing, set] = useState<Venue>()
  return (
    <>
      <button
        className="btn"
        onClick={() => set({ id: '', name: '', address: '', amenities: '', open: true })}
      >
        {tr('Add cinema')}
      </button>
      {editing && (
        <form
          className="stack panel"
          key={editing.id}
          onSubmit={async (e) => {
            e.preventDefault()
            const p = new FormData(e.currentTarget)
            if (
              await act('admin/cinemas', {
                id: editing.id,
                ...Object.fromEntries(p),
                open: p.has('open'),
              })
            )
              set(undefined)
          }}
        >
          {(['name', 'address', 'amenities'] as const).map((k) => (
            <label key={k}>
              {tr(k[0].toUpperCase() + k.slice(1))}
              <input name={k} required defaultValue={editing[k]} />
            </label>
          ))}
          <label className="row check">
            <input name="open" type="checkbox" defaultChecked={editing.open} />
            {tr('Open for bookings')}
          </label>
          <button className="btn primary">{tr('Save cinema')}</button>
        </form>
      )}
      {d.venues.map((v) => (
        <div className="panel stack" key={v.id}>
          <h3>
            {tr(v.name)} · {tr(v.open ? 'Open' : 'Closed')}
          </h3>
          <p>
            {v.address} · {tr(v.amenities)}
          </p>
          <small>
            {schedule(d).filter((s) => context(d, s).venue.id === v.id).length}{' '}
            {tr('upcoming screenings')}
          </small>
          <div className="row">
            <button
              className="btn"
              onClick={() => {
                set(v)
                scrollTo(0, 0)
              }}
            >
              {tr('Edit')}
            </button>
            <a className="link" href={'#admin/halls?venue=' + v.id}>
              {tr('Manage halls')}
            </a>
          </div>
        </div>
      ))}
    </>
  )
}
function Rooms() {
  const tr = useText()

  const { d, query, act, toast } = useApp()
  const [venue, pick] = useState(query.get('venue') || d.venues[0].id)
  const rooms = d.halls.filter((h) => h.venue === venue)
  const blank: Hall = { id: '', name: '', venue, aisles: [6], cols: 12, rows: 9, custom: {} }
  const [h, set] = useState(rooms[0] || blank),
    [category, apply] = useState<Tier>('Standard')
  const locked = d.shows.some((s) => s.hall === h.id)
  return (
    <>
      <div className="fields">
        <Select
          label={tr('Cinema')}
          options={d.venues.map((v) => [v.id, v.name])}
          value={venue}
          on={(v) => {
            pick(v)
            set(d.halls.find((h) => h.venue === v) || { ...blank, venue: v })
          }}
        />
        <Select
          label={tr('Layout')}
          options={rooms.map((h) => [h.id, h.name])}
          all={tr('New hall')}
          value={h.id}
          on={(id) => set(rooms.find((h) => h.id === id) || blank)}
        />
      </div>
      <div className="panel stack">
        {locked && (
          <small>
            {tr(
              'Locked for existing shows. Change the name and save a new version to use for future screenings.',
            )}
          </small>
        )}
        <div className="fields">
          <Field label={tr('Hall name')}>
            <input value={h.name} onChange={(e) => set({ ...h, name: e.target.value })} />
          </Field>
          <Select
            label={tr('Rows')}
            options={range(11).map((i) => String(i + 6))}
            value={String(h.rows)}
            on={(v) => set({ ...h, rows: +v, custom: {} })}
          />
          <Select
            label={tr('Seats per row')}
            options={range(15).map((i) => String(i + 6))}
            value={String(h.cols)}
            on={(v) => set({ ...h, cols: +v, custom: {}, aisles: [Math.floor(+v / 2)] })}
          />
          <Field label={tr('Aisles after (comma-separated)')}>
            <input
              key={h.id + h.cols}
              defaultValue={h.aisles.join(',')}
              onChange={(e) => set({ ...h, aisles: e.target.value.split(',').map(Number) })}
            />
          </Field>
        </div>
        <Select
          label={tr('Choose a category, then select seats')}
          options={[...tiers]}
          value={category}
          on={(v) => apply(v as Tier)}
        />
        <div className="map-scroll">
          <div className="seat-map">
            {range(h.rows).map((r) => (
              <div className="seat-row" key={r}>
                <b>{String.fromCharCode(65 + r)}</b>
                {range(h.cols).map((c) => {
                  const key = label(r, c + 1)
                  return (
                    <div className={h.aisles.includes(c) ? 'aisle' : ''} key={key}>
                      <button
                        className={'seat ' + tier(h, key)}
                        title={tr(key + ' · ' + tier(h, key))}
                        onClick={() => set({ ...h, custom: { ...h.custom, [key]: category } })}
                      >
                        {key}
                      </button>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="row wraprow">
          {tiers.map((k) => (
            <span className={'tier ' + k} key={k}>
              {tr(k)}
            </span>
          ))}
        </div>
        <button
          className="btn primary"
          onClick={async () => {
            if (await act('admin/halls', { ...h, id: locked ? '' : h.id })) {
              toast('Layout saved')
              set(blank)
            }
          }}
        >
          {tr(locked ? 'Save new version' : 'Save hall')}
        </button>
      </div>
    </>
  )
}
function PriceFields({ p, set }: { p: Prices; set: (v: Prices) => void }) {
  const tr = useText()

  return (
    <>
      <div className="fields">
        {(Object.keys(p) as (keyof Prices)[]).map((k) => (
          <Field label={tr(k + (k === 'Couple' ? ' pair' : '') + ' · LKR')} key={k}>
            <input
              type="number"
              min={1}
              required
              value={p[k] || ''}
              onChange={(e) => set({ ...p, [k]: +e.target.value })}
            />
          </Field>
        ))}
      </div>
      <small>
        {tr('2 adults + 1 child ·')} {tr(money(p.Standard * 2 + p.Child))}
      </small>
    </>
  )
}
function Programme({ data }: { data: StaffData }) {
  const tr = useText()

  const { d, id, query, act, busy, toast } = useApp()
  const price = id === 'prices'
  const films = d.movies.filter((m) => m.status === 'showing' && m.runtime > 0)
  const [date, setDate] = useState(query.get('date') || dateKey(d.now + day)),
    [hall, setHall] = useState(query.get('hall') || ''),
    [mid, setMovie] = useState(query.get('movie') || films[0]?.id)
  const [p, set] = useState<Prices>(basePrices),
    [focus, select] = useState('')
  const [time, startAt] = useState('18:30'),
    [trailers, setTrailers] = useState('15'),
    [clean, setClean] = useState('10')
  const shows = schedule(d).filter((s) => dateKey(s.start) === date && (!hall || hall === s.hall))
  const m = films.find((f) => f.id === mid)
  const start = localDate(date, time)
  const end = start + ((m?.runtime || 0) + Number(trailers)) * minute
  const ready = end + Number(clean) * minute
  const slot =
    hall && m && Number.isFinite(start) && trailers && clean
      ? hallSlot(d.shows, hall, start, (ready - start) / minute)
      : null
  return (
    <>
      <div className="fields">
        <Field label={tr('Screening date')}>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              select('')
            }}
          />
        </Field>
        <Select
          label={tr('Cinema & hall')}
          all={tr('All halls')}
          value={hall}
          on={(v) => {
            setHall(v)
            select('')
          }}
          options={d.halls.map((h) => [
            h.id,
            d.venues.find((v) => v.id === h.venue)?.name + ' · ' + h.name,
          ])}
        />
      </div>
      {!price && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!hall) {
              toast('Choose a specific hall first.')
              return
            }
            const f = Object.fromEntries(new FormData(e.currentTarget))
            const id = await act<string>('admin/showtimes', {
              ...f,
              start: localDate(date, String(f.time)),
              hall,
              movie: mid,
              trailers: +f.trailers,
              turnaround: +f.turnaround,
              prices: p,
            })
            if (id) toast('Showtime published')
          }}
        >
          <h3>{tr('New screening')}</h3>
          <div className="fields">
            <Select
              label={tr('Film')}
              options={films.map((m) => [m.id, m.title])}
              value={mid}
              on={setMovie}
            />
            <label>
              {tr('Start (Sri Lanka)')}
              <input
                name="time"
                type="time"
                required
                value={time}
                onChange={(e) => startAt(e.target.value)}
              />
            </label>
            <label>
              {tr('Language')}
              <input key={mid} required name="language" defaultValue={m?.language} />
            </label>
            <label>
              {tr('Format')}
              <select name="format">
                <option>2D</option>
                <option>3D</option>
                <option>Dolby Atmos</option>
              </select>
            </label>
            <label>
              {tr('Trailers (min)')}
              <input
                name="trailers"
                type="number"
                min={0}
                max={60}
                value={trailers}
                onChange={(e) => setTrailers(e.target.value)}
                required
              />
            </label>
            <label>
              {tr('Turnaround (min)')}
              <input
                name="turnaround"
                type="number"
                min={0}
                max={90}
                value={clean}
                onChange={(e) => setClean(e.target.value)}
                required
              />
            </label>
          </div>
          {slot && m && (
            <section className="slot stack" aria-live="polite">
              <div className="between wraprow">
                <b>
                  {m.title} · {tr(time)} – {tr(clock(end))}
                </b>
                <b>
                  {tr('Hall free')} {tr(dateKey(ready) !== date ? dateLabel(ready) : '')}{' '}
                  {tr(clock(ready))}
                </b>
              </div>
              <div className="timeline" aria-hidden="true">
                {[+trailers, m.runtime, +clean].map((v, n) => (
                  <span key={n} style={{ flex: v }} />
                ))}
              </div>
              <small>
                {tr('Trailers')} {tr(trailers)} {tr('min · Film')} {m.runtime} {tr('min · Cleaning')}{' '}
                {tr(clean)} {tr('min')}
              </small>
              {slot.conflicts.length > 0 ? (
                <>
                  <p className="error">
                    {tr('Overlaps')}{' '}
                    {tr(
                      slot.conflicts
                        .map(
                          (s) =>
                            context(d, s).movie.title +
                            ' (' +
                            clock(s.start) +
                            ' – ' +
                            clock(s.end) +
                            ')',
                        )
                        .join(', '),
                    )}
                  </p>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setDate(dateKey(slot.free))
                      startAt(clock(slot.free))
                      select('')
                    }}
                  >
                    {tr('Use next opening ·')} {tr(dateLabel(slot.free))} {tr('at')}{' '}
                    {tr(clock(slot.free))}
                  </button>
                </>
              ) : (
                <b className="clear-slot">{tr('No hall conflicts')}</b>
              )}
            </section>
          )}
          <details>
            <summary>
              {tr('Price book · Standard')} {tr(money(p.Standard))}
            </summary>
            <PriceFields p={p} set={set} />
          </details>
          <button className="btn primary" disabled={busy || !!slot?.conflicts.length}>
            {tr('Publish screening')}
          </button>
        </form>
      )}
      <h3>
        {shows.length} {tr('upcoming screenings')}
      </h3>
      {shows.map((s) => {
        const { movie, hall, venue } = context(d, s)
        const count = data.orders.filter((o) => o.show === s.id && !o.cancelled).length
        return (
          <div className="panel stack" key={s.id}>
            <div className="between wraprow">
              <div>
                <h3>
                  {tr(clock(s.start))} · {movie.title}
                </h3>
                <small>
                  {tr(venue.name)} · {tr(hall.name)} · {s.format} · {tr(money(s.prices.Standard))} ·{' '}
                  {count} {tr('bookings')}
                </small>
              </div>
              {price ? (
                <button
                  className="btn"
                  onClick={() => {
                    select(s.id)
                    set(s.prices)
                  }}
                >
                  {tr('Edit prices')}
                </button>
              ) : (
                <div className="row">
                  <a className="link" href={'#seats/' + s.id}>
                    {tr('View')}
                  </a>
                  <button
                    className="link danger"
                    onClick={() => {
                      if (
                        confirm(
                          formatMessage(
                            tr('Cancel {title} at {time} and invalidate {count} booking(s)?'),
                            { title: movie.title, time: clock(s.start), count },
                          ),
                        )
                      )
                        act('admin/showtimes/cancel', { id: s.id, count })
                    }}
                  >
                    {tr('Cancel show')}
                  </button>
                </div>
              )}
            </div>
            {focus === s.id && (
              <>
                <PriceFields p={p} set={set} />
                <button
                  className="btn primary"
                  onClick={async () => {
                    if (await act('admin/prices', { id: s.id, prices: p })) select('')
                  }}
                >
                  {tr('Save prices')}
                </button>
              </>
            )}
          </div>
        )
      })}
    </>
  )
}
function Verification() {
  const tr = useText()

  const { act, busy, query } = useApp()
  const [key, set] = useState(query.get('ref') || ''),
    [res, result] = useState<{ state: string; b?: Booking }>(),
    [error, fail] = useState(''),
    [camera, scan] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const reference = useRef<HTMLInputElement>(null)
  async function verify(id: string, admit = false) {
    result(undefined)
    fail('')
    try {
      result(await act('admin/verify', { id, admit }, true))
    } catch (e) {
      fail('Unverified. ' + message(e))
    }
  }
  useEffect(() => {
    if (!camera) return
    let stream: MediaStream | undefined,
      timer: ReturnType<typeof setInterval>,
      live = true
    async function start() {
      const qr = (await import('jsqr')).default
      if (!live) return
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      })
      if (!live) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const el = video.current!
      el.srcObject = stream
      await el.play()
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d', { willReadFrequently: true })!
      if (!live) return
      timer = setInterval(() => {
        if (!el.videoWidth) return
        const scale = Math.min(1, 1024 / Math.max(el.videoWidth, el.videoHeight))
        const width = Math.round(el.videoWidth * scale),
          height = Math.round(el.videoHeight * scale)
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width
          canvas.height = height
        }
        ctx.drawImage(el, 0, 0, width, height)
        const code = qr(
          ctx.getImageData(0, 0, canvas.width, canvas.height).data,
          canvas.width,
          canvas.height,
        )
        if (code) {
          clearInterval(timer)
          scan(false)
          set(code.data)
          verify(code.data)
        }
      }, 350)
    }
    // A phone can be locked or switched to another app while permission is pending.
    function stop() {
      live = false
      clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
    function onVisibilityChange() {
      if (document.hidden) {
        stop()
        scan(false)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    start().catch(() => {
      if (live) {
        fail('Camera unavailable. Enter a reference instead.')
        scan(false)
        reference.current?.focus()
      }
    })
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      stop()
    }
  }, [camera])
  return (
    <div className="panel stack">
      <h2>{tr('Check CinemaPass')}</h2>
      <button
        className="btn"
        disabled={busy}
        onClick={() => {
          if (!camera) {
            if (res) set('')
            result(undefined)
            fail('')
          }
          scan(!camera)
        }}
      >
        <Camera />
        {tr(camera ? 'Stop camera' : 'Scan QR code')}
      </button>
      {camera && <video ref={video} muted playsInline />}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          scan(false)
          verify(key)
        }}
      >
        <Field label={tr('Ticket reference')}>
          <input
            ref={reference}
            required
            value={key}
            placeholder={tr('VL-…')}
            onChange={(e) => {
              result(undefined)
              set(e.target.value)
            }}
          />
        </Field>
        <button className="btn primary" disabled={busy}>
          {tr('Verify reference')}
        </button>
      </form>
      <div role="status" className="stack">
        {error && <p className="error">{tr(error)}</p>}
        {res && (
          <>
            <h2 className="gold">{tr(res.state)}</h2>
            {res.b && <BookingRow b={res.b} />}
            {res.state === 'Active' && (
              <button className="btn primary" onClick={() => verify(res.b!.id, true)} disabled={busy}>
                {tr('Confirm check-in')}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
function BookingRow({ b }: { b: Booking }) {
  const tr = useText()

  const { d } = useApp()
  const s = d.shows.find((s) => s.id === b.show)!
  const { movie, hall, venue } = context(d, s)
  return (
    <div>
      <b>
        {movie.title} · {tr(venue.name)} · {tr(hall.name)}
      </b>
      <small>
        {tr(dateLabel(s.start))} · {tr(clock(s.start))} · {tr(money(b.total))}
      </small>
      <p>{tr(b.seats.join(', '))}</p>
      {!!b.used && (
        <small>
          {tr('Admitted')} {tr(dateLabel(b.used))} · {tr(clock(b.used))}
        </small>
      )}
    </div>
  )
}
function Directory({ data }: { data: StaffData }) {
  const tr = useText()

  const { d, id, act } = useApp()
  const [value, set] = useState('')
  const match = (s: string) => s.toLowerCase().includes(value.toLowerCase())
  function access(user: StaffData['users'][number], sessionsOnly = false) {
    const reason = prompt(
      formatMessage(
        tr(
          sessionsOnly
            ? 'Reason to end sessions for {name}?'
            : user.suspended
              ? 'Reason to restore {name}?'
              : 'Reason to suspend {name}?',
        ),
        { name: user.name },
      ),
    )
    if (reason && confirm(tr('Confirm this account change?')))
      act('admin/users', { id: user.id, version: user.version, sessionsOnly, reason })
  }
  return (
    <>
      <input
        aria-label={tr('Filter records')}
        value={value}
        placeholder={tr('Search records')}
        type="search"
        onChange={(e) => set(e.target.value)}
      />
      {id === 'logs'
        ? data.logs
            .filter((l) => match(Object.values(l).join(' ')))
            .map((l, i) => (
              <details className="panel" key={i}>
                <summary>
                  {tr(dateLabel(l.stamp))} {tr(clock(l.stamp))} · {tr(l.action)} · {tr(l.actor)}
                </summary>
                <p>{tr(l.detail)}</p>
              </details>
            ))
        : id === 'users'
          ? data.users
              .filter((u) => match(u.email + ' ' + u.name))
              .map((u) => (
                <details className="panel" key={u.id}>
                  <summary>
                    {u.admin && u.name === 'Cinema staff' ? tr(u.name) : u.name} ·{' '}
                    {tr(u.admin ? 'Admin' : 'Customer')} · {tr(u.suspended ? 'Suspended' : 'Active')}
                  </summary>
                  <p>{u.email}</p>
                  {u.id !== d.user?.id && (
                    <div className="row wraprow">
                      <button className="btn" onClick={() => access(u, true)}>
                        {tr('End sessions')}
                      </button>
                      <button className="link danger" onClick={() => access(u)}>
                        {tr(u.suspended ? 'Restore' : 'Suspend')}
                      </button>
                    </div>
                  )}
                </details>
              ))
          : [...data.orders]
              .sort((a, b) => b.created - a.created)
              .filter((b) => match(b.id + ' ' + data.users.find((u) => u.id === b.owner)?.name))
              .map((b) => (
                <details className="panel" key={b.id}>
                  <summary>
                    {b.id} ·{' '}
                    {tr(
                      status(
                        b,
                        d.shows.find((s) => s.id === b.show)!,
                        d.now,
                      ),
                    )}{' '}
                    · {tr(money(b.total))}
                  </summary>
                  <BookingRow b={b} />
                  <p>
                    {tr('Customer ·')} {data.users.find((u) => u.id === b.owner)?.name}
                  </p>
                  {data.attempts
                    .filter((a) => a.hold === b.hold)
                    .map((a, i) => (
                      <small key={i}>
                        {tr(dateLabel(a.stamp))} · {tr(clock(a.stamp))} · {tr(a.outcome)}
                      </small>
                    ))}
                  <a className="link" href={'#admin/verify?ref=' + b.id}>
                    {tr('Open verification')}
                  </a>
                </details>
              ))}
    </>
  )
}
function Reports({ data }: { data: StaffData }) {
  const tr = useText()

  const { d, id } = useApp()
  const [venue, pick] = useState(''),
    [movie, select] = useState(''),
    [from, start] = useState(''),
    [until, end] = useState('')
  const report = id === 'reports'
  const shows = d.shows.filter(
    (s) =>
      (!venue || context(d, s).venue.id === venue) &&
      (!movie || s.movie === movie) &&
      (!from || dateKey(s.start) >= from) &&
      (!until || dateKey(s.start) <= until),
  )
  const index = new Map(shows.map((s) => [s.id, s]))
  const orders = data.orders.filter((o) => index.has(o.show))
  const valid = orders.filter((o) => !o.cancelled)
  const sold = valid.reduce((n, b) => n + b.seats.length, 0)
  const capacity = shows
    .filter((s) => !s.cancelled)
    .reduce((n, s) => {
      const h = context(d, s).hall
      return n + h.rows * h.cols
    }, 0)
  const total = valid.reduce((n, b) => n + b.total, 0)
  const metric = (fn: (s: Screening) => string) => counts(valid.map((b) => fn(index.get(b.show)!)))
  const exportData = () => {
    const rows = [
      [
        'Reference',
        'Movie',
        'Cinema',
        'Start (Sri Lanka)',
        'Sold seats',
        'Capacity',
        'Revenue (LKR)',
        'Checked in',
        'Cancelled',
      ].map((heading) => tr(heading)),
      ...orders.map((b) => {
        const s = index.get(b.show)!,
          { movie, venue, hall } = context(d, s)
        return [
          b.id,
          movie.title,
          venue.name,
          dateKey(s.start) + ' ' + clock(s.start),
          b.cancelled ? 0 : b.seats.length,
          hall.cols * hall.rows,
          b.cancelled ? 0 : b.total,
          !!b.used,
          !!b.cancelled,
        ]
      }),
    ]
    const csv = rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(','),
      )
      .join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
    a.download = 'velora-simulated.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      {report && (
        <>
          <div className="fields">
            <Select
              label={tr('Cinema')}
              value={venue}
              options={d.venues.map((v) => [v.id, v.name])}
              all={tr('All')}
              on={pick}
            />
            <Select
              label={tr('Film')}
              value={movie}
              options={d.movies.map((m) => [m.id, m.title])}
              all={tr('All')}
              on={select}
            />
            <Field label={tr('From')}>
              <input type="date" value={from} onChange={(e) => start(e.target.value)} />
            </Field>
            <Field label={tr('To')}>
              <input type="date" value={until} onChange={(e) => end(e.target.value)} />
            </Field>
          </div>
          <button className="btn" onClick={exportData}>
            <Download />
            {tr('Export simulated orders')}
          </button>
        </>
      )}
      <div className="cards">
        {[
          ['Simulated revenue', money(total), 'reports'],
          ['Bookings', valid.length, 'bookings'],
          ['Cancelled', orders.length - valid.length, 'bookings'],
          ['Seats sold', sold, 'bookings'],
          ['Occupancy', capacity ? ((100 * sold) / capacity).toFixed(2) + '%' : '—', 'reports'],
          ['Admitted groups', valid.filter((b) => b.used).length, 'verify'],
          ['Upcoming shows', shows.filter((s) => s.start > d.now && !s.cancelled).length, 'showtimes'],
          ...(report
            ? []
            : [
                ['Active holds', data.held, 'showtimes'],
                ['Users', data.users.length, 'users'],
              ]),
        ].map(([k, v, to]) => (
          <a key={k} className="panel stack" href={'#admin/' + to}>
            <small>{tr(String(k))}</small>
            <h2>{tr(String(v))}</h2>
          </a>
        ))}
      </div>
      <small>
        {tr('Updated')} {tr(clock(d.now))}{' '}
        {tr(
          '· Occupancy counts sold seats divided by sellable seats across the selected screenings. Cancelled orders and temporary holds are excluded.',
        )}
      </small>
      <div className="cards reports">
        {Object.entries({
          'Bookings by film': metric((s) => context(d, s).movie.title),
          'Bookings by cinema': metric((s) => context(d, s).venue.name),
          Genres: metric((s) => context(d, s).movie.genre),
          'Start hour': metric((s) => clock(s.start).slice(0, 2) + ':00'),
          Tickets: counts(valid.flatMap((b) => b.lines.map((l) => l.label))),
          'Monthly bookings': metric((s) => dateKey(s.start).slice(0, 7)),
        }).map(([title, values]) => (
          <div className="panel stack" key={title}>
            <h3>{tr(title)}</h3>
            <Bars data={values} />
          </div>
        ))}
      </div>
      {report && <Heat seats={valid.flatMap((b) => b.seats)} />}
    </>
  )
}
function Heat({ seats }: { seats: string[] }) {
  const tr = useText()

  const data = counts(seats),
    max = Math.max(1, ...Object.values(data))
  return (
    <div className="panel stack">
      <h3>{tr('Sales by seat label')}</h3>
      <div className="map-scroll">
        {range(16).map((r) => (
          <div className="seat-row" key={r}>
            {range(20).map((c) => {
              const id = label(r, c + 1),
                n = data[id] || 0
              const [background, color] =
                n === 0
                  ? ['var(--raised)', 'var(--text)']
                  : n / max < 0.25
                    ? ['#47391f', '#fff']
                    : n / max < 0.5
                      ? ['#715021', '#fff']
                      : n / max < 0.75
                        ? ['#d8ab5a', '#17120b']
                        : ['#ffda8e', '#17120b']
              return (
                <span
                  key={id}
                  className="heat"
                  title={tr(id + ' · ' + n + ' sales')}
                  style={{
                    background,
                    color,
                  }}
                >
                  {id}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
