'use client'
import { lazy, Suspense } from 'react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  House,
  Compass,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Menu,
  Moon,
  Search,
  Sun,
  Ticket,
  UserRound,
  X,
} from 'lucide-react'
import { Data, Movie, Prefs } from '../lib/model'
import {
  AppContext,
  Act,
  Brand,
  api,
  message,
  go,
  Modal,
  useApp,
  Countdown,
  Empty,
  Page,
} from './shared'
import { syncWallet } from './wallet'
import { loadMessages, translate, languageName, languageCode, languages, Locale, useText } from './i18n'
import { Home, Feature, showing } from './home'
import { OpeningMessage, Marquee, Recovery } from './states'
const Auth = lazy(() => import('./dialogs').then((m) => ({ default: m.Auth })))
const QuickSearch = lazy(() => import('./dialogs').then((m) => ({ default: m.QuickSearch })))
const Explore = lazy(() => import('./discover').then((m) => ({ default: m.Explore })))
const Film = lazy(() => import('./discover').then((m) => ({ default: m.Film })))
const Venues = lazy(() => import('./discover').then((m) => ({ default: m.Venues })))
const SchedulePage = lazy(() => import('./discover').then((m) => ({ default: m.SchedulePage })))
const Mood = lazy(() => import('./discover').then((m) => ({ default: m.Mood })))
const Together = lazy(() => import('./discover').then((m) => ({ default: m.Together })))
const DoubleFeature = lazy(() => import('./double-feature'))
const Admin = lazy(() => import('./admin').then((m) => ({ default: m.Admin })))
const Account = lazy(() => import('./personal').then((m) => ({ default: m.Account })))
const Information = lazy(() => import('./personal').then((m) => ({ default: m.Information })))
const BookingFlow = lazy(() => import('./booking').then((m) => ({ default: m.BookingFlow })))
const SeatMap = lazy(() => import('./booking').then((m) => ({ default: m.SeatMap })))

const nav = [
  ['home', 'Home'],
  ['explore', 'Explore'],
  ['cinemas', 'Cinemas'],
  ['showtimes', 'Showtimes'],
  ['together', 'Together'],
  ['double', 'Double feature'],
]
const personal = [
  'account',
  'tickets',
  'history',
  'profile',
  'journey',
  'watchlist',
  'pass',
  'order',
  'confirmed',
  'review',
  'checkout',
  'failed',
  'admin',
]

function resolveTheme(mode: string) {
  if (mode === 'system') return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  return mode === 'light' ? 'light' : 'dark'
}

function Header({ search }: { search: () => void }) {
  const tr = useText()

  const { d, path, login, appearance, theme, t, act } = useApp()
  const [menu, setMenu] = useState(false)
  const u = d.user
  const { language, setLanguage } = useApp()
  const links = nav.map(([url, text]) => (
    <a
      href={'#' + url}
      key={url}
      aria-current={path === url ? 'page' : undefined}
      className={path === url ? 'current' : ''}
    >
      {t(text)}
    </a>
  ))
  return (
    <header>
      <div className="wrap bar">
        <Brand />
        <nav className="desktop">{links}</nav>
        <div className="tools">
          <label className="language-picker">
            <span aria-hidden="true">{tr(languageCode(language).toUpperCase())}</span>
            <select
              aria-label={t('Language')}
              value={language}
              onChange={(e) => setLanguage(languageName(e.target.value))}
            >
              {languages.map((l) => (
                <option key={l} value={l} lang={languageCode(l)}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <button
            className="icon"
            aria-label={t('Search')}
            title={tr('Search movies')}
            onClick={search}
          >
            <Search />
          </button>
          <button
            className="icon"
            title={tr('Use ' + (theme === 'dark' ? 'light' : 'dark') + ' theme')}
            aria-label={tr('Toggle theme')}
            onClick={() => appearance({ theme: theme === 'dark' ? 'light' : 'dark' })}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </button>
          <div className="separator" />
          {u ? (
            <>
              <a
                href="#tickets"
                className="icon ticket-shortcut"
                title={tr('My tickets')}
                aria-label={tr('My tickets')}
              >
                <Ticket />
              </a>
              <button className="user" onClick={() => setMenu(true)}>
                <span>{tr(u.name[0].toUpperCase())}</span>
                <ChevronDown size={15} />
              </button>
            </>
          ) : (
            <button className="signin" onClick={() => login()}>
              <UserRound size={17} />
              {t('Sign in')}
            </button>
          )}
          <button className="icon mobile" aria-label={tr('Open menu')} onClick={() => setMenu(true)}>
            <Menu />
          </button>
        </div>
      </div>
      {menu && (
        <Modal title={u?.name || tr('Menu')} close={() => setMenu(false)}>
          <nav className="menu" onClick={() => setMenu(false)}>
            {links}
            <a href="#mood">MoodMatch</a>
            <button className="menu-search" onClick={search}>
              {t('Search movies')}
            </button>
            <button
              className="menu-theme"
              onClick={() => appearance({ theme: theme === 'dark' ? 'light' : 'dark' })}
            >
              {tr('Use ' + (theme === 'dark' ? 'light' : 'dark') + ' theme')}
            </button>
            {u ? (
              <>
                <a href="#account">{t('Account')}</a>
                <a href="#tickets">{t('My tickets')}</a>
                <a href="#watchlist">{t('Watchlist')}</a>
                <a href="#profile">{t('Profile')}</a>
                {u.admin && <a href="#admin">{tr('Cinema admin')}</a>}
                <button
                  onClick={async () => {
                    if (await act('auth/logout', {})) {
                      syncWallet({ ...d, user: null })
                      sessionStorage.removeItem('velora-pair')
                      go('home')
                    }
                  }}
                >
                  {t('Sign out')}
                </button>
              </>
            ) : (
              <button onClick={() => login()}>{t('Sign in')}</button>
            )}
          </nav>
        </Modal>
      )}
    </header>
  )
}
function MobileDock() {
  const tr = useText()

  const { path, t } = useApp()
  if (['seats', 'review', 'checkout', 'failed', 'admin'].includes(path)) return null
  const items = [
    ['home', 'Home', House],
    ['explore', 'Explore', Compass],
    ['showtimes', 'Book', CalendarDays],
    ['tickets', 'Tickets', Ticket],
    ['account', 'Profile', UserRound],
  ] as const
  return (
    <nav aria-label={tr('Mobile')} className="dock">
      {items.map(([url, label, Icon]) => (
        <a key={url} href={'#' + url} aria-current={path === url ? 'page' : undefined}>
          <Icon />
          {t(label)}
        </a>
      ))}
    </nav>
  )
}
function Screen({ firstVisit }: { firstVisit: boolean }) {
  const tr = useText()

  const { path, d, login } = useApp()
  if (!d.user && personal.includes(path))
    return (
      <Page title={tr('Sign in to continue')} narrow>
        <Empty
          action={
            <button className="btn primary" onClick={() => login()}>
              {tr('Sign in')}
            </button>
          }
        >
          {tr('Access your reservations, tickets and saved films.')}
        </Empty>
      </Page>
    )
  switch (path) {
    case 'home':
      return <Home firstVisit={firstVisit} />
    case 'explore':
    case 'soon':
      return <Explore />
    case 'film':
      return <Film />
    case 'cinemas':
      return <Venues />
    case 'showtimes':
      return <SchedulePage />
    case 'mood':
      return <Mood />
    case 'double':
      return <DoubleFeature />
    case 'together':
    case 'shared':
      return <Together />
    case 'seats':
      return <SeatMap />
    case 'review':
    case 'checkout':
    case 'confirmed':
    case 'failed':
    case 'pass':
    case 'order':
      return <BookingFlow />
    case 'admin':
      return <Admin />
    case 'help':
    case 'about':
    case 'privacy':
      return <Information />
    default:
      return personal.includes(path) ? <Account /> : <Recovery />
  }
}
export default function Cinema() {
  const [d, set] = useState<Data>(),
    [url, setUrl] = useState('home'),
    [busy, lock] = useState(false),
    [offline, setOffline] = useState(false)
  const [now, tick] = useState(0),
    [auth, sign] = useState<{ done?: () => void } | null>(null),
    [search, find] = useState(false)
  const [notice, show] = useState<{ msg: string; undo?: () => void }>(),
    [theme, color] = useState('dark')
  const [localLanguage, pickLanguage] = useState<import('./i18n').Language>('English')
  const language = languageName(d?.user?.prefs.language || localLanguage)
  const tr = (s: string) => translate(language, s)
  useEffect(() => {
    if (d) return
    const saved = languageName(localStorage.getItem('velora-language'))
    if (saved === 'English') return
    let active = true
    void loadMessages()
      .then(() => {
        if (active) pickLanguage(saved)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [!!d])
  useEffect(() => {
    document.documentElement.lang = languageCode(language)
    document.title = 'VELORA · ' + translate(language, 'Cinema & tickets')
    if (d) localStorage.setItem('velora-language', language)
  }, [language, !!d])
  async function setLanguage(next: import('./i18n').Language) {
    // A reload can interrupt the dictionary download immediately after a guest selects a language.
    if (!d?.user) localStorage.setItem('velora-language', next)
    if (next !== 'English') {
      try {
        await loadMessages()
      } catch {
        toast(tr('Connection lost'))
        return
      }
    }
    if (!d?.user && localStorage.getItem('velora-language') !== next) return
    if (d?.user && !(await act('profile', { language: next }))) return
    pickLanguage(next)
  }
  const offset = useRef(0),
    seq = useRef(0),
    last = useRef(''),
    scroll = useRef<Record<string, number>>({})
  const [route, params = ''] = url.split('?'),
    [path, id = ''] = route.split('/'),
    query = new URLSearchParams(params)
  function toast(msg: string, undo?: () => void) {
    show({ msg, undo })
  }
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => show(undefined), 5000)
      return () => clearTimeout(timer)
    }
  }, [notice])
  const refresh = useCallback(async () => {
    const n = ++seq.current
    try {
      const data = await api<Data>('state')
      const preferred = languageName(
        data.user?.prefs.language || localStorage.getItem('velora-language'),
      )
      if (preferred !== 'English') await loadMessages()
      if (n === seq.current) {
        offset.current = data.now - Date.now()
        tick(data.now)
        syncWallet(data)
        // Signing out should keep the last language on this device.
        pickLanguage(preferred)
        set(data)
        setOffline(false)
      }
      return data
    } catch (e) {
      if (n === seq.current) setOffline(true)
      throw e
    }
  }, [])
  const act: Act = async (path, payload, quiet) => {
    lock(true)
    try {
      const result = await api<any>(path, payload)
      await refresh()
      return result
    } catch (e) {
      await refresh().catch(() => {})
      if (quiet) throw e
      toast(message(e))
    } finally {
      lock(false)
    }
  }
  function appearance(prefs: Prefs) {
    const mode = prefs.theme || localStorage.getItem('velora-theme') || 'dark'
    localStorage.setItem('velora-theme', mode)
    const active = resolveTheme(mode)
    color(active)
    document.documentElement.dataset.theme = active
    if (d?.user) void act('profile', prefs)
  }
  // Resolve the theme during hydration so parsing the opening screen never waits on storage.
  useLayoutEffect(() => {
    const mode = d?.user?.prefs.theme || localStorage.getItem('velora-theme') || 'dark'
    const active = resolveTheme(mode)
    document.documentElement.dataset.theme = active
    color(active)
    document.documentElement.classList.toggle('contrast', !!d?.user?.prefs.contrast)
    document.documentElement.classList.toggle('reduce', !!d?.user?.prefs.motion)
  }, [d?.user?.id, d?.user?.prefs.theme, d?.user?.prefs.contrast, d?.user?.prefs.motion])
  // Focus the new page in the same commit. A later frame can steal focus
  // from someone who has already started navigating the seat map.
  const displayed = useRef('')
  useLayoutEffect(() => {
    if (!d || displayed.current === url) return
    if (displayed.current) {
      document.querySelector('main')?.focus({ preventScroll: true })
      window.scrollTo(0, scroll.current[url] || 0)
    }
    displayed.current = url
  }, [url, !!d])
  useEffect(() => {
    let updating = false
    const update = async () => {
      if (updating) return
      updating = true
      try {
        await refresh()
      } catch {
      } finally {
        updating = false
      }
    }
    history.scrollRestoration = 'manual'
    let plannerRefresh: ReturnType<typeof setTimeout> | undefined
    function navigate() {
      const hash = location.hash.slice(1) || 'home'
      if (last.current) scroll.current[last.current] = window.scrollY
      const changed = !!last.current && last.current !== hash
      if (changed) show(undefined)
      setUrl(hash)
      last.current = hash
      sign(null)
      find(false)
      clearTimeout(plannerRefresh)
      // Let the planner paint once before recalculating matches from a new snapshot.
      if (changed && /^(double|together)(\?|$)/.test(hash)) plannerRefresh = setTimeout(update, 300)
      else void update()
    }
    navigate()
    addEventListener('hashchange', navigate)
    addEventListener('online', update)
    addEventListener('focus', update)

    const sync = setInterval(() => {
      if (!document.hidden) update()
    }, 12000)
    return () => {
      clearTimeout(plannerRefresh)
      removeEventListener('hashchange', navigate)
      removeEventListener('online', update)
      removeEventListener('focus', update)
      clearInterval(sync)
    }
  }, [refresh])
  const countdown =
    !!d?.hold ||
    ['review', 'checkout', 'confirmed', 'failed', 'pass', 'order', 'tickets', 'admin'].includes(path)
  useEffect(() => {
    if (!countdown) return
    const timer = setInterval(() => tick(Date.now() + offset.current), 1000)
    return () => clearInterval(timer)
  }, [countdown])
  if (!d) {
    return (
      <Locale.Provider value={language}>
        <AppContext.Provider value={null}>
          <main key="home" className="opening" aria-busy={!offline}>
            <div className="wrap bar">
              <Brand />
            </div>
            <Feature
              movies={[]}
              opening={
                <OpeningMessage
                  offline={offline}
                  retry={() => {
                    setOffline(false)
                    void refresh().catch(() => {})
                  }}
                />
              }
              key="feature"
            />
            {!offline && (
              <div className="wrap reel-shelf" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} />
                ))}
              </div>
            )}
          </main>
        </AppContext.Provider>
      </Locale.Provider>
    )
  }
  const login = (done?: () => void) => sign({ done })
  function save(m: Movie) {
    const remove = d!.user?.watchlist.includes(m.id)
    const change = async () => {
      if (await act('watchlist', { id: m.id }))
        toast(remove ? 'Removed from watchlist' : 'Saved to watchlist', () => {
          void act('watchlist', { id: m.id })
        })
    }
    if (!d!.user) login(change)
    else void change()
  }
  return (
    <Locale.Provider value={language}>
      <AppContext.Provider
        value={{
          d,
          path,
          id,
          query,
          now,
          act,
          busy,
          theme,
          appearance,
          toast,
          login,
          save,
          refresh,
          language,
          setLanguage,
          t: tr,
        }}
      >
        <button className="skip" onClick={() => document.querySelector('main')?.focus()}>
          {tr('Skip to content')}
        </button>
        <Header search={() => find(true)} />
        {busy && <div className="pending" role="status" aria-label={tr('Working…')} />}
        {offline && (
          <div className="offline">
            {tr('Offline · Availability may have changed.')}{' '}
            <button className="link" onClick={() => refresh().catch(() => {})}>
              {tr('Reconnect')}
            </button>
          </div>
        )}
        {d.hold && d.hold.expires > now && !['review', 'checkout', 'failed'].includes(path) && (
          <a className="resume row" href={'#review/' + d.hold.id}>
            {tr('Resume checkout ·')} {tr(d.hold.seats.join(', '))} <Countdown end={d.hold.expires} />
          </a>
        )}
        <main data-view={path} key={url} tabIndex={-1} aria-busy={busy}>
          {path === 'home' && <Feature movies={showing(d).slice(0, 4)} key="feature" />}
          <Suspense fallback={<Marquee />}>
            <Screen firstVisit={!displayed.current} />
          </Suspense>
        </main>
        <footer className="wrap between wraprow">
          <Brand />
          <nav className="row wraprow">
            <a href="#double">{tr('Double feature')}</a>
            <a href="#about">{tr('About')}</a>
            <a href="#help">{tr('Help & FAQ')}</a>
            <a href="#privacy">{tr('Privacy & demo')}</a>
            <a href="#tickets">{tr('My tickets')}</a>
            <a href="#admin">{tr('Staff')}</a>
          </nav>
          <small>{tr('© VELORA · Sri Lanka')}</small>
        </footer>
        <MobileDock />
        <Suspense fallback={<div className="pending" role="status" aria-label={tr('Loading page')} />}>
          {auth && <Auth close={() => sign(null)} done={auth.done} />}
          {search && <QuickSearch close={() => find(false)} />}
        </Suspense>
        {notice && (
          <div role="status" className="toast row">
            <CheckCircle2 size={18} />
            {tr(notice.msg)}
            {notice.undo && (
              <button
                className="link"
                onClick={() => {
                  notice.undo?.()
                  show(undefined)
                }}
              >
                {tr('Undo')}
              </button>
            )}
            <button aria-label={tr('Dismiss')} className="icon" onClick={() => show(undefined)}>
              <X />
            </button>
          </div>
        )}
      </AppContext.Provider>
    </Locale.Provider>
  )
}
