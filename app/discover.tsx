'use client'
import { Recovery, Marquee } from './states'
import { useText } from './i18n'
import { groupResults, initialGroupPlan } from '../lib/planning'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  MapPin,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Ticket,
  UsersRound,
} from 'lucide-react'
import {
  Data,
  Movie,
  clock,
  context,
  dateKey,
  dateLabel,
  day,
  duration,
  finish,
  fits,
  localDate,
  money,
  smartSeat,
  Filters,
  Plan,
} from '../lib/model'
import {
  useApp,
  Movies,
  Backdrop,
  Page,
  Empty,
  Field,
  Select,
  Dates,
  copy,
  poster,
  wide,
  previewArt,
  days,
  schedule,
  useRemember,
  useRecent,
  api,
  message,
} from './shared'
import { rank, showing, Shows } from './home'
const branches = (d: Data) =>
  d.venues.filter((v) => v.open).map((v) => [v.id, v.name] as [string, string])
const languages = ['English', 'Sinhala', 'Tamil', 'Hindi']
export function Explore() {
  const tr = useText()

  const { d, path, query } = useApp()
  const key = path + '?' + query.toString()
  const [q, setQ] = useRemember(key + '-q', query.get('q') || ''),
    [more, expand] = useRemember(key + '-expand', false),
    [sort, order] = useRemember(key + '-sort', query.get('sort') || 'Featured')
  const [f, filter] = useRemember<Record<string, string>>(key + '-filters', {})
  const [mode, setMode] = useRemember(
    key + '-mode',
    path === 'soon' ? 'Coming soon' : query.has('q') ? 'All films' : 'Now showing',
  )
  useRecent('velora-search', query.get('q') || undefined)
  const times = useMemo(() => schedule(d), [d])
  const byFilm = useMemo(() => {
    const grouped = new Map<string, typeof times>()
    for (const s of times) {
      const list = grouped.get(s.movie)
      if (list) list.push(s)
      else grouped.set(s.movie, [s])
    }
    return grouped
  }, [times])
  const change = (key: string, v: string) => filter({ ...f, [key]: v })
  const inputs = (key: string, label: string, options: (string | [string, string])[], all = 'Any') => (
    <Select
      label={tr(label)}
      value={f[key] || ''}
      options={options}
      all={tr(all)}
      on={(v) => change(key, v)}
    />
  )
  const visible = d.movies.filter((m) => m.status === 'showing' || m.status === 'soon')
  const results = visible.filter((m) => {
    if (
      (mode === 'Now showing' && m.status !== 'showing') ||
      (mode === 'Coming soon' && m.status !== 'soon')
    )
      return false
    if (
      ![m.title, m.cast, m.genre, m.director, tr(m.genre), tr(m.language)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase())
    )
      return false
    if (
      (f.genre && m.genre !== f.genre) ||
      (f.language && m.language !== f.language) ||
      (f.rating && m.rating !== f.rating) ||
      (f.subtitles && m.subtitles !== f.subtitles) ||
      (f.duration && (!m.runtime || m.runtime > +f.duration))
    )
      return false
    if (!['cinema', 'date', 'time', 'format', 'price', 'seats'].some((k) => f[k])) return true
    return byFilm.get(m.id)?.some((s) => {
      if (
        (f.date && dateKey(s.start) !== f.date) ||
        (f.format && s.format !== f.format) ||
        (f.time && clock(s.start) < f.time)
      )
        return false
      const { venue, hall, left } = context(d, s)
      return (
        (!f.cinema || venue.id === f.cinema) &&
        left >= +(f.seats || 1) &&
        (!f.price || !!smartSeat(hall, s, 1, +f.price))
      )
    })
  })
  function value(m: Movie) {
    const next = byFilm.get(m.id) || []
    switch (sort) {
      case 'For you':
        return -rank(d, m).score
      case 'Popularity':
        return -next.reduce((sold, s) => sold + s.sold.length, 0)
      case 'Runtime':
        return m.runtime
      case 'Price':
        return Math.min(...next.map((s) => s.prices.Standard))
      case 'Release':
        return -localDate(m.release)
      case 'Next screening':
        return next[0]?.start || Infinity
      default:
        return 0
    }
  }
  if (sort !== 'Featured') {
    const weights = new Map(results.map((m) => [m.id, value(m)]))
    results.sort((a, b) => weights.get(a.id)! - weights.get(b.id)!)
  }
  const open = Object.entries(f).filter(([, v]) => v)
  const venues = q.trim()
    ? d.venues.filter((v) => (v.name + ' ' + tr(v.name)).toLowerCase().includes(q.trim().toLowerCase()))
    : []
  return (
    <Page
      title={path === 'soon' ? 'Coming soon' : query.has('q') ? 'Search results' : 'Explore movies'}
      actions={
        <a href="#mood" className="btn">
          <Sparkles />
          MoodMatch
        </a>
      }
    >
      <div className="stack panel">
        <div className="row wraprow">
          <div className="input-icon grow">
            <input
              type="search"
              value={q}
              aria-label={tr('Search films')}
              placeholder={tr('Search by title, actor or genre')}
              onChange={(e) => setQ(e.target.value)}
            />
            {!q && <Search />}
          </div>
          <button className="btn" onClick={() => expand(!more)}>
            <SlidersHorizontal />
            {tr('Filters')} {open.length || ''}
          </button>
        </div>
        <div className="fields">
          <Select
            label={tr('Status')}
            value={mode}
            on={setMode}
            options={['All films', 'Now showing', 'Coming soon']}
          />
          {inputs('genre', 'Genre', d.genres, 'All genres')}
          {inputs('language', 'Language', languages)}
          {inputs('cinema', 'Cinema', branches(d), 'All cinemas')}
          <Select
            label={tr('Sort by')}
            value={sort}
            on={order}
            options={[
              'Featured',
              'Next screening',
              'Popularity',
              'Runtime',
              'Price',
              'Release',
              'For you',
            ]}
          />
          {more && (
            <>
              {inputs(
                'date',
                'Date',
                days(d.now).map((k) => [k, dateLabel(k)]),
              )}
              {inputs('rating', 'Age rating', [...new Set(visible.map((m) => m.rating))])}
              {inputs('format', 'Format', [...new Set(times.map((s) => s.format))])}
              {inputs('subtitles', 'Subtitles', [...new Set(visible.map((m) => m.subtitles))])}
              <Field label={tr('Starts after')}>
                <input
                  type="time"
                  value={f.time || ''}
                  onChange={(e) => change('time', e.target.value)}
                />
              </Field>
              {['duration', 'price', 'seats'].map((k, i) => (
                <Field key={k} label={tr(['Max minutes', 'Max LKR per adult', 'Seats available'][i])}>
                  <input
                    type="number"
                    min={1}
                    value={f[k] || ''}
                    onChange={(e) => change(k, e.target.value)}
                  />
                </Field>
              ))}
            </>
          )}
        </div>
        {!!open.length && (
          <div className="row wraprow">
            {open.map(([k, v]) => (
              <button className="chip" key={k} onClick={() => change(k, '')}>
                {tr(k)} · {tr(d.venues.find((b) => b.id === v)?.name || v)} ×
              </button>
            ))}
            <button className="link" onClick={() => filter({})}>
              {tr('Clear all')}
            </button>
          </div>
        )}
      </div>
      {!!venues.length && (
        <div className="row wraprow">
          {venues.map((v) => (
            <a href={'#cinemas/' + v.id} key={v.id} className="btn">
              <MapPin />
              {tr(v.name)}
            </a>
          ))}
        </div>
      )}
      <div aria-live="polite" className="muted">
        {results.length} {tr('films')}
      </div>
      {results.length ? (
        <Movies movies={results} reason={sort === 'For you' ? (m) => rank(d, m).reason : undefined} />
      ) : (
        <Empty
          action={
            <button
              className="btn"
              onClick={() => {
                filter({})
                setQ('')
                setMode('All films')
              }}
            >
              {tr('Reset filters')}
            </button>
          }
        >
          {tr('No results.')}{' '}
          {tr(
            open.length
              ? tr('Try removing this filter') + ' · ' + tr(open.at(-1)![0])
              : 'Try another title or check the spelling.',
          )}
        </Empty>
      )}
    </Page>
  )
}
function Schedule({ movie, venue }: { movie?: string; venue?: string }) {
  const tr = useText()

  const { d, query } = useApp()
  const key = 'schedule-' + (movie || 'all') + '-' + (venue || 'all') + '-' + (d.user?.id || 'guest')
  const [mid, pick] = useRemember(key + '-movie', movie || ''),
    [vid, set] = useRemember(
      key + '-venue',
      venue || d.venues.find((v) => v.open && v.id === d.user?.prefs.branch)?.id || '',
    )
  const all = schedule(d).filter(
    (s) => (!mid || mid === s.movie) && (!vid || context(d, s).venue.id === vid),
  )
  const offers = mid
    ? []
    : d.venues
        .filter((v) => !vid || v.id === vid)
        .flatMap((v) => (v.others || []).map((o) => ({ ...o, venue: v })))
        .sort((a, b) => a.start - b.start)
  const earliest = Math.min(all[0]?.start ?? Infinity, offers[0]?.start ?? Infinity)
  const [date, select] = useRemember(
      key + '-date',
      query.get('date') || dateKey(Number.isFinite(earliest) ? earliest : d.now),
    ),
    [from, start] = useRemember(key + '-from', ''),
    [until, end] = useRemember(key + '-until', '')
  const results = all.filter((s) => dateKey(s.start) === date && fits(s, from, until))
  const next = all.find((s) => dateKey(s.start) > date && fits(s, from, until))
  const extra = until
    ? []
    : offers.filter((o) => dateKey(o.start) === date && (!from || clock(o.start) >= from))
  const published = d.venues.some((v) => v.source)
  return (
    <div className="stack">
      <Dates value={date} on={select} />
      <div className="fields">
        <Field label={tr('Screening date')}>
          <input
            type="date"
            min={dateKey(d.now)}
            value={date}
            onChange={(e) => select(e.target.value)}
          />
        </Field>
        {!movie && (
          <Select
            label={tr('Movie')}
            value={mid}
            on={pick}
            all={tr('All movies')}
            options={showing(d).map((m) => [m.id, m.title])}
          />
        )}
        {!venue && (
          <Select
            label={tr('Cinema')}
            value={vid}
            on={set}
            options={branches(d)}
            all={tr('All cinemas')}
          />
        )}
        <Field label={tr('Earliest start')}>
          <input type="time" value={from} onChange={(e) => start(e.target.value)} />
        </Field>
        <Field label={tr('Finish by')}>
          <input type="time" value={until} onChange={(e) => end(e.target.value)} />
        </Field>
      </div>
      <div className="between wraprow">
        <small>
          {results.length + extra.length}{' '}
          {tr(
            published
              ? 'screenings · Sri Lanka time · Starting prices'
              : 'screenings · Sri Lanka time · Standard adult prices',
          )}
        </small>
        {!results.length && next && (
          <button className="link" onClick={() => select(dateKey(next.start))}>
            {tr('Next show ·')} {tr(dateLabel(next.start))}
          </button>
        )}
      </div>
      {published && (
        <small>{tr('End times are estimates. Confirm prices and availability with the seller.')}</small>
      )}
      {(results.length > 0 || extra.length === 0) && <Shows shows={results} />}
      {extra.length > 0 && (
        <section className="stack">
          <h3>{tr('More screenings')}</h3>
          {extra.map((o) => (
            <article className="provider-notice" key={o.venue.id + o.title + o.start + o.format}>
              <div>
                <strong>
                  {o.title} · {o.format}
                </strong>
                <small>
                  {o.venue.name} · {tr(clock(o.start))} ·{' '}
                  {tr('From {amount}', { amount: tr(money(o.fare)) })}
                </small>
              </div>
              <a className="btn" href={o.seller} target="_blank" rel="noopener noreferrer">
                {tr('Book on BookMyShow')} ↗
              </a>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
export function SchedulePage() {
  const tr = useText()

  const { id, d } = useApp()
  const m = d.movies.find((m) => m.id === id)
  if (id && !m) return <Recovery />
  return (
    <Page
      title={tr(m?.title || 'Showtimes')}
      eyebrow={m ? 'Choose a showtime' : 'Plan your visit'}
      actions={
        <div className="row wraprow">
          <a className="btn" href={m ? '#double?movie=' + m.id : '#double'}>
            {tr('Double feature')}
          </a>
          <a className="btn" href="#together">
            <UsersRound />
            {tr('Together')}
          </a>
        </div>
      }
    >
      {m && (
        <a className="link" href={'#film/' + id}>
          {tr('Movie details')}
        </a>
      )}
      <Schedule movie={m?.id} />
    </Page>
  )
}
export function Film() {
  const tr = useText()

  const { id, d, save, toast } = useApp()
  const m = d.movies.find((m) => m.id === id)
  useRecent('velora-recent', m?.id)
  if (!m) return <Recovery />
  const saved = d.user?.watchlist.includes(m.id)
  const shows = schedule(d).filter((s) => s.movie === id)
  const similar = showing(d)
    .filter((f) => f.id !== id)
    .sort((a, b) => Number(b.genre === m.genre) - Number(a.genre === m.genre))
  return (
    <>
      <section className="detail">
        <Backdrop src={wide(m)} />
        <div className="wrap row">
          <img className="detailposter" src={poster(m)} alt="" />
          <div className="stack">
            <div className="kicker">{tr(m.status === 'soon' ? 'Coming soon' : 'Movie details')}</div>
            <h1>{m.title}</h1>
            <div className="meta row wraprow">
              {m.score > 0 && (
                <span className="rating">
                  <Star size={16} fill="currentColor" />
                  {tr(m.score.toFixed(1))}
                </span>
              )}
              {tr(m.genre)} · {tr(duration(m.runtime))} · {tr(m.language)}{' '}
              <span className="cert">{tr(m.rating)}</span>
            </div>
            <p>{tr(m.synopsis)}</p>
            <details>
              <summary>{tr('Cast & details')}</summary>
              <p>
                {tr('Directed by')} {tr(m.director)} {tr('· Starring')} {tr(m.cast)}
              </p>
              <p>
                {tr('Released')} {tr(dateLabel(m.release, true))}{' '}
                {m.subtitles !== 'Not listed' && (
                  <>
                    {tr('· Subtitles in')} {tr(m.subtitles)}
                  </>
                )}
              </p>
              {shows.length > 0 && (
                <p>
                  {tr([...new Set(shows.map((s) => s.format))].join(' / '))} ·{' '}
                  {tr('From {amount} per adult', {
                    amount: tr(money(Math.min(...shows.map((s) => s.prices.Standard)))),
                  })}
                </p>
              )}
              <small className="muted">{tr(m.credits)}</small>
            </details>
            {m.listing && (
              <div className="row wraprow">
                {m.status === 'showing' && !d.venues.some((v) => v.source) && (
                  <small>{tr('Demo screening')}</small>
                )}
                <a
                  className="gold"
                  href={'https://fdfs.lk/movies/' + encodeURIComponent(m.listing)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {tr('Check cinema listings')} ↗
                </a>
              </div>
            )}
            <div className="row wraprow">
              {m.status === 'showing' && (
                <button
                  className="btn primary"
                  onClick={() => document.getElementById('times')?.scrollIntoView()}
                >
                  {' '}
                  <Ticket />
                  {tr('Showtimes')}
                </button>
              )}
              <button className="btn glass" onClick={() => save(m)}>
                {saved ? <BookmarkCheck /> : <Bookmark />}
                {tr(saved ? 'Saved' : 'Watchlist')}
              </button>
              <button className="btn glass" onClick={() => copy('film/' + id, toast)}>
                <Share2 />
                {tr('Share')}
              </button>
            </div>
          </div>
        </div>
      </section>
      <div className="wrap page stack">
        {m.status === 'soon' ? (
          <Empty>
            {tr('Opens')} {tr(dateLabel(m.release, true))}
            {tr('. Save to your watchlist for release alerts.')}
          </Empty>
        ) : (
          <>
            <h2 id="times">{tr('Showtimes')}</h2>
            <Schedule movie={m.id} />
          </>
        )}
        <h2>{tr('More to explore')}</h2>
        <Movies shelf movies={similar.slice(0, 6)} />
      </div>
    </>
  )
}
export function Venues() {
  const tr = useText()

  const { d, id, act, login, toast } = useApp()
  const [q, type] = useState(''),
    [tag, filter] = useState('')
  const v = d.venues.find((b) => b.id === id)
  if (id && !v) return <Recovery />
  const count = (id: string) => d.halls.filter((h) => h.venue === id).length
  const prices = new Map<string, number[]>()
  const locations = new Map(d.halls.map((h) => [h.id, h.venue]))
  for (const cinema of d.venues)
    prices.set(
      cinema.id,
      (cinema.others || []).map((o) => o.fare),
    )
  for (const show of schedule(d))
    if (show.seller) prices.get(locations.get(show.hall)!)?.push(show.prices.Standard)
  const published = d.venues.some((v) => v.source)
  function range(id: string) {
    const fares = prices.get(id) || []
    if (!fares.length) return tr('Check cinema listings')
    const low = Math.min(...fares),
      high = Math.max(...fares)
    return tr(money(low)) + (low === high ? '' : ' – ' + tr(money(high)))
  }
  const results = d.venues.filter(
    (v) =>
      (v.name + ' ' + tr(v.name) + ' ' + v.address).toLowerCase().includes(q.trim().toLowerCase()) &&
      v.amenities.includes(tag),
  )
  if (v)
    return (
      <Page
        title={tr(v.name)}
        eyebrow={tr(v.source ? 'Cinemas' : 'VELORA Cinemas')}
        actions={
          <button
            className="btn"
            onClick={() => {
              const fn = async () => {
                if (await act('profile', { branch: v.id })) toast('Preferred cinema saved')
              }
              if (d.user) fn()
              else login(fn)
            }}
          >
            <MapPin />
            {tr(d.user?.prefs.branch === v.id ? 'Preferred cinema' : 'Set as preferred')}
          </button>
        }
      >
        <div className="panel stack">
          <h3>{v.address}</h3>
          {v.source ? (
            <>
              <div className="between wraprow">
                <b className="gold">{range(v.id)}</b>
                <span>{v.amenities}</span>
              </div>
              <div className="between wraprow">
                <small>
                  {tr('Checked')} · {tr(dateLabel(v.checked!))} · {tr(clock(v.checked!))} (LK)
                </small>
                <a className="source-link" href={v.source} target="_blank" rel="noopener noreferrer">
                  {tr('Check cinema listings')} ↗
                </a>
              </div>
            </>
          ) : (
            <>
              <p>
                {count(v.id)} {tr('halls ·')} {tr(v.amenities)}
              </p>
              <details>
                <summary>{tr('Access details')}</summary>
                <p>
                  {tr(
                    'Use the main entrance for the ticket desk. Wheelchair and companion positions are marked in the seat map for each hall.',
                  )}
                </p>
              </details>
            </>
          )}
        </div>
        {v.open ? (
          <Schedule venue={id} />
        ) : (
          <Empty
            action={
              <a className="btn" href="#cinemas">
                {tr('Other cinemas')}
              </a>
            }
          >
            {tr('Temporarily closed.')}
          </Empty>
        )}
      </Page>
    )
  return (
    <Page title={tr('Cinemas')} eyebrow={tr(published ? 'Sri Lanka' : 'Our locations')}>
      <details className="panel">
        <summary>{tr('Local cinema prices')}</summary>
        <div className="stack">
          <p>{tr('Cinema prices vary by screen and time. Check the cinema before paying.')}</p>
          {published
            ? d.venues
                .filter((v) => v.source)
                .map((v) => (
                  <div className="between wraprow" key={v.id}>
                    <a
                      className="source-link"
                      href={v.source}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {v.name} ↗
                    </a>
                    <span>{range(v.id)}</span>
                  </div>
                ))
            : (
                [
                  ['Regal Gampaha', 800, 1100],
                  ['Majestic Colombo', 1000, 2500],
                  ['Misty Lite Kandy', 300, 400],
                  ['Aqua Lite Negombo', 400, 500],
                ] as const
              ).map(([cinema, low, high]) => (
                <div key={cinema} className="between wraprow">
                  <strong>{cinema}</strong>
                  <span>
                    {tr(money(low))} – {tr(money(high))}
                  </span>
                </div>
              ))}
          <a
            className="gold"
            href="https://fdfs.lk/ticket-prices"
            target="_blank"
            rel="noopener noreferrer"
          >
            {tr('Cinema listings and prices')} ↗
          </a>
          <small>{tr('Bookings here are for demonstration only.')}</small>
        </div>
      </details>
      <div className="fields">
        <Field label={tr('Town')}>
          <input
            type="search"
            placeholder={tr('Search by town')}
            value={q}
            onChange={(e) => type(e.target.value)}
          />
        </Field>
        <Select
          label={tr(published ? 'Format' : 'Amenities')}
          all={tr('All')}
          options={published ? ['2D', '3D'] : ['Step-free entry', 'Premium', '3D', 'Parking']}
          value={tag}
          on={filter}
        />
      </div>
      <div className="cards">
        {results.map((v) => (
          <a className="panel stack branch" key={v.id} href={'#cinemas/' + v.id}>
            <div className="between">
              <MapPin className="gold" />
              <ArrowRight />
            </div>
            <h2>{tr(v.name)}</h2>
            <p>{v.address}</p>
            <small>
              {v.source ? (
                <>
                  <b className="gold">{range(v.id)}</b> · {v.amenities}
                </>
              ) : (
                <>
                  {tr(v.open ? count(v.id) + ' halls' : 'Closed')} · {tr(v.amenities)}
                </>
              )}
            </small>
          </a>
        ))}
      </div>
      {!results.length && (
        <Empty
          action={
            <button
              className="btn"
              onClick={() => {
                type('')
                filter('')
              }}
            >
              {tr('Clear filters')}
            </button>
          }
        >
          {tr('No cinemas found.')}
        </Empty>
      )}
    </Page>
  )
}

export function Mood() {
  const tr = useText()

  const { d } = useApp()
  const moods: Record<string, string> = {
    Curious: 'Mystery',
    Happy: 'Comedy',
    Excited: 'Adventure',
    Relaxed: 'Family',
    Emotional: 'Drama',
    Fearless: 'Thriller',
    Inspired: 'Biography',
    Family: 'Family',
  }
  const [mood, pick] = useState('Curious'),
    [until, end] = useState('21:00'),
    [budget, limit] = useState('1200'),
    [lang, speak] = useState(''),
    [age, setAge] = useState(''),
    [date, select] = useState(dateKey(d.now + day))
  const matches = useMemo(
    () =>
      schedule(d)
        .filter((s) => {
          const { movie: m, hall } = context(d, s)
          return (
            dateKey(s.start) >= date &&
            (mood === 'Family' || m.genre === moods[mood]) &&
            (!lang || s.language === lang) &&
            (!age || m.rating === age) &&
            (mood !== 'Family' || ['PG', 'G'].includes(m.rating)) &&
            fits(s, '', until) &&
            !!smartSeat(hall, s, 1, budget ? +budget : Infinity)
          )
        })
        .sort(
          (a, b) =>
            rank(d, context(d, b).movie).score - rank(d, context(d, a).movie).score ||
            a.start - b.start,
        ),
    [d, mood, lang, until, budget, date, age],
  )
  const same = matches.filter((s) => dateKey(s.start) === date)
  const next = [...matches].sort((a, b) => a.start - b.start)[0]
  return (
    <Page title={tr('MoodMatch')} eyebrow={tr('How are you feeling?')}>
      <div className="row wraprow">
        {Object.keys(moods).map((k) => (
          <button key={k} className={'chip ' + (k === mood ? 'active' : '')} onClick={() => pick(k)}>
            {tr(k)}
          </button>
        ))}
      </div>
      <div className="fields">
        <Select
          label={tr('Date')}
          options={days(d.now).map((k) => [k, dateLabel(k)])}
          value={date}
          on={select}
        />
        <Select
          label={tr('Language')}
          options={languages}
          value={lang}
          on={speak}
          all={tr('All languages')}
        />
        <Select
          label={tr('Age rating')}
          options={['G', 'PG', '12+', '16+']}
          all={tr('Any')}
          value={age}
          on={setAge}
        />
        <Field label={tr('Finish by')}>
          <input type="time" value={until} onChange={(e) => end(e.target.value)} />
        </Field>
        <Field label={tr('Max LKR per person')}>
          <input type="number" min={1} value={budget} onChange={(e) => limit(e.target.value)} />
        </Field>
      </div>
      {same.length ? (
        <>
          <div className="panel stack">
            <div className="row gold">
              <Sparkles />
              {tr('Why')} {tr(context(d, same[0]).movie.title)}?
            </div>
            <p>
              {tr('Mood')} · {tr(mood)} / {tr(moods[mood])}.{' '}
              {tr(rank(d, context(d, same[0]).movie).reason)}
              {tr('. This screening finishes at')} {tr(finish(same[0]))}.
            </p>
          </div>
          <Shows shows={same} />
        </>
      ) : (
        <Empty
          action={
            next ? (
              <button className="btn" onClick={() => select(dateKey(next.start))}>
                {tr('Try')} {tr(dateLabel(next.start))}
              </button>
            ) : null
          }
        >
          {tr('No matching shows')} · {tr(moods[mood])}
        </Empty>
      )}
    </Page>
  )
}
export function Together() {
  const tr = useText()

  const { d, id, path, act, toast, login, busy } = useApp()
  const [f, set] = useRemember<Filters>('planner-' + id, () => initialGroupPlan(d))
  const shared = path === 'shared'
  const [plan, load] = useState<Plan>(),
    [error, fail] = useState('')
  useEffect(() => {
    if (!id) return
    let live = true
    async function fetchPlan(initial = false) {
      try {
        const value = await api<Plan>('groups/' + id)
        if (live) {
          load(value)
          fail('')
          if (initial) set(value.filters)
        }
      } catch (e) {
        if (live) fail(message(e))
      }
    }
    void fetchPlan(true)
    const timer = shared
      ? window.setInterval(() => {
          if (!document.hidden) void fetchPlan()
        }, 15000)
      : undefined
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [id, shared, d.user?.id])
  function change(k: keyof Filters, v: string | number) {
    set({ ...f, [k]: v, ...(k === 'date' && v > f.last ? { last: String(v) } : {}) })
  }
  const { results, alternatives } = useMemo(() => groupResults(d, f), [d, f])
  const chosen = f.venues || (f.venue ? [f.venue] : [])
  const save = async (poll = false) => {
    const saved = await act<Plan>('groups', poll ? { ...f, options: results.map((r) => r.s.id) } : f)
    if (saved) {
      load(saved)
      await copy('shared/' + saved.id, toast)
    }
  }
  const poll = shared ? plan?.poll : undefined
  async function vote(show: string) {
    const updated = await act<Plan>('groups/vote', { id, show })
    if (updated) {
      load(updated)
      toast(show ? 'Vote saved' : 'Vote withdrawn')
    }
  }
  if (shared && !id) return <Recovery />
  if (id && !plan && !error) return <Marquee />
  if (id && error)
    return (
      <Page title={tr('Together')}>
        <Empty>
          {tr(error || 'Loading plan…')}
          {error && (
            <button className="btn" onClick={() => location.reload()}>
              {tr('Retry')}
            </button>
          )}
        </Empty>
      </Page>
    )
  return (
    <Page
      title={tr('Together')}
      eyebrow={poll ? 'Shared poll' : shared ? 'Shared plan · Read only' : 'Plan a group visit'}
      actions={
        !shared && results.length ? (
          <div className="row wraprow">
            <button
              disabled={busy}
              className="btn"
              onClick={() => (d.user ? save() : login(() => save()))}
            >
              <Share2 />
              {tr('Save & share')}
            </button>
            {results.length >= 2 && (
              <button
                disabled={busy}
                className="btn primary"
                onClick={() => (d.user ? save(true) : login(() => save(true)))}
              >
                {tr('Poll these {count} shows', { count: results.length })}
              </button>
            )}
          </div>
        ) : null
      }
    >
      {shared ? (
        <p>
          {tr(f.people === 1 ? '{count} guest' : '{count} guests', { count: f.people })} ·{' '}
          {tr('{amount} budget', { amount: tr(money(f.budget)) })} · {tr(dateLabel(f.date))} –{' '}
          {tr(dateLabel(f.last))} · {tr(f.from)} – {tr(f.until)} ·{' '}
          {tr(
            chosen.length
              ? branches(d)
                  .filter(([id]) => chosen.includes(id))
                  .map(([, name]) => name)
                  .join(', ')
              : 'All cinemas',
          )}
        </p>
      ) : (
        <div className="panel stack">
          <div className="fields">
            {(['people', 'children', 'budget'] as const).map((key, i) => (
              <Field label={tr(['Guests', 'Children included', 'Group budget · LKR'][i])} key={key}>
                <input
                  type="number"
                  min={i === 1 ? 0 : 1}
                  max={[12, f.people, 10000000][i]}
                  value={f[key]}
                  onChange={(e) => change(key, +e.target.value)}
                />
              </Field>
            ))}

            <Select
              label={tr('Movie')}
              value={f.movie}
              all={tr('All movies')}
              options={showing(d).map((m) => [m.id, m.title])}
              on={(v) => change('movie', v)}
            />
          </div>
          <div className="fields">
            {(['date', 'last', 'from', 'until'] as const).map((key, i) => (
              <Field label={tr(['From date', 'To date', 'Earliest start', 'Finish by'][i])} key={key}>
                <input
                  type={i < 2 ? 'date' : 'time'}
                  min={i === 0 ? dateKey(d.now) : i === 1 ? f.date : undefined}
                  value={f[key]}
                  onChange={(e) => change(key, e.target.value)}
                />
              </Field>
            ))}
          </div>
          <div className="row wraprow locations" role="group" aria-label={tr('Cinemas')}>
            <MapPin size={18} />
            {[['', 'All cinemas'], ...branches(d)].map(([vid, name]) => {
              const selected = vid ? chosen.includes(vid) : !chosen.length
              return (
                <button
                  key={vid}
                  className={'chip ' + (selected ? 'active' : '')}
                  aria-pressed={selected}
                  onClick={() =>
                    set({
                      ...f,
                      venue: '',
                      venues: !vid ? [] : selected ? chosen.filter((x) => x !== vid) : [...chosen, vid],
                    })
                  }
                >
                  {tr(name)}
                </button>
              )
            })}
          </div>
          <small>
            {tr(
              'Share your filters or create a poll of the shows below. Links expire after 48 hours and can be revoked in your account. Votes do not reserve seats.',
            )}
          </small>
        </div>
      )}
      {plan && !shared && (
        <div className="between panel wraprow">
          <a className="link" href={'#shared/' + plan.id}>
            {tr(plan.poll ? 'Open poll' : 'Open saved plan')}
          </a>
          <button className="btn" onClick={() => copy('shared/' + plan.id, toast)}>
            {tr('Copy link')}
          </button>
        </div>
      )}
      {poll && (
        <section className="panel stack">
          <h2>{tr('Choose a show')}</h2>
          <small>
            {tr(
              'One vote per signed-in account. Only totals are shared. Voting does not hold seats. Closes',
            )}{' '}
            {tr(dateLabel(plan!.expires))} {tr('at')} {tr(clock(plan!.expires))}.
          </small>
          {poll.options.map((key, n) => {
            const s = d.shows.find((v) => v.id === key)
            const option = s && groupResults({ ...d, shows: [s] }, f).results[0]
            const mine = poll.choice === key
            return (
              <div className="between wraprow poll-entry" key={key}>
                <div>
                  <b>
                    {tr(
                      s
                        ? context(d, s).movie.title + ' · ' + context(d, s).venue.name
                        : 'Show unavailable',
                    )}
                  </b>
                  {s && (
                    <small>
                      {tr(dateLabel(s.start))} · {tr(clock(s.start))} – {tr(finish(s))} ·{' '}
                      {tr(option ? money(option.q.total) : 'No longer available')}
                    </small>
                  )}
                  <small>
                    {poll.counts[n]} {tr(poll.counts[n] === 1 ? 'vote' : 'votes')}
                    {tr(mine ? ' · Your choice' : '')}
                  </small>
                </div>
                <div className="row wraprow">
                  {option && (
                    <a
                      className="link"
                      href={
                        '#seats/' +
                        key +
                        '?party=' +
                        f.people +
                        '&children=' +
                        f.children +
                        '&budget=' +
                        f.budget
                      }
                    >
                      {tr('Review seats')}
                    </a>
                  )}
                  <button
                    className={'btn ' + (mine ? '' : 'primary')}
                    disabled={busy || (!option && !mine)}
                    onClick={() => (d.user ? vote(mine ? '' : key) : login(() => vote(key)))}
                  >
                    {tr(mine ? 'Withdraw' : 'Vote')}
                  </button>
                </div>
              </div>
            )
          })}
        </section>
      )}
      <h2>{tr(poll ? 'Current matches' : 'Seats together')}</h2>
      {results.some((r) => r.s.seller) && (
        <small>{tr('Group totals use the published starting price. Seats are simulated.')}</small>
      )}
      <div className="cards group-matches">
        {results.map(({ s, movie, venue, hall, q }) => (
          <article className="panel stack" key={s.id}>
            <img className="match-art" loading="lazy" decoding="async" src={previewArt(movie)} alt="" />
            <div className="film-summary row">
              <img src={poster(movie)} alt="" />
              <div>
                <h3>{movie.title}</h3>
                <small>
                  {tr(venue.name)} · {tr(hall.name)}
                </small>
              </div>
            </div>
            <p>
              {tr(dateLabel(s.start))} · {tr(clock(s.start))} – {tr(finish(s))}
            </p>
            <b className="gold">{tr(q.seats.join(' · '))}</b>
            <div>
              <h2>{tr(money(q.total))}</h2>
              <small>
                {tr('{amount} each', { amount: tr(money(q.total / f.people)) })} ·{' '}
                {tr('{amount} left', { amount: tr(money(f.budget - q.total)) })}
              </small>
            </div>
            {f.until && (
              <small>
                {tr('{count} minutes to spare', {
                  count:
                    (localDate(dateKey(s.start), f.until) + (f.until < f.from ? day : 0) - s.end) /
                    60000,
                })}
              </small>
            )}
            <a
              className="btn primary"
              href={
                '#seats/' +
                s.id +
                '?party=' +
                f.people +
                '&children=' +
                f.children +
                '&budget=' +
                f.budget
              }
            >
              {tr('Review seats')} <ArrowRight />
            </a>
          </article>
        ))}
      </div>
      {!results.length && !shared && alternatives.length > 0 ? (
        <section className="stack panel">
          <h3>{tr('Change one limit to sit together')}</h3>
          <small>
            {tr('These are the smallest changes for each limit. Choose one to update your plan.')}
          </small>
          {alternatives.map(
            ({ s, q, movie, venue, change: option }) =>
              option && (
                <div className="between wraprow suggestion" key={s.id}>
                  <div>
                    <b>
                      {movie.title} · {tr(venue.name)}
                    </b>
                    <small>
                      {tr(dateLabel(s.start))} · {tr(clock(s.start))} – {tr(finish(s))} ·{' '}
                      {tr(money(q.total))}
                    </small>
                  </div>
                  <button className="btn" onClick={() => change(option.key, option.value)}>
                    {tr(
                      option.key === 'budget' ? 'Budget' : option.key === 'from' ? 'Start' : 'Finish',
                    )}{' '}
                    · {tr(option.key === 'budget' ? money(f.budget) : f[option.key])} →{' '}
                    {tr(option.key === 'budget' ? money(+option.value) : option.value)}
                  </button>
                </div>
              ),
          )}
        </section>
      ) : (
        !results.length && (
          <Empty
            action={
              !shared && (
                <button className="btn" onClick={() => change('from', '')}>
                  {tr('Try earlier shows')}
                </button>
              )
            }
          >
            {tr('No single row fits your group within these limits. Try another time or date.')}
          </Empty>
        )
      )}
    </Page>
  )
}
