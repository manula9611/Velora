'use client'
import { Recovery, Marquee } from './states'
import { useText } from './i18n'
import { groupResults } from '../lib/planning'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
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
  Screening,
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
  upcomingByFilm,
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
  LinkMore,
  api,
  message,
} from './shared'
const showing = (d: Data) => d.movies.filter((m) => m.status === 'showing')
const branches = (d: Data) =>
  d.venues.filter((v) => v.open).map((v) => [v.id, v.name] as [string, string])
const languages = ['English', 'Sinhala', 'Tamil']
function rank(d: Data, m: Movie) {
  const genres = d.orders
    .filter((b) => !b.cancelled)
    .map((b) => d.movies.find((f) => f.id === d.shows.find((s) => s.id === b.show)?.movie)?.genre)
  const fav = d.user?.prefs.genres?.includes(m.genre),
    saved = d.user?.watchlist.includes(m.id)
  const related = genres.includes(m.genre),
    lang = d.user?.prefs.language
  const same =
    lang &&
    m.language ===
      ({ English: 'English', සිංහල: 'Sinhala', தமிழ்: 'Tamil' } as Record<string, string>)[lang]
  return {
    score: m.score + (fav ? 5 : 0) + (saved ? 4 : 0) + (related ? 3 : 0) + (same ? 1 : 0),
    reason: fav
      ? 'A favourite genre'
      : saved
        ? 'On your watchlist'
        : related
          ? 'Based on your bookings'
          : same
            ? 'In your preferred language'
            : 'Popular with viewers',
  }
}
function NextShow({ movie }: { movie: Movie }) {
  const tr = useText()

  const { d, t } = useApp()
  const s = upcomingByFilm(d).get(movie.id)
  if (!s) return null
  const { venue, hall } = context(d, s)
  return (
    <a className="quick-show" href={'#seats/' + s.id}>
      <div className="between">
        <span className="live-label">
          <i /> {t('Next show')}
        </span>
        <span>{tr(dateKey(s.start) === dateKey(d.now) ? t('Today') : dateLabel(s.start))}</span>
      </div>
      <div className="between">
        <strong>
          {tr(clock(s.start))} <span>– {tr(finish(s))}</span>
        </strong>
        <ArrowRight size={20} />
      </div>
      <div className="row">
        <MapPin size={15} />
        {tr(venue.name)} · {tr(hall.name)} · {s.format}
      </div>
      <div className="between">
        <span>
          {t('Standard')} · {tr(money(s.prices.Standard))}
        </span>
        <b>{t('Choose seats')}</b>
      </div>
    </a>
  )
}
function Feature({ movies }: { movies: Movie[] }) {
  const tr = useText()

  const { d, save, t } = useApp()
  const [at, slide] = useState(0)
  const m = movies[at % movies.length],
    saved = d.user?.watchlist.includes(m.id)
  return (
    <section className="hero" aria-label={tr('Featured films')}>
      <Backdrop src={wide(m)} key={m.id} />
      <div className="wrap hero-content">
        <div className="feature-copy" key={m.id}>
          <div className="kicker">{t('Now showing')}</div>
          <h1>{m.title}</h1>
          <div className="meta row">
            <span className="rating">
              <Star size={17} fill="currentColor" />
              {tr(m.score.toFixed(1))}
            </span>
            <i />
            {tr(m.genre)}
            <i />
            {tr(duration(m.runtime))}
            <i />
            {tr(m.language)}
            <span className="cert">{tr(m.rating)}</span>
          </div>
          <p>{tr(m.synopsis)}</p>
          <div className="actions row">
            <a className="btn primary" href={'#film/' + m.id}>
              <Ticket size={20} />
              {t('Book tickets')}
            </a>
            <a className="btn glass" href={'#showtimes/' + m.id}>
              <Clock3 size={19} />
              {t('Showtimes')}
            </a>
            <button
              className="btn glass icon"
              aria-label={tr(saved ? 'Remove featured film from watchlist' : 'Save featured film')}
              title={tr('Watchlist')}
              onClick={() => save(m)}
            >
              {saved ? <BookmarkCheck className="gold" /> : <Bookmark />}
            </button>
          </div>
        </div>
        <NextShow movie={m} />
        <div className="between slider">
          <div className="dots row">
            {movies.map((film, i) => (
              <button
                aria-label={tr('Feature ' + film.title)}
                aria-pressed={i === at}
                className={i === at ? 'on' : ''}
                key={film.id}
                onClick={() => slide(i)}
              />
            ))}
          </div>
          <div className="row controls">
            <span className="index">
              <b>0{at + 1}</b> / 0{movies.length}
            </span>
            <button
              aria-label={tr('Previous featured movie')}
              className="icon circle"
              onClick={() => slide((at + movies.length - 1) % movies.length)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label={tr('Next featured movie')}
              className="icon circle"
              onClick={() => slide((at + 1) % movies.length)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
export function Home() {
  const tr = useText()

  const { d, t } = useApp()
  const [tab, set] = useState(0)
  const recent = useRecent('velora-recent')
  const films = showing(d),
    future = d.movies.filter((m) => m.status === 'soon')
  const rec = [...films].sort((a, b) => rank(d, b).score - rank(d, a).score)
  const collection = [films, future, rec][tab]
  const history = recent.map((r) => d.movies.find((m) => m.id === r)).filter(Boolean) as Movie[]
  const today = dateKey(d.now)
  const upcoming = schedule(d)
    .filter((s) => dateKey(s.start) === today)
    .slice(0, 4)
  return (
    <>
      {!!films.length && <Feature movies={films.slice(0, 4)} />}
      <div className="wrap home">
        <div className="between shelfbar">
          <h2>{t(['Now showing', 'Coming soon', 'For you'][tab])}</h2>
          <div className="tabs row">
            {['Now showing', 'Coming soon', 'For you'].map((name, i) => (
              <button
                key={name}
                aria-pressed={i === tab}
                className={i === tab ? 'selected' : ''}
                onClick={() => set(i)}
              >
                {i === 2 && <Sparkles size={19} />}
                {t(i === 0 ? 'In cinemas' : name)}
              </button>
            ))}
          </div>
          <LinkMore href={['explore', 'soon', 'explore?sort=For+you'][tab]} label={t('View all')} />
        </div>
        <Movies
          shelf
          movies={collection.slice(0, 6)}
          reason={tab === 2 ? (m) => rank(d, m).reason : undefined}
        />
        <a href="#double" className="double-banner">
          <div className="double-heading">
            <span className="kicker">{tr('Double feature')}</span>
            <h2>{tr('Two films, one outing')}</h2>
            <span className="row">
              {tr('Build your itinerary')} <ArrowRight size={18} />
            </span>
          </div>
          <div className="double-art" aria-hidden="true">
            {films.slice(0, 3).map((m) => (
              <img loading="lazy" key={m.id} alt="" src={poster(m)} />
            ))}
          </div>
        </a>
        <div className="promos">
          <a href="#mood">
            <Sparkles />
            <div>
              <h3>MoodMatch</h3>
              <small>{tr('Find a film that fits your mood')}</small>
            </div>
            <ArrowRight />
          </a>
          <a href="#together">
            <UsersRound />
            <div>
              <h3>{tr('Together')}</h3>
              <small>{tr('Plan a night out within your budget')}</small>
            </div>
            <ArrowRight />
          </a>
          <a href="#showtimes">
            <Clock3 />
            <div>
              <h3>TimeMatch</h3>
              <small>{tr('Choose when you need to finish')}</small>
            </div>
            <ArrowRight />
          </a>
        </div>
        {!!upcoming.length && (
          <>
            <div className="between">
              <h2>{tr('Today’s screenings')}</h2>
              <LinkMore href="showtimes" />
            </div>
            <Shows shows={upcoming} />
          </>
        )}
        {[
          { name: 'Recently viewed', list: history },
          { name: 'Your watchlist', list: d.movies.filter((m) => d.user?.watchlist.includes(m.id)) },
          { name: 'Popular now', list: [...films].sort((a, b) => b.score - a.score) },
          {
            name: 'Recently added',
            list: [...films].sort((a, b) => b.release.localeCompare(a.release)),
          },
        ].map(({ name, list }) =>
          list.length ? (
            <section key={name} className="stack">
              <h2>{tr(name)}</h2>
              <Movies shelf movies={list.slice(0, 6)} />
            </section>
          ) : null,
        )}
      </div>
    </>
  )
}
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
  const times = schedule(d)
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
      (f.duration && m.runtime > +f.duration)
    )
      return false
    if (!['cinema', 'date', 'time', 'format', 'price', 'seats'].some((k) => f[k])) return true
    return times.some((s) => {
      if (
        s.movie !== m.id ||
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
    const next = times.filter((s) => s.movie === m.id)
    switch (sort) {
      case 'For you':
        return -rank(d, m).score
      case 'Popularity':
        return -m.score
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
  results.sort((a, b) => value(a) - value(b))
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
function Shows({ shows }: { shows: Screening[] }) {
  const tr = useText()

  const { d, t } = useApp()
  if (!shows.length)
    return (
      <Empty>{tr('No upcoming screenings match this selection. Try another day or cinema.')}</Empty>
    )
  return (
    <div className="shows">
      {shows.map((s) => {
        const { movie: m, hall, venue, left } = context(d, s)
        return (
          <article key={s.id} className="show row">
            <a href={'#film/' + m.id} className="row film-summary">
              <img src={poster(m)} alt="" />
              <div>
                <h3>{m.title}</h3>
                <small>
                  {tr(s.language)} · {s.format} · {tr(m.rating)}
                </small>
              </div>
            </a>
            <div>
              <b>
                {tr(venue.name)} · {tr(hall.name)}
              </b>
              <small>
                {s.trailers} {tr('min trailers included')}
              </small>
            </div>
            <div>
              <strong>
                {tr(clock(s.start))} – {tr(finish(s))}
              </strong>
              <small>{tr(dateLabel(s.start))}</small>
            </div>
            <div>
              <b>{tr(money(s.prices.Standard))}</b>
              <small className={left < 10 ? 'gold' : ''}>
                {tr(
                  left === 1
                    ? 'One seat left'
                    : left
                      ? left + ' seats left'
                      : s.held.length
                        ? 'Fully held'
                        : 'Sold out',
                )}
              </small>
            </div>
            {left ? (
              <a className="btn" href={'#seats/' + s.id}>
                {t('Choose seats')}
                <ChevronRight size={16} />
              </a>
            ) : (
              <button className="btn" disabled>
                {tr('Unavailable')}
              </button>
            )}
          </article>
        )
      })}
    </div>
  )
}
function Schedule({ movie, venue }: { movie?: string; venue?: string }) {
  const tr = useText()

  const { d, query } = useApp()
  const key = 'schedule-' + (movie || 'all') + '-' + (venue || 'all') + '-' + (d.user?.id || 'guest')
  const [mid, pick] = useRemember(key + '-movie', movie || ''),
    [vid, set] = useRemember(key + '-venue', venue || d.user?.prefs.branch || '')
  const all = schedule(d).filter(
    (s) => (!mid || mid === s.movie) && (!vid || context(d, s).venue.id === vid),
  )
  const [date, select] = useRemember(
      key + '-date',
      query.get('date') || dateKey(all[0]?.start || d.now),
    ),
    [from, start] = useRemember(key + '-from', ''),
    [until, end] = useRemember(key + '-until', '')
  const results = all.filter((s) => dateKey(s.start) === date && fits(s, from, until))
  const next = all.find((s) => dateKey(s.start) > date && fits(s, from, until))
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
          {results.length} {tr('screenings · Sri Lanka time · Standard adult prices')}
        </small>
        {!results.length && next && (
          <button className="link" onClick={() => select(dateKey(next.start))}>
            {tr('Next show ·')} {tr(dateLabel(next.start))}
          </button>
        )}
      </div>
      <Shows shows={results} />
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
                {tr('Directed by')} {m.director} {tr('· Starring')} {m.cast}
              </p>
              <p>
                {tr('Released')} {tr(dateLabel(m.release, true))} {tr('· Subtitles in')}{' '}
                {tr(m.subtitles)}
              </p>
              {shows.length > 0 && (
                <p>
                  {tr([...new Set(shows.map((s) => s.format))].join(' / '))} {tr('· From')}{' '}
                  {tr(money(Math.min(...shows.map((s) => s.prices.Standard))))} {tr('per adult')}
                </p>
              )}
              <small>{tr(m.credits)}</small>
            </details>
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
  const results = d.venues.filter(
    (v) =>
      (v.name + ' ' + tr(v.name)).toLowerCase().includes(q.toLowerCase()) && v.amenities.includes(tag),
  )
  if (v)
    return (
      <Page
        title={tr(v.name)}
        eyebrow={tr('VELORA Cinemas')}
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
    <Page title={tr('Cinemas')} eyebrow={tr('Our locations')}>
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
          label={tr('Amenities')}
          all={tr('All')}
          options={['Step-free entry', 'Premium', '3D', 'Parking']}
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
              {tr(v.open ? count(v.id) + ' halls' : 'Closed')} · {tr(v.amenities)}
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
    Fearless: 'Horror',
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
            m.genre === moods[mood] &&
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
  const initial = dateKey(d.now + (clock(d.now) >= '18:30' ? day : 0))
  const [f, set] = useRemember<Filters>('planner-' + id, {
    date: initial,
    last: initial,
    from: '17:00',
    until: '21:00',
    venue: '',
    people: 4,
    children: 0,
    budget: 4500,
    movie: '',
  })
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
