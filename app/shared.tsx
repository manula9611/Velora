'use client'
import { useText, translate } from './i18n'
import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react'
import { Star, Bookmark, BookmarkCheck, X, ArrowRight, Clapperboard, Clock3 } from 'lucide-react'
import { nextScreenings } from '../lib/planning'
import {
  clock,
  context,
  Data,
  Movie,
  Screening,
  dateKey,
  day,
  dateLabel,
  duration,
  range,
  Prefs,
} from '../lib/model'
export async function api<T = unknown>(path: string, payload?: object): Promise<T> {
  const r = await fetch('/api/' + path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(payload ? 45000 : 25000),
    ...(payload
      ? {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-velora': '1' },
          body: JSON.stringify(payload),
        }
      : {}),
  })
  const data = await r.json()
  if (!r.ok) throw new Error(data.error || 'Request failed.')
  return data
}
export function go(path: string) {
  window.location.hash = path
}
export const poster = (m: Movie) =>
  m.posterId ? '/api/artwork/' + m.posterId : m.art < 0 ? '/icon.svg' : '/art/film-' + m.art + '.webp'
export const thumbnail = (m: Movie) =>
  m.posterId || m.art < 0 ? poster(m) : '/responsive/film-' + m.art + '.webp'
export const wide = (m: Movie) =>
  m.backdropId
    ? '/api/artwork/' + m.backdropId
    : ((m.art >= 0 && m.art < 4) || (m.art >= 100 && m.art <= 103)) && !m.posterId
      ? '/art/wide-' + m.art + '.webp'
      : poster(m)
// Seat previews and programme cards never need the full desktop backdrop.
export function previewArt(m: Movie) {
  const src = wide(m)
  return src.startsWith('/art/wide-') ? src.replace('/art/wide-', '/responsive/preview-') : src
}
// The portrait crop needs fewer pixels. Keep staff uploads on the artwork route.
export function Backdrop({ src }: { src: string }) {
  const mobile = src.startsWith('/art/wide-')
    ? src.replace('/art/', '/responsive/').replace('.webp', '.avif')
    : undefined
  return (
    <picture>
      {mobile && <source media="(max-width: 767px)" type="image/avif" srcSet={mobile} />}
      <img className="hero-img" fetchPriority="high" alt="" src={src} />
    </picture>
  )
}
export function days(now: number) {
  return range(7).map((i) => dateKey(now + i * day))
}
const nextBySnapshot = new WeakMap<Data, ReturnType<typeof nextScreenings>>()
export function upcomingByFilm(d: Data) {
  let index = nextBySnapshot.get(d)
  if (!index) {
    index = nextScreenings(d)
    nextBySnapshot.set(d, index)
  }
  return index
}
export function schedule(d: Data) {
  return d.shows.filter((s) => !s.cancelled && !s.withdrawn && s.start > d.now)
}
export function message(e: unknown) {
  return e instanceof Error && e.name !== 'TimeoutError' && e.message !== 'Failed to fetch'
    ? e.message
    : 'Unable to connect. Check your connection and retry.'
}
export type Act = <T = boolean>(path: string, body: object, quiet?: boolean) => Promise<T | undefined>
export type App = {
  d: Data
  path: string
  id: string
  query: URLSearchParams
  now: number
  busy: boolean
  refresh: () => Promise<Data>
  act: Act
  toast: (msg: string, undo?: () => void) => void
  login: (done?: () => void) => void
  theme: string
  appearance: (prefs: Prefs) => void
  language: import('./i18n').Language
  setLanguage: (next: import('./i18n').Language) => void
  t: (k: string) => string
  save: (m: Movie) => void
}
export const AppContext = createContext<App | null>(null)
export const useApp = () => useContext(AppContext)!
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const tr = useText()

  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={tr(title)}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="stack">
        <div className="between">
          <h2>{tr(title)}</h2>
          <button className="icon" aria-label={tr('Close')} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Brand() {
  const tr = useText()

  return (
    <a href="#home" className="brand" aria-label={tr('Velora home')}>
      <svg viewBox="0 0 40 34" width="38" height="34" fill="currentColor" aria-hidden>
        <path d="M0 1h9l11 22L31 1h9L23.5 33h-7zM13.6 1h12.8L20 14z" />
      </svg>
      VELORA
    </a>
  )
}
export function Page({
  title,
  eyebrow,
  actions,
  children,
  narrow = false,
}: {
  title: string
  eyebrow?: string
  actions?: ReactNode
  children: ReactNode
  narrow?: boolean
}) {
  const tr = useText()

  return (
    <section className={'wrap page stack ' + (narrow ? 'narrow' : '')}>
      <div className="between wraprow">
        <div>
          {eyebrow && <div className="kicker">{tr(eyebrow)}</div>}
          <h1>{tr(title)}</h1>
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty stack">
      <Clapperboard size={30} />
      <p>{children}</p>
      {action}
    </div>
  )
}
function Poster({
  m,
  reason,
  next,
  artwork,
}: {
  m: Movie
  reason?: string
  next?: Screening
  artwork: boolean
}) {
  const tr = useText()

  const { d, save } = useApp()
  const saved = d.user?.watchlist.includes(m.id)
  return (
    <article className="poster">
      <a href={'#film/' + m.id}>
        <div className="cover">
          {artwork && (
            <picture>
              {!m.posterId && <source media="(max-width: 767px)" srcSet={thumbnail(m)} />}
              <img loading="lazy" decoding="async" fetchPriority="low" alt="" src={poster(m)} />
            </picture>
          )}
          {m.score > 0 && (
            <span className="poster-score">
              <Star fill="currentColor" size={12} /> <b>{tr(m.score.toFixed(1))}</b>
            </span>
          )}
        </div>
        <h3>{m.title}</h3>
        <small>
          {tr(m.genre)} <i />{' '}
          {tr(
            m.status === 'soon'
              ? 'Opens ' + dateLabel(m.release).replace(/^\S+\s+/, '')
              : duration(m.runtime),
          )}
        </small>
        {reason && <p className="gold small">{tr(reason)}</p>}
      </a>
      {next && (
        <a
          className="poster-next"
          title={tr('Choose seats at {cinema}', { cinema: context(d, next).venue.name })}
          href={'#seats/' + next.id}
        >
          <Clock3 size={14} />
          {tr(
            dateKey(next.start) === dateKey(d.now) ? 'Today' : dateLabel(next.start).slice(0, 3),
          )} · {tr(clock(next.start))}
          <ArrowRight size={15} />
        </a>
      )}
      <button
        className={'save icon ' + (saved ? 'saved' : '')}
        aria-label={tr((saved ? 'Remove ' : 'Save ') + m.title)}
        title={tr(saved ? 'Remove from watchlist' : 'Save to watchlist')}
        onClick={() => save(m)}
      >
        {saved ? <BookmarkCheck /> : <Bookmark />}
      </button>
    </article>
  )
}
export function Movies({
  movies,
  shelf = false,
  reason,
}: {
  movies: Movie[]
  shelf?: boolean
  reason?: (m: Movie) => string
}) {
  const tr = useText()

  const { d } = useApp()
  const next = upcomingByFilm(d)
  const row = useRef<HTMLDivElement>(null)
  const [expanded, expand] = useState(false)
  const overflow = shelf && movies.length > 4 && !expanded
  useEffect(() => {
    if (!overflow) return
    const shelf = row.current
    const fifth = shelf?.children[4]
    if (!shelf || !fifth || !('IntersectionObserver' in window)) {
      expand(true)
      return
    }
    // Native lazy loading can fetch the entire horizontal strip on a phone.
    // Keep titles and actions in the tab order and load artwork one card ahead.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          expand(true)
          observer.disconnect()
        }
      },
      { root: shelf, rootMargin: '0px 20%' },
    )
    observer.observe(fifth)
    return () => observer.disconnect()
  }, [overflow, movies[4]?.id])
  return movies.length ? (
    <div
      ref={row}
      className={'posters ' + (shelf ? 'shelf' : '')}
      onFocusCapture={overflow ? () => expand(true) : undefined}
    >
      {movies.map((m, i) => (
        <Poster
          key={m.id}
          m={m}
          next={next.get(m.id)}
          reason={reason?.(m)}
          artwork={!overflow || i < 4}
        />
      ))}
    </div>
  ) : (
    <Empty>{tr('No films match this selection.')}</Empty>
  )
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  const tr = useText()

  return (
    <label className="field">
      <span>{tr(label)}</span>
      {children}
    </label>
  )
}
export function Select({
  label,
  value,
  options,
  on,
  all,
}: {
  label: string
  value: string
  options: (string | [string, string])[]
  on: (value: string) => void
  all?: string
}) {
  const tr = useText()

  return (
    <Field label={tr(label)}>
      <select value={value} onChange={(e) => on(e.target.value)}>
        {all && <option value="">{tr(all)}</option>}
        {options.map((o) => {
          const [k, v] = typeof o === 'string' ? [o, o] : o
          return (
            <option key={k} value={k}>
              {tr(v)}
            </option>
          )
        })}
      </select>
    </Field>
  )
}
export function Dates({ value, on }: { value: string; on: (date: string) => void }) {
  const tr = useText()

  const { d } = useApp()
  return (
    <div className="dates scroll">
      {days(d.now).map((k, i) => (
        <button className={k === value ? 'active' : ''} onClick={() => on(k)} key={k}>
          {tr(i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dateLabel(k).slice(0, 3))}
          <strong>{tr(dateLabel(k).replace(/^\S+\s+/, ''))}</strong>
        </button>
      ))}
    </div>
  )
}
export function Countdown({ end, long = false }: { end: number; long?: boolean }) {
  const tr = useText()

  const { now } = useApp()
  const diff = Math.max(0, Math.ceil((end - now) / 1000)),
    pad = (x: number) => String(Math.floor(x)).padStart(2, '0')
  return (
    <span className="timer">
      <Clock3 size={16} />
      {tr(
        long
          ? Math.floor(diff / 86400) +
              'd ' +
              pad((diff / 3600) % 24) +
              'h ' +
              pad((diff / 60) % 60) +
              'm'
          : pad(diff / 60) + ':' + pad(diff % 60),
      )}
    </span>
  )
}
export function LinkMore({ href, label = 'View all' }: { href: string; label?: string }) {
  const tr = useText()

  return (
    <a className="more" href={'#' + href}>
      {tr(label)}
      <ArrowRight size={17} />
    </a>
  )
}
export async function copy(path: string, toast: App['toast']) {
  const url = location.href.split('#')[0] + '#' + path
  try {
    await navigator.clipboard.writeText(url)
    toast('Link copied')
  } catch {
    window.prompt(
      translate(localStorage.getItem('velora-language') || 'English', 'Copy this link'),
      url,
    )
  }
}
const remembered = new Map<string, unknown>()
export function useRemember<T>(key: string, initial: T | (() => T)) {
  const [value, set] = useState<T>(() => {
    if (remembered.has(key)) return remembered.get(key) as T
    return typeof initial === 'function' ? (initial as () => T)() : initial
  })
  useEffect(() => {
    if (remembered.size >= 80 && !remembered.has(key))
      remembered.delete(remembered.keys().next().value!)
    remembered.set(key, value)
  }, [key, value])
  return [value, set] as const
}
export function useRecent(key: string, entry?: string) {
  const [items, set] = useState<string[]>([])
  useEffect(() => {
    try {
      const old: string[] = JSON.parse(localStorage.getItem(key) || '[]')
      const recent = entry ? [entry, ...old.filter((id) => id !== entry)].slice(0, 6) : old
      if (entry) localStorage.setItem(key, JSON.stringify(recent))
      set(recent)
    } catch {}
  }, [key, entry])
  return items
}
