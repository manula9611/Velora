'use client'
import { useText } from './i18n'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Info,
  MapPin,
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
  duration,
  finish,
  money,
} from '../lib/model'
import {
  useApp,
  Movies,
  Backdrop,
  Empty,
  upcomingByFilm,
  thumbnail,
  wide,
  schedule,
  useRecent,
  LinkMore,
} from './shared'
const featureOrder = new Map(['lk02', 'lk01', 'lk00', 'lk03'].map((id, i) => [id, i]))
const byProgramme = new WeakMap<Data, Movie[]>()
export function showing(d: Data) {
  // The feature, shelf and filters all read the same programme until the next refresh.
  const cached = byProgramme.get(d)
  if (cached) return cached
  const next = upcomingByFilm(d)
  const films = d.movies
    .filter((m) => m.status === 'showing')
    .sort(
      (a, b) =>
        Number(next.has(b.id)) - Number(next.has(a.id)) ||
        (featureOrder.get(a.id) ?? 4) - (featureOrder.get(b.id) ?? 4),
    )
  byProgramme.set(d, films)
  return films
}
export function rank(d: Data, m: Movie) {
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
            : 'Now showing',
  }
}
function NextShow({ movie }: { movie: Movie }) {
  const tr = useText()

  const { d, t } = useApp()
  const s = upcomingByFilm(d).get(movie.id)
  if (!s) return null
  const { venue, hall } = context(d, s)
  return (
    <a className={s.seller ? 'quick-show listed' : 'quick-show'} href={'#seats/' + s.id}>
      <div className="between">
        <span className="live-label">
          <i /> {t('Next show')}
        </span>
        <span>{tr(dateKey(s.start) === dateKey(d.now) ? t('Today') : dateLabel(s.start))}</span>
      </div>
      <div className="between">
        <strong>
          {tr(clock(s.start))} {movie.runtime > 0 && <span>– {tr(finish(s))}</span>}
        </strong>
        <ArrowRight size={20} />
      </div>
      <div className="row">
        <MapPin size={15} />
        {tr(venue.name)} · {!s.seller && <>{tr(hall.name)} · </>}
        {s.format}
      </div>
      <div className="between">
        <span>
          {s.seller
            ? tr('From {amount}', { amount: tr(money(s.prices.Standard)) })
            : t('Standard') + ' · ' + tr(money(s.prices.Standard))}
        </span>
        <b>{t('Choose seats')}</b>
      </div>
    </a>
  )
}
export function Feature({ movies, opening }: { movies: Movie[]; opening?: ReactNode }) {
  const tr = useText()

  const app = useApp()
  const [at, slide] = useState(0)
  if (opening)
    return (
      <section className="hero">
        <Backdrop src="/art/wide-102.webp" />
        <div className="wrap hero-content">{opening}</div>
      </section>
    )
  if (!movies.length) return null
  const { d, save, t } = app
  const m = movies[at % movies.length],
    saved = d.user?.watchlist.includes(m.id)
  return (
    <section className="hero" aria-label={tr('Featured films')}>
      <Backdrop src={wide(m)} />
      <div className="wrap hero-content">
        <div className="feature-copy" key={m.id}>
          <div className="kicker">
            {t('Now showing')} · {tr(d.venues.some((v) => v.source) ? 'Sri Lanka' : 'Demo screening')}
          </div>
          <h1>{m.title}</h1>
          <div className="meta row">
            {m.score > 0 && (
              <>
                <span className="rating">
                  <Star size={17} fill="currentColor" />
                  {tr(m.score.toFixed(1))}
                </span>
                <i />
              </>
            )}
            {tr(m.genre)}
            <i />
            {tr(duration(m.runtime))}
            <i />
            {tr(m.language)}
            {m.rating !== 'TBC' && <span className="cert">{tr(m.rating)}</span>}
          </div>
          <p>{tr(m.synopsis)}</p>
          <div className="actions row">
            <a
              className="btn primary"
              href={upcomingByFilm(d).has(m.id) ? '#showtimes/' + m.id : '#showtimes'}
            >
              <Ticket size={20} />
              {t('Book tickets')}
            </a>
            <a className="btn glass" href={'#film/' + m.id}>
              <Info size={19} />
              {tr('Details')}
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
export function Home({ firstVisit }: { firstVisit: boolean }) {
  const { d, t } = useApp()
  const [tab, set] = useState(0)
  // Let the featured show paint before laying out the shelf on small screens.
  // Returning to the page needs the full list immediately for scroll restoration.
  const [ready, setReady] = useState(() => !firstVisit || !matchMedia('(max-width: 767px)').matches)
  useEffect(() => {
    if (!ready) setReady(true)
  }, [ready])
  const films = showing(d)
  const collection =
    tab === 1
      ? d.movies.filter((m) => m.status === 'soon')
      : tab === 2
        ? [...films].sort((a, b) => rank(d, b).score - rank(d, a).score)
        : films
  return (
    <>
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
        {ready ? (
          <>
            <Movies
              shelf
              movies={collection.slice(0, 6)}
              reason={tab === 2 ? (m) => rank(d, m).reason : undefined}
            />
            <Outings films={films} firstVisit={firstVisit} />
          </>
        ) : (
          <div className="pending-shelf" aria-hidden="true" />
        )}
      </div>
    </>
  )
}
function useNearViewport(initial: boolean, margin: number) {
  const anchor = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(initial)
  useEffect(() => {
    if (ready) return
    if (!anchor.current || !('IntersectionObserver' in window)) {
      setReady(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setReady(true)
          observer.disconnect()
        }
      },
      { rootMargin: margin + 'px 0px' },
    )
    observer.observe(anchor.current)
    return () => observer.disconnect()
  }, [ready, margin])
  return { anchor, ready, reveal: () => setReady(true) }
}
function Outings({ films, firstVisit }: { films: Movie[]; firstVisit: boolean }) {
  const tr = useText()
  // Keep the next link in the tab order. Its artwork and the panels below it
  // can wait until the reader scrolls near the banner or focuses the link.
  const { anchor, ready, reveal } = useNearViewport(
    !firstVisit || !matchMedia('(max-width: 767px)').matches,
    300,
  )
  return (
    <>
      <a href="#double" className="double-banner" onFocus={reveal}>
        <div className="double-heading">
          <span className="kicker">{tr('Double feature')}</span>
          <h2>{tr('Two films, one outing')}</h2>
          <span className="row">
            {tr('Build your itinerary')} <ArrowRight size={18} />
          </span>
        </div>
        {ready && (
          <div className="double-art" aria-hidden="true">
            {films.slice(0, 3).map((m) => (
              <img
                loading="lazy"
                decoding="async"
                fetchPriority="low"
                key={m.id}
                alt=""
                src={thumbnail(m)}
              />
            ))}
          </div>
        )}
      </a>
      {ready ? (
        <MoreFilms films={films} />
      ) : (
        <div ref={anchor} className="more-films" aria-hidden="true" />
      )}
    </>
  )
}
function MoreFilms({ films }: { films: Movie[] }) {
  const tr = useText()
  const { anchor, ready, reveal } = useNearViewport(false, 500)
  return (
    <>
      <div className="promos" onFocus={reveal}>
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

      {ready ? (
        <Recommendations films={films} />
      ) : (
        <div ref={anchor} className="more-films" aria-hidden="true" />
      )}
    </>
  )
}
function Recommendations({ films }: { films: Movie[] }) {
  const tr = useText()
  const { d } = useApp()
  const recent = useRecent('velora-recent')
  const history = recent.map((r) => d.movies.find((m) => m.id === r)).filter(Boolean) as Movie[]
  const demand = new Map<string, number>()
  const today = dateKey(d.now)
  const upcoming: Screening[] = []
  for (const s of schedule(d)) {
    demand.set(s.movie, (demand.get(s.movie) || 0) + s.sold.length)
    if (upcoming.length < 4 && dateKey(s.start) === today) upcoming.push(s)
  }

  return (
    <>
      {' '}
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
        {
          name: 'Popular now',
          list: films
            .filter((m) => demand.get(m.id))
            .sort((a, b) => demand.get(b.id)! - demand.get(a.id)!),
        },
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
    </>
  )
}
export function Shows({ shows }: { shows: Screening[] }) {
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
              <img loading="lazy" decoding="async" fetchPriority="low" src={thumbnail(m)} alt="" />
              <div>
                <h3>{m.title}</h3>
                <small>
                  {tr(s.language)} · {s.format}
                  {m.rating !== 'TBC' && <> · {tr(m.rating)}</>}
                </small>
              </div>
            </a>
            <div>
              <b>
                {tr(venue.name)}
                {!s.seller && <> · {tr(hall.name)}</>}
              </b>
              <small>
                {s.seller ? (
                  tr(hall.name)
                ) : (
                  <>
                    {s.trailers} {tr('min trailers included')}
                  </>
                )}
              </small>
            </div>
            <div>
              <strong>
                {tr(clock(s.start))}
                {m.runtime > 0 && <> – {tr(finish(s))}</>}
              </strong>
              <small>{tr(dateLabel(s.start))}</small>
            </div>
            <div>
              <b>
                {s.seller
                  ? tr('From {amount}', { amount: tr(money(s.prices.Standard)) })
                  : tr(money(s.prices.Standard))}
              </b>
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
            {left > 0 && venue.open ? (
              <a className="btn primary" href={'#seats/' + s.id}>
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
