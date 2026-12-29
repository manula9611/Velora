'use client'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Info,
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
  range,
  smartSeat,
  Filters,
  Plan,
} from '../lib/model'
import {
  useApp,
  Movies,
  Page,
  Empty,
  Field,
  Select,
  Dates,
  copy,
  poster,
  wide,
  days,
  schedule,
  go,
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
function Feature({ movies }: { movies: Movie[] }) {
  const { d, save, t } = useApp()
  const [at, slide] = useState(0)
  const m = movies[at % movies.length],
    saved = d.user?.watchlist.includes(m.id)
  return (
    <section className="hero" aria-label="Featured films">
      <img className="hero-img" src={wide(m)} key={m.id} alt="" fetchPriority="high" />
      <div className="wrap hero-content">
        <div className="feature-copy" key={m.id}>
          <div className="kicker">Featured movie</div>
          <h1>{m.title}</h1>
          <div className="meta row">
            <span className="rating">
              <Star size={17} fill="currentColor" />
              {m.score.toFixed(1)}
            </span>
            <i />
            {m.genre}
            <i />
            {duration(m.runtime)}
            <i />
            {m.language}
            <span className="cert">{m.rating}</span>
          </div>
          <p>{m.synopsis}</p>
          <div className="actions row">
            <a className="btn primary" href={'#showtimes/' + m.id}>
              <Ticket size={20} />
              {t('Book tickets')}
            </a>
            <a className="btn glass" href={'#film/' + m.id}>
              <Info size={19} />
              {t('More info')}
            </a>
            <button
              className="btn glass icon"
              aria-label={saved ? 'Remove featured film from watchlist' : 'Save featured film'}
              title="Watchlist"
              onClick={() => save(m)}
            >
              {saved ? <BookmarkCheck className="gold" /> : <Bookmark />}
            </button>
          </div>
        </div>
        <div className="between slider">
          <div className="dots row">
            {movies.map((film, i) => (
              <button
                aria-label={'Feature ' + film.title}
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
              aria-label="Previous featured movie"
              className="icon circle"
              onClick={() => slide((at + movies.length - 1) % movies.length)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next featured movie"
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
  const { d, t } = useApp()
  const [tab, set] = useState(0)
  const recent = useRecent('velora-recent')
  const films = showing(d),
    future = d.movies.filter((m) => m.status === 'soon')
  const rec = [...films].sort((a, b) => rank(d, b).score - rank(d, a).score)
  const collection = [films, future, rec][tab]
  const history = recent.map((r) => d.movies.find((m) => m.id === r)).filter(Boolean) as Movie[]
  const upcoming = schedule(d)
    .filter((s) => dateKey(s.start) === dateKey(d.now))
    .slice(0, 4)
  return (
    <>
      {!!films.length && <Feature movies={films.slice(0, 4)} />}
      <div className="wrap home">
        <div className="between shelfbar">
          <div className="tabs row">
            {['Now showing', 'Coming soon', 'For you'].map((name, i) => (
              <button key={name} className={i === tab ? 'selected' : ''} onClick={() => set(i)}>
                {i === 2 && <Sparkles size={19} />}
                {t(name)}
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
        <div className="promos">
          <a href="#mood">
            <Sparkles />
            <div>
              <h3>MoodMatch</h3>
              <small>Find a film that fits your mood</small>
            </div>
            <ArrowRight />
          </a>
          <a href="#together">
            <UsersRound />
            <div>
              <h3>Together</h3>
              <small>Plan a night out within your budget</small>
            </div>
            <ArrowRight />
          </a>
          <a href="#showtimes">
            <Clock3 />
            <div>
              <h3>TimeMatch</h3>
              <small>Choose when you need to finish</small>
            </div>
            <ArrowRight />
          </a>
        </div>
        {!!upcoming.length && (
          <>
            <div className="between">
              <h2>Today’s screenings</h2>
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
              <h2>{name}</h2>
              <Movies shelf movies={list.slice(0, 6)} />
            </section>
          ) : null,
        )}
      </div>
    </>
  )
}
export function Explore() {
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
    <Select label={label} value={f[key] || ''} options={options} all={all} on={(v) => change(key, v)} />
  )
  const visible = d.movies.filter((m) => m.status === 'showing' || m.status === 'soon')
  const results = visible.filter((m) => {
    if (
      (mode === 'Now showing' && m.status !== 'showing') ||
      (mode === 'Coming soon' && m.status !== 'soon')
    )
      return false
    if (
      ![m.title, m.cast, m.genre, m.director].join(' ').toLowerCase().includes(q.trim().toLowerCase())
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
    ? d.venues.filter((v) => v.name.toLowerCase().includes(q.trim().toLowerCase()))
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
              aria-label="Search films"
              placeholder="Search by title, actor or genre"
              onChange={(e) => setQ(e.target.value)}
            />
            {!q && <Search />}
          </div>
          <button className="btn" onClick={() => expand(!more)}>
            <SlidersHorizontal />
            Filters {open.length || ''}
          </button>
        </div>
        <div className="fields">
          <Select
            label="Status"
            value={mode}
            on={setMode}
            options={['All films', 'Now showing', 'Coming soon']}
          />
          {inputs('genre', 'Genre', d.genres, 'All genres')}
          {inputs('language', 'Language', languages)}
          {inputs('cinema', 'Cinema', branches(d), 'All cinemas')}
          <Select
            label="Sort by"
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
              <Field label="Starts after">
                <input
                  type="time"
                  value={f.time || ''}
                  onChange={(e) => change('time', e.target.value)}
                />
              </Field>
              {['duration', 'price', 'seats'].map((k, i) => (
                <Field key={k} label={['Max minutes', 'Max LKR per adult', 'Seats available'][i]}>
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
                {k} · {d.venues.find((b) => b.id === v)?.name || v} ×
              </button>
            ))}
            <button className="link" onClick={() => filter({})}>
              Clear all
            </button>
          </div>
        )}
      </div>
      {!!venues.length && (
        <div className="row wraprow">
          {venues.map((v) => (
            <a href={'#cinemas/' + v.id} key={v.id} className="btn">
              <MapPin />
              {v.name}
            </a>
          ))}
        </div>
      )}
      <div aria-live="polite" className="muted">
        {results.length} films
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
              Reset filters
            </button>
          }
        >
          No results.{' '}
          {open.length
            ? 'Try removing the ' + open.at(-1)?.[0] + ' filter.'
            : 'Try another title or check the spelling.'}
        </Empty>
      )}
    </Page>
  )
}
function Shows({ shows }: { shows: Screening[] }) {
  const { d, t } = useApp()
  if (!shows.length)
    return <Empty>No upcoming screenings match this selection. Try another day or cinema.</Empty>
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
                  {s.language} · {s.format} · {m.rating}
                </small>
              </div>
            </a>
            <div>
              <b>
                {venue.name} · {hall.name}
              </b>
              <small>{s.trailers} min trailers included</small>
            </div>
            <div>
              <strong>
                {clock(s.start)} – {finish(s)}
              </strong>
              <small>{dateLabel(s.start)}</small>
            </div>
            <div>
              <b>{money(s.prices.Standard)}</b>
              <small className={left < 10 ? 'gold' : ''}>
                {left ? left + ' seats left' : s.held.length ? 'Fully held' : 'Sold out'}
              </small>
            </div>
            {left ? (
              <a className="btn" href={'#seats/' + s.id}>
                {t('Choose seats')}
                <ChevronRight size={16} />
              </a>
            ) : (
              <button className="btn" disabled>
                Unavailable
              </button>
            )}
          </article>
        )
      })}
    </div>
  )
}
function Schedule({ movie, venue }: { movie?: string; venue?: string }) {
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
        <Field label="Screening date">
          <input
            type="date"
            min={dateKey(d.now)}
            value={date}
            onChange={(e) => select(e.target.value)}
          />
        </Field>
        {!movie && (
          <Select
            label="Movie"
            value={mid}
            on={pick}
            all="All movies"
            options={showing(d).map((m) => [m.id, m.title])}
          />
        )}
        {!venue && (
          <Select label="Cinema" value={vid} on={set} options={branches(d)} all="All cinemas" />
        )}
        <Field label="Earliest start">
          <input type="time" value={from} onChange={(e) => start(e.target.value)} />
        </Field>
        <Field label="Finish by">
          <input type="time" value={until} onChange={(e) => end(e.target.value)} />
        </Field>
      </div>
      <div className="between wraprow">
        <small>{results.length} screenings · Sri Lanka time · Standard adult prices</small>
        {!results.length && next && (
          <button className="link" onClick={() => select(dateKey(next.start))}>
            Next show · {dateLabel(next.start)}
          </button>
        )}
      </div>
      <Shows shows={results} />
    </div>
  )
}
export function SchedulePage() {
  const { id, d } = useApp()
  const m = d.movies.find((m) => m.id === id)
  return (
    <Page
      title={m?.title || 'Showtimes'}
      eyebrow={m ? 'Choose a showtime' : 'Plan your visit'}
      actions={
        <a className="btn" href="#together">
          <UsersRound />
          Together
        </a>
      }
    >
      {m && (
        <a className="link" href={'#film/' + id}>
          Movie details
        </a>
      )}
      <Schedule movie={m?.id} />
    </Page>
  )
}
export function Film() {
  const { id, d, save, toast } = useApp()
  const m = d.movies.find((m) => m.id === id)
  useRecent('velora-recent', m?.id)
  if (!m) return <Empty>Film unavailable.</Empty>
  const saved = d.user?.watchlist.includes(m.id)
  const shows = schedule(d).filter((s) => s.movie === id)
  const similar = showing(d)
    .filter((f) => f.id !== id)
    .sort((a, b) => Number(b.genre === m.genre) - Number(a.genre === m.genre))
  return (
    <>
      <section className="detail">
        <img className="hero-img" src={wide(m)} alt="" />
        <div className="wrap row">
          <img className="detailposter" src={poster(m)} alt="" />
          <div className="stack">
            <div className="kicker">{m.status === 'soon' ? 'Coming soon' : 'Movie details'}</div>
            <h1>{m.title}</h1>
            <div className="meta row wraprow">
              {m.score > 0 && (
                <span className="rating">
                  <Star size={16} fill="currentColor" />
                  {m.score.toFixed(1)}
                </span>
              )}
              {m.genre} · {duration(m.runtime)} · {m.language} <span className="cert">{m.rating}</span>
            </div>
            <p>{m.synopsis}</p>
            <details>
              <summary>Cast & details</summary>
              <p>
                Directed by {m.director} · Starring {m.cast}
              </p>
              <p>
                Released {dateLabel(m.release, true)} · Subtitles in {m.subtitles}
              </p>
              {shows.length > 0 && (
                <p>
                  {[...new Set(shows.map((s) => s.format))].join(' / ')} · From{' '}
                  {money(Math.min(...shows.map((s) => s.prices.Standard)))} per adult
                </p>
              )}
              <small>{m.credits}</small>
            </details>
            <div className="row wraprow">
              <button className="btn glass" onClick={() => save(m)}>
                {saved ? <BookmarkCheck /> : <Bookmark />}
                {saved ? 'Saved' : 'Watchlist'}
              </button>
              <button className="btn glass" onClick={() => copy('film/' + id, toast)}>
                <Share2 />
                Share
              </button>
            </div>
          </div>
        </div>
      </section>
      <div className="wrap page stack">
        {m.status === 'soon' ? (
          <Empty>Opens {dateLabel(m.release, true)}. Save to your watchlist for release alerts.</Empty>
        ) : (
          <>
            <h2>Showtimes</h2>
            <Schedule movie={m.id} />
          </>
        )}
        <h2>More to explore</h2>
        <Movies shelf movies={similar.slice(0, 6)} />
      </div>
    </>
  )
}
export function Venues() {
  const { d, id, act, login, toast } = useApp()
  const [q, type] = useState(''),
    [tag, filter] = useState('')
  const v = d.venues.find((b) => b.id === id)
  const count = (id: string) => d.halls.filter((h) => h.venue === id).length
  const results = d.venues.filter(
    (v) => v.name.toLowerCase().includes(q.toLowerCase()) && v.amenities.includes(tag),
  )
  if (v)
    return (
      <Page
        title={v.name}
        eyebrow="VELORA Cinemas"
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
            {d.user?.prefs.branch === v.id ? 'Preferred cinema' : 'Set as preferred'}
          </button>
        }
      >
        <div className="panel stack">
          <h3>{v.address}</h3>
          <p>
            {count(v.id)} halls · {v.amenities}
          </p>
          <details>
            <summary>Access details</summary>
            <p>
              Use the main entrance for the ticket desk. Wheelchair and companion positions are marked
              in the seat map for each hall.
            </p>
          </details>
        </div>
        {v.open ? (
          <Schedule venue={id} />
        ) : (
          <Empty
            action={
              <a className="btn" href="#cinemas">
                Other cinemas
              </a>
            }
          >
            Temporarily closed.
          </Empty>
        )}
      </Page>
    )
  return (
    <Page title="Cinemas" eyebrow="Our locations">
      <div className="fields">
        <Field label="Town">
          <input
            type="search"
            placeholder="Search by town"
            value={q}
            onChange={(e) => type(e.target.value)}
          />
        </Field>
        <Select
          label="Amenities"
          all="All"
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
            <h2>{v.name}</h2>
            <p>{v.address}</p>
            <small>
              {v.open ? count(v.id) + ' halls' : 'Closed'} · {v.amenities}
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
              Clear filters
            </button>
          }
        >
          No cinemas found.
        </Empty>
      )}
    </Page>
  )
}

export function Mood() {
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
    <Page title="MoodMatch" eyebrow="How are you feeling?">
      <div className="row wraprow">
        {Object.keys(moods).map((k) => (
          <button key={k} className={'chip ' + (k === mood ? 'active' : '')} onClick={() => pick(k)}>
            {k}
          </button>
        ))}
      </div>
      <div className="fields">
        <Select
          label="Date"
          options={days(d.now).map((k) => [k, dateLabel(k)])}
          value={date}
          on={select}
        />
        <Select label="Language" options={languages} value={lang} on={speak} all="All languages" />
        <Select
          label="Age rating"
          options={['G', 'PG', '12+', '16+']}
          all="Any"
          value={age}
          on={setAge}
        />
        <Field label="Finish by">
          <input type="time" value={until} onChange={(e) => end(e.target.value)} />
        </Field>
        <Field label="Max LKR per person">
          <input type="number" min={1} value={budget} onChange={(e) => limit(e.target.value)} />
        </Field>
      </div>
      {same.length ? (
        <>
          <div className="panel stack">
            <div className="row gold">
              <Sparkles />
              Why {context(d, same[0]).movie.title}?
            </div>
            <p>
              {moods[mood]} fits your {mood.toLowerCase()} mood.{' '}
              {rank(d, context(d, same[0]).movie).reason}. This screening finishes at {finish(same[0])}.
            </p>
          </div>
          <Shows shows={same} />
        </>
      ) : (
        <Empty
          action={
            next ? (
              <button className="btn" onClick={() => select(dateKey(next.start))}>
                Try {dateLabel(next.start)}
              </button>
            ) : null
          }
        >
          No {moods[mood].toLowerCase()} screenings fit these filters.
        </Empty>
      )}
    </Page>
  )
}
export function Together() {
  const { d, id, path, act, toast, login } = useApp()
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
    api<Plan>('groups/' + id)
      .then((v) => {
        load(v)
        set(v.filters)
      })
      .catch((e) => fail(message(e)))
  }, [id])
  function change(k: keyof Filters, v: string | number) {
    set({ ...f, [k]: v, ...(k === 'date' && v > f.last ? { last: String(v) } : {}) })
  }
  const results = useMemo(
    () =>
      schedule(d)
        .flatMap((s) => {
          const { hall, venue, movie } = context(d, s)
          if (
            (f.venue && venue.id !== f.venue) ||
            (f.movie && movie.id !== f.movie) ||
            dateKey(s.start) < f.date ||
            dateKey(s.start) > f.last ||
            !fits(s, f.from, f.until)
          )
            return []
          const q = smartSeat(hall, s, f.people, f.budget, f.children, 'Value')
          return q ? [{ s, q, hall, venue, movie }] : []
        })
        .sort(
          (a, b) =>
            a.q.total - b.q.total ||
            Number(b.movie.id === 'm0' && b.hall.id === 'v0h1') -
              Number(a.movie.id === 'm0' && a.hall.id === 'v0h1') ||
            a.s.start - b.s.start,
        )
        .slice(0, 3),
    [d, f],
  )
  const save = async () => {
    const saved = await act<Plan>('groups', f)
    if (saved) {
      load(saved)
      await copy('shared/' + saved.id, toast)
    }
  }
  if (id && !plan)
    return (
      <Page title="Together">
        <Empty>{error || 'Loading plan…'}</Empty>
      </Page>
    )
  return (
    <Page
      title="Together"
      eyebrow={shared ? 'Shared plan · Read only' : 'Plan a group visit'}
      actions={
        !shared && results.length ? (
          <button className="btn" onClick={() => (d.user ? save() : login(save))}>
            <Share2 />
            Save & share
          </button>
        ) : null
      }
    >
      {shared ? (
        <p>
          {f.people} guests · {money(f.budget)} budget · {dateLabel(f.date)} – {dateLabel(f.last)} ·{' '}
          {f.from} – {f.until}
        </p>
      ) : (
        <div className="panel stack">
          <div className="fields">
            {(['people', 'children', 'budget'] as const).map((key, i) => (
              <Field label={['Guests', 'Children included', 'Group budget · LKR'][i]} key={key}>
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
              label="Cinema"
              value={f.venue}
              all="All cinemas"
              options={branches(d)}
              on={(v) => change('venue', v)}
            />
            <Select
              label="Movie"
              value={f.movie}
              all="All movies"
              options={showing(d).map((m) => [m.id, m.title])}
              on={(v) => change('movie', v)}
            />
          </div>
          <div className="fields">
            {(['date', 'last', 'from', 'until'] as const).map((key, i) => (
              <Field label={['From date', 'To date', 'Earliest start', 'Finish by'][i]} key={key}>
                <input
                  type={i < 2 ? 'date' : 'time'}
                  min={i === 0 ? dateKey(d.now) : i === 1 ? f.date : undefined}
                  value={f[key]}
                  onChange={(e) => change(key, e.target.value)}
                />
              </Field>
            ))}
          </div>
          <small>
            Links share your filters for 48 hours. Revoke them in your account. Plans do not reserve
            seats.
          </small>
        </div>
      )}
      {plan && !shared && (
        <div className="between panel wraprow">
          <a className="link" href={'#shared/' + plan.id}>
            Open saved plan
          </a>
          <button className="btn" onClick={() => copy('shared/' + plan.id, toast)}>
            Copy link
          </button>
        </div>
      )}
      <h2>Seats together</h2>
      <div className="cards">
        {results.map(({ s, movie, venue, hall, q }) => (
          <article className="panel stack" key={s.id}>
            <div className="film-summary row">
              <img src={poster(movie)} alt="" />
              <div>
                <h3>{movie.title}</h3>
                <small>
                  {venue.name} · {hall.name}
                </small>
              </div>
            </div>
            <p>
              {dateLabel(s.start)} · {clock(s.start)} – {finish(s)}
            </p>
            <b className="gold">{q.seats.join(' · ')}</b>
            <div>
              <h2>{money(q.total)}</h2>
              <small>
                {money(q.total / f.people)} each · {money(f.budget - q.total)} left
              </small>
            </div>
            {f.until && (
              <small>
                {(localDate(dateKey(s.start), f.until) + (f.until < f.from ? day : 0) - s.end) / 60000}{' '}
                minutes to spare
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
              Review seats <ArrowRight />
            </a>
          </article>
        ))}
      </div>
      {!results.length && (
        <Empty
          action={
            !shared && (
              <button className="btn" onClick={() => change('from', '')}>
                Try earlier shows
              </button>
            )
          }
        >
          No single row fits your group within these limits. Try another time or date.
        </Empty>
      )}
    </Page>
  )
}
