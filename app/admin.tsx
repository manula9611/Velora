'use client'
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
  ChevronRight,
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
  Movie,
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
  const { d, id, query } = useApp()
  const [data, set] = useState<StaffData>(),
    [error, fail] = useState('')
  const page = tabs[id] ? id : 'overview'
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
  if (!d.user?.admin)
    return (
      <Page title="Staff access required">
        <Empty>Sign in with a cinema administrator account.</Empty>
      </Page>
    )
  return (
    <Page
      eyebrow="Cinema admin · Simulated data"
      title={tabs[page]}
      actions={
        page !== 'verify' && (
          <a className="btn primary" href="#admin/verify">
            <ScanLine />
            Verify ticket
          </a>
        )
      }
    >
      <div className="admin-grid">
        <nav className="stack subnav" aria-label="Staff workspace">
          {Object.entries(tabs).map(([k, name]) => {
            const Icon = sectionIcons[k]
            return (
              <a key={k} className={page === k ? 'active' : ''} href={'#admin/' + k}>
                <Icon size={18} />
                {name}
              </a>
            )
          })}
        </nav>
        <div className="stack admin-content">
          {error ? (
            <p className="error">{error}</p>
          ) : !data ? (
            <div className="skeleton" />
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
        <h2>{m ? 'Edit movie' : 'Add movie'}</h2>
        <div className="fields">
          <label>
            Title
            <input required name="title" defaultValue={m?.title} maxLength={80} />
          </label>
          <label>
            Genre
            <select name="genre" defaultValue={m?.genre}>
              {d.genres.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Runtime (min)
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
            Rating
            <input required name="rating" defaultValue={m?.rating || 'PG'} />
          </label>
          <label>
            Language
            <input required name="language" defaultValue={m?.language || 'English'} />
          </label>
          <label>
            Subtitles
            <input required name="subtitles" defaultValue={m?.subtitles || 'Sinhala'} />
          </label>
          <label>
            Release date
            <input type="date" required name="release" defaultValue={m?.release || dateKey(d.now)} />
          </label>
          <label>
            Director
            <input required name="director" defaultValue={m?.director} />
          </label>
          <label>
            Cast
            <input required name="cast" defaultValue={m?.cast} />
          </label>
        </div>
        <label>
          Synopsis
          <textarea name="synopsis" required defaultValue={m?.synopsis} maxLength={1600} />
        </label>
        <label>
          Artwork credits
          <input required name="credits" defaultValue={m?.credits || 'VELORA original demo artwork'} />
        </label>
        <div className="fields">
          <Field label="Poster · up to 2 MB">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => upload(e.target.files?.[0], setPoster)}
            />
          </Field>
          <Field label="Backdrop · up to 2 MB">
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
          Use artwork you have permission to share. Uploads are public. Choosing a demo poster replaces
          both uploads on this movie.
        </small>
        <details>
          <summary>Choose demo artwork</summary>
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
                <img src={'/art/film-' + i + '.webp'} alt={'Artwork ' + (i + 1)} />
              </button>
            ))}
          </div>
        </details>
        <div className="row wraprow">
          <button className="btn primary" disabled={busy} value="showing">
            Publish movie
          </button>
          <button className="btn" value="soon">
            Coming soon
          </button>
          <button className="btn" value="draft">
            Save draft
          </button>
          <a className="link" href="#admin/movies">
            Cancel
          </a>
        </div>
      </form>
    )
  return (
    <>
      <div className="row wraprow">
        <input
          className="grow"
          placeholder="Search movies"
          type="search"
          aria-label="Search movies"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <a className="btn primary" href="#admin/movies?edit=new">
          <Plus />
          Add movie
        </a>
      </div>
      <details className="panel">
        <summary>Manage genres</summary>
        <div className="stack">
          <div className="row">
            <input
              aria-label="New genre"
              value={genre}
              onChange={(e) => change(e.target.value)}
              placeholder="New genre"
            />
            <button
              className="btn"
              onClick={async () => {
                if (await act('admin/genres', { name: genre })) change('')
              }}
            >
              Add
            </button>
          </div>
          <div className="row wraprow">
            {d.genres.map((g) => (
              <button
                className="chip"
                key={g}
                onClick={() => {
                  if (confirm('Remove ' + g + '?')) act('admin/genres', { name: g, remove: true })
                }}
              >
                {g} ×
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
                  {m.status} · {m.runtime} min · {schedule(d).filter((s) => s.movie === m.id).length}{' '}
                  upcoming
                </small>
              </div>
            </a>
            <div className="row wraprow">
              <a className="btn" href={'#admin/movies?edit=' + m.id}>
                Edit
              </a>
              <a className="link" href={'#admin/showtimes?movie=' + m.id}>
                Schedule
              </a>
              {m.status !== 'archived' && (
                <button
                  className="link danger"
                  onClick={() => {
                    if (confirm('Archive ' + m.title + '?'))
                      act('admin/movies', { ...m, status: 'archived' })
                  }}
                >
                  Archive
                </button>
              )}
            </div>
          </div>
        ))}
    </>
  )
}
function Cinemas() {
  const { d, act } = useApp()
  const [editing, set] = useState<Venue>()
  return (
    <>
      <button
        className="btn"
        onClick={() => set({ id: '', name: '', address: '', amenities: '', open: true })}
      >
        Add cinema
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
              {k[0].toUpperCase() + k.slice(1)}
              <input name={k} required defaultValue={editing[k]} />
            </label>
          ))}
          <label className="row check">
            <input name="open" type="checkbox" defaultChecked={editing.open} />
            Open for bookings
          </label>
          <button className="btn primary">Save cinema</button>
        </form>
      )}
      {d.venues.map((v) => (
        <div className="panel stack" key={v.id}>
          <h3>
            {v.name} · {v.open ? 'Open' : 'Closed'}
          </h3>
          <p>
            {v.address} · {v.amenities}
          </p>
          <small>
            {schedule(d).filter((s) => context(d, s).venue.id === v.id).length} upcoming screenings
          </small>
          <div className="row">
            <button
              className="btn"
              onClick={() => {
                set(v)
                scrollTo(0, 0)
              }}
            >
              Edit
            </button>
            <a className="link" href={'#admin/halls?venue=' + v.id}>
              Manage halls
            </a>
          </div>
        </div>
      ))}
    </>
  )
}
function Rooms() {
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
          label="Cinema"
          options={d.venues.map((v) => [v.id, v.name])}
          value={venue}
          on={(v) => {
            pick(v)
            set(d.halls.find((h) => h.venue === v) || { ...blank, venue: v })
          }}
        />
        <Select
          label="Layout"
          options={rooms.map((h) => [h.id, h.name])}
          all="New hall"
          value={h.id}
          on={(id) => set(rooms.find((h) => h.id === id) || blank)}
        />
      </div>
      <div className="panel stack">
        {locked && (
          <small>
            Locked for existing shows. Change the name and save a new version to use for future
            screenings.
          </small>
        )}
        <div className="fields">
          <Field label="Hall name">
            <input value={h.name} onChange={(e) => set({ ...h, name: e.target.value })} />
          </Field>
          <Select
            label="Rows"
            options={range(11).map((i) => String(i + 6))}
            value={String(h.rows)}
            on={(v) => set({ ...h, rows: +v, custom: {} })}
          />
          <Select
            label="Seats per row"
            options={range(15).map((i) => String(i + 6))}
            value={String(h.cols)}
            on={(v) => set({ ...h, cols: +v, custom: {}, aisles: [Math.floor(+v / 2)] })}
          />
          <Field label="Aisles after (comma-separated)">
            <input
              key={h.id + h.cols}
              defaultValue={h.aisles.join(',')}
              onChange={(e) => set({ ...h, aisles: e.target.value.split(',').map(Number) })}
            />
          </Field>
        </div>
        <Select
          label="Choose a category, then select seats"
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
                        title={key + ' · ' + tier(h, key)}
                        onClick={() => set({ ...h, custom: { ...h.custom, [key]: category } })}
                      >
                        {c + 1}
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
              {k}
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
          {locked ? 'Save new version' : 'Save hall'}
        </button>
      </div>
    </>
  )
}
function PriceFields({ p, set }: { p: Prices; set: (v: Prices) => void }) {
  return (
    <>
      <div className="fields">
        {(Object.keys(p) as (keyof Prices)[]).map((k) => (
          <Field label={k + (k === 'Couple' ? ' pair' : '') + ' · LKR'} key={k}>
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
      <small>2 adults + 1 child · {money(p.Standard * 2 + p.Child)}</small>
    </>
  )
}
function Programme({ data }: { data: StaffData }) {
  const { d, id, query, act, busy, toast } = useApp()
  const price = id === 'prices'
  const films = d.movies.filter((m) => m.status === 'showing')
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
        <Field label="Screening date">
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
          label="Cinema & hall"
          all="All halls"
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
          <h3>New screening</h3>
          <div className="fields">
            <Select
              label="Film"
              options={films.map((m) => [m.id, m.title])}
              value={mid}
              on={setMovie}
            />
            <label>
              Start (Sri Lanka)
              <input
                name="time"
                type="time"
                required
                value={time}
                onChange={(e) => startAt(e.target.value)}
              />
            </label>
            <label>
              Language
              <input key={mid} required name="language" defaultValue={m?.language} />
            </label>
            <label>
              Format
              <select name="format">
                <option>2D</option>
                <option>3D</option>
                <option>Dolby Atmos</option>
              </select>
            </label>
            <label>
              Trailers (min)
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
              Turnaround (min)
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
                  {m.title} · {time} – {clock(end)}
                </b>
                <b>
                  Hall free {dateKey(ready) !== date ? dateLabel(ready) : ''} {clock(ready)}
                </b>
              </div>
              <div className="timeline" aria-hidden="true">
                {[+trailers, m.runtime, +clean].map((v, n) => (
                  <span key={n} style={{ flex: v }} />
                ))}
              </div>
              <small>
                Trailers {trailers} min · Film {m.runtime} min · Cleaning {clean} min
              </small>
              {slot.conflicts.length > 0 ? (
                <>
                  <p className="error">
                    Overlaps{' '}
                    {slot.conflicts
                      .map(
                        (s) =>
                          context(d, s).movie.title +
                          ' (' +
                          clock(s.start) +
                          ' – ' +
                          clock(s.end) +
                          ')',
                      )
                      .join(', ')}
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
                    Use next opening · {dateLabel(slot.free)} at {clock(slot.free)}
                  </button>
                </>
              ) : (
                <b className="clear-slot">No hall conflicts</b>
              )}
            </section>
          )}
          <details>
            <summary>Price book · Standard {money(p.Standard)}</summary>
            <PriceFields p={p} set={set} />
          </details>
          <button className="btn primary" disabled={busy || !!slot?.conflicts.length}>
            Publish screening
          </button>
        </form>
      )}
      <h3>{shows.length} upcoming screenings</h3>
      {shows.map((s) => {
        const { movie, hall, venue } = context(d, s)
        const count = data.orders.filter((o) => o.show === s.id && !o.cancelled).length
        return (
          <div className="panel stack" key={s.id}>
            <div className="between wraprow">
              <div>
                <h3>
                  {clock(s.start)} · {movie.title}
                </h3>
                <small>
                  {venue.name} · {hall.name} · {s.format} · {money(s.prices.Standard)} · {count}{' '}
                  bookings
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
                  Edit prices
                </button>
              ) : (
                <div className="row">
                  <a className="link" href={'#seats/' + s.id}>
                    View
                  </a>
                  <button
                    className="link danger"
                    onClick={() => {
                      if (
                        confirm(
                          'Cancel ' +
                            movie.title +
                            ' at ' +
                            clock(s.start) +
                            ' and invalidate ' +
                            count +
                            ' booking(s)?',
                        )
                      )
                        act('admin/showtimes/cancel', { id: s.id, count })
                    }}
                  >
                    Cancel show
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
                  Save prices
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
  const { act, busy, query } = useApp()
  const [key, set] = useState(query.get('ref') || ''),
    [res, result] = useState<{ state: string; b?: Booking }>(),
    [error, fail] = useState(''),
    [camera, scan] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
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
        canvas.width = el.videoWidth
        canvas.height = el.videoHeight
        ctx.drawImage(el, 0, 0)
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
    start().catch(() => {
      if (live) {
        fail('Camera unavailable. Enter a reference instead.')
        scan(false)
      }
    })
    return () => {
      live = false
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [camera])
  return (
    <div className="panel stack">
      <h2>Check CinemaPass</h2>
      <button className="btn" onClick={() => scan(!camera)}>
        <Camera />
        {camera ? 'Stop camera' : 'Scan QR code'}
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
        <Field label="Ticket reference">
          <input
            required
            value={key}
            placeholder="VL-…"
            onChange={(e) => {
              result(undefined)
              set(e.target.value)
            }}
          />
        </Field>
        <button className="btn primary" disabled={busy}>
          Verify reference
        </button>
      </form>
      <div role="status" className="stack">
        {error && <p className="error">{error}</p>}
        {res && (
          <>
            <h2 className="gold">{res.state}</h2>
            {res.b && <BookingRow b={res.b} />}
            {res.state === 'Active' && (
              <button className="btn primary" onClick={() => verify(res.b!.id, true)} disabled={busy}>
                Confirm check-in
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
function BookingRow({ b }: { b: Booking }) {
  const { d } = useApp()
  const s = d.shows.find((s) => s.id === b.show)!
  const { movie, hall, venue } = context(d, s)
  return (
    <div>
      <b>
        {movie.title} · {venue.name} · {hall.name}
      </b>
      <small>
        {dateLabel(s.start)} · {clock(s.start)} · {money(b.total)}
      </small>
      <p>{b.seats.join(', ')}</p>
      {!!b.used && (
        <small>
          Admitted {dateLabel(b.used)} · {clock(b.used)}
        </small>
      )}
    </div>
  )
}
function Directory({ data }: { data: StaffData }) {
  const { d, id, act } = useApp()
  const [value, set] = useState('')
  const match = (s: string) => s.toLowerCase().includes(value.toLowerCase())
  function access(user: StaffData['users'][number], sessionsOnly = false) {
    const reason = prompt(
      'Reason to ' +
        (sessionsOnly ? 'end sessions for ' : user.suspended ? 'restore ' : 'suspend ') +
        user.name +
        '?',
    )
    if (reason && confirm('Confirm this account change?'))
      act('admin/users', { id: user.id, version: user.version, sessionsOnly, reason })
  }
  return (
    <>
      <input
        aria-label="Filter records"
        value={value}
        placeholder="Search records"
        type="search"
        onChange={(e) => set(e.target.value)}
      />
      {id === 'logs'
        ? data.logs
            .filter((l) => match(Object.values(l).join(' ')))
            .map((l, i) => (
              <details className="panel" key={i}>
                <summary>
                  {dateLabel(l.stamp)} {clock(l.stamp)} · {l.action} · {l.actor}
                </summary>
                <p>{l.detail}</p>
              </details>
            ))
        : id === 'users'
          ? data.users
              .filter((u) => match(u.email + ' ' + u.name))
              .map((u) => (
                <details className="panel" key={u.id}>
                  <summary>
                    {u.name} · {u.admin ? 'Admin' : 'Customer'} · {u.suspended ? 'Suspended' : 'Active'}
                  </summary>
                  <p>{u.email}</p>
                  {u.id !== d.user?.id && (
                    <div className="row wraprow">
                      <button className="btn" onClick={() => access(u, true)}>
                        End sessions
                      </button>
                      <button className="link danger" onClick={() => access(u)}>
                        {u.suspended ? 'Restore' : 'Suspend'}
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
                    {status(
                      b,
                      d.shows.find((s) => s.id === b.show)!,
                      d.now,
                    )}{' '}
                    · {money(b.total)}
                  </summary>
                  <BookingRow b={b} />
                  <p>Customer · {data.users.find((u) => u.id === b.owner)?.name}</p>
                  {data.attempts
                    .filter((a) => a.hold === b.hold)
                    .map((a, i) => (
                      <small key={i}>
                        {dateLabel(a.stamp)} · {clock(a.stamp)} · {a.outcome}
                      </small>
                    ))}
                  <a className="link" href={'#admin/verify?ref=' + b.id}>
                    Open verification
                  </a>
                </details>
              ))}
    </>
  )
}
function Reports({ data }: { data: StaffData }) {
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
      ],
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
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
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
              label="Cinema"
              value={venue}
              options={d.venues.map((v) => [v.id, v.name])}
              all="All"
              on={pick}
            />
            <Select
              label="Film"
              value={movie}
              options={d.movies.map((m) => [m.id, m.title])}
              all="All"
              on={select}
            />
            <Field label="From">
              <input type="date" value={from} onChange={(e) => start(e.target.value)} />
            </Field>
            <Field label="To">
              <input type="date" value={until} onChange={(e) => end(e.target.value)} />
            </Field>
          </div>
          <button className="btn" onClick={exportData}>
            <Download />
            Export simulated orders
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
            <small>{k}</small>
            <h2>{v}</h2>
          </a>
        ))}
      </div>
      <small>
        Updated {clock(d.now)} · Occupancy counts sold seats divided by sellable seats across the
        selected screenings. Cancelled orders and temporary holds are excluded.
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
            <h3>{title}</h3>
            <Bars data={values} />
          </div>
        ))}
      </div>
      {report && <Heat seats={valid.flatMap((b) => b.seats)} />}
    </>
  )
}
function Heat({ seats }: { seats: string[] }) {
  const data = counts(seats),
    max = Math.max(1, ...Object.values(data))
  return (
    <div className="panel stack">
      <h3>Sales by seat label</h3>
      <div className="map-scroll">
        {range(16).map((r) => (
          <div className="seat-row" key={r}>
            {range(20).map((c) => {
              const id = label(r, c + 1),
                n = data[id] || 0
              return (
                <span
                  key={id}
                  className="heat"
                  title={id + ' · ' + n + ' sales'}
                  style={{
                    background: 'rgb(245 199 107 / ' + (0.05 + (n / max) * 0.8) + ')',
                    color: n / max > 0.55 ? '#111' : 'inherit',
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
