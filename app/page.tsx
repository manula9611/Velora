'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  House,
  Compass,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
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
  useRecent,
  poster,
} from './shared'
import { syncWallet } from './wallet'
import { translate } from './i18n'
import { Home, Explore, Film, Venues, SchedulePage, Mood, Together } from './discover'
const loading = () => (
  <div className="wrap">
    <div className="skeleton" role="status" aria-label="Loading page" />
  </div>
)
const Admin = dynamic(() => import('./admin').then((m) => m.Admin), { loading })
const Account = dynamic(() => import('./personal').then((m) => m.Account), { loading })
const Information = dynamic(() => import('./personal').then((m) => m.Information), { loading })
const BookingFlow = dynamic(() => import('./booking').then((m) => m.BookingFlow), { loading })
const SeatMap = dynamic(() => import('./booking').then((m) => m.SeatMap), { loading })

const nav = [
  ['home', 'Home'],
  ['explore', 'Explore'],
  ['cinemas', 'Cinemas'],
  ['showtimes', 'Showtimes'],
  ['together', 'Together'],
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
function Header({ search }: { search: () => void }) {
  const { d, path, login, appearance, theme, t, act } = useApp()
  const [menu, setMenu] = useState(false)
  const u = d.user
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
          <button className="icon" aria-label={t('Search')} title="Search movies" onClick={search}>
            <Search />
          </button>
          <button
            className="icon"
            title={'Use ' + (theme === 'dark' ? 'light' : 'dark') + ' theme'}
            aria-label="Toggle theme"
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
                title="My tickets"
                aria-label="My tickets"
              >
                <Ticket />
              </a>
              <button className="user" onClick={() => setMenu(true)}>
                <span>{u.name[0].toUpperCase()}</span>
                <ChevronDown size={15} />
              </button>
            </>
          ) : (
            <button className="signin" onClick={() => login()}>
              <UserRound size={17} />
              {t('Sign in')}
            </button>
          )}
          <button className="icon mobile" aria-label="Open menu" onClick={() => setMenu(true)}>
            <Menu />
          </button>
        </div>
      </div>
      {menu && (
        <Modal title={u?.name || 'Menu'} close={() => setMenu(false)}>
          <nav className="menu" onClick={() => setMenu(false)}>
            {links}
            <a href="#mood">MoodMatch</a>
            {u ? (
              <>
                <a href="#account">{t('Account')}</a>
                <a href="#tickets">{t('My tickets')}</a>
                <a href="#watchlist">{t('Watchlist')}</a>
                <a href="#profile">{t('Profile')}</a>
                {u.admin && <a href="#admin">Cinema admin</a>}
                <button
                  onClick={async () => {
                    if (await act('auth/logout', {})) {
                      syncWallet({ ...d, user: null })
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
    <nav aria-label="Mobile" className="dock">
      {items.map(([url, label, Icon]) => (
        <a key={url} href={'#' + url} aria-current={path === url ? 'page' : undefined}>
          <Icon />
          {t(label)}
        </a>
      ))}
    </nav>
  )
}
function Auth({ close, done }: { close: () => void; done?: () => void }) {
  const { d, act, busy } = useApp()
  const [reg, setReg] = useState(false),
    [visible, setVisible] = useState(false),
    [error, setError] = useState(''),
    [email, setEmail] = useState(''),
    [pw, setPw] = useState(''),
    [privacy, setPrivacy] = useState(false)
  async function submit(body: object) {
    try {
      if (await act(reg ? 'auth/register' : 'auth/login', body, true)) {
        close()
        done?.()
      }
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <Modal title={reg ? 'Create account' : 'Sign in to VELORA'} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          submit(Object.fromEntries(new FormData(e.currentTarget)))
        }}
      >
        {reg && (
          <label>
            Full name
            <input name="name" required autoComplete="name" maxLength={64} />
          </label>
        )}
        <label>
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <div className="input-icon">
            <input
              type={visible ? 'text' : 'password'}
              name="password"
              autoComplete={reg ? 'new-password' : 'current-password'}
              required
              minLength={reg ? 8 : 1}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
            <button
              type="button"
              className="icon"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </label>
        {reg && (
          <small>
            Use at least 8 characters and a demo-only password.{' '}
            <button type="button" className="link" onClick={() => setPrivacy(!privacy)}>
              Privacy
            </button>
            {privacy && (
              <p>
                This demo stores account details, preferences and bookings on this server. Shared plans
                reveal only screening filters. Use fictional information.
              </p>
            )}
          </small>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" disabled={busy}>
          {reg ? 'Create account' : 'Sign in'}
        </button>
        <button
          className="link"
          type="button"
          onClick={() => {
            setReg(!reg)
            setError('')
          }}
        >
          {reg ? 'Already registered? Sign in' : 'New to VELORA? Create an account'}
        </button>
      </form>
      {d.demo && !reg && (
        <div className="stack demo">
          <small>Explore with a sample account</small>
          <div className="row">
            <button
              className="btn"
              disabled={busy}
              onClick={() => submit({ email: 'demo@velora.test', password: 'Movies27!' })}
            >
              Demo customer
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => submit({ email: 'admin@velora.test', password: 'Cinema27!' })}
            >
              Demo admin
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
function QuickSearch({ close }: { close: () => void }) {
  const { d } = useApp()
  const [q, set] = useState('')
  const recent = useRecent('velora-search')
  const results = d.movies.filter(
    (m) =>
      ['showing', 'soon'].includes(m.status) &&
      [m.title, m.cast, m.genre].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <Modal title="Search movies" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          close()
          go('explore?q=' + encodeURIComponent(q.trim()))
        }}
      >
        <input
          aria-label="Movie search"
          autoFocus
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="Search by title, actor or genre"
          type="search"
        />
      </form>
      {!q && recent.length > 0 && (
        <div className="row wraprow">
          {recent.map((r) => (
            <button className="chip" key={r} onClick={() => set(r)}>
              {r}
            </button>
          ))}
        </div>
      )}
      {results.slice(0, 5).map((m) => (
        <a key={m.id} className="row suggestion" href={'#film/' + m.id} onClick={close}>
          <img src={poster(m)} alt="" />
          <div>
            <b>{m.title}</b>
            <small>
              {m.genre} · {m.language}
            </small>
          </div>
        </a>
      ))}
      {!results.length && <p>No matches. Try another title or genre.</p>}
      <a className="btn primary" href={'#explore?q=' + encodeURIComponent(q.trim())} onClick={close}>
        View all results
      </a>
    </Modal>
  )
}
function Screen() {
  const { path, d, login } = useApp()
  if (!d.user && personal.includes(path))
    return (
      <Page title="Sign in to continue" narrow>
        <Empty
          action={
            <button className="btn primary" onClick={() => login()}>
              Sign in
            </button>
          }
        >
          Access your reservations, tickets and saved films.
        </Empty>
      </Page>
    )
  switch (path) {
    case 'home':
      return <Home />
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
      return personal.includes(path) ? (
        <Account />
      ) : (
        <Empty
          action={
            <a href="#home" className="btn">
              Home
            </a>
          }
        >
          This page is unavailable.
        </Empty>
      )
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
      if (n === seq.current) {
        offset.current = data.now - Date.now()
        tick(data.now)
        syncWallet(data)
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
    const resolved =
      mode === 'system'
        ? matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark'
        : mode
    color(resolved)
    document.documentElement.dataset.theme = resolved
    if (d?.user) void act('profile', prefs)
  }
  useEffect(() => {
    const mode = d?.user?.prefs.theme || localStorage.getItem('velora-theme') || 'dark'
    const active =
      mode === 'system'
        ? matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark'
        : mode
    document.documentElement.dataset.theme = active
    color(active)
    document.documentElement.classList.toggle('contrast', !!d?.user?.prefs.contrast)
    document.documentElement.classList.toggle('reduce', !!d?.user?.prefs.motion)
  }, [d?.user?.id, d?.user?.prefs.theme, d?.user?.prefs.contrast, d?.user?.prefs.motion])
  useEffect(() => {
    const update = () => refresh().catch(() => {})
    history.scrollRestoration = 'manual'
    function navigate() {
      const hash = location.hash.slice(1) || 'home'
      if (last.current) scroll.current[last.current] = window.scrollY
      last.current = hash
      setUrl(hash)
      sign(null)
      find(false)
      requestAnimationFrame(() => {
        window.scrollTo(0, scroll.current[hash] || 0)
      })
      update()
    }
    navigate()
    addEventListener('hashchange', navigate)
    addEventListener('online', update)
    addEventListener('focus', update)

    const sync = setInterval(() => {
      if (!document.hidden) update()
    }, 12000)
    return () => {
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
  if (!d)
    return (
      <main className="opening">
        <div className="wrap bar">
          <Brand />
        </div>
        <section className="hero">
          <img className="hero-img" fetchPriority="high" alt="" src="/art/wide-0.webp" />
          <div className="wrap hero-content">
            {offline ? (
              <div className="row wraprow">
                <button className="btn primary" onClick={() => refresh().catch(() => {})}>
                  Connection unavailable · Retry
                </button>
                <a className="btn glass" href="/wallet/pass.html">
                  Offline wallet
                </a>
              </div>
            ) : (
              <div role="status" className="kicker">
                Loading showtimes…
              </div>
            )}
          </div>
        </section>
      </main>
    )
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
        t: (k) => translate(d.user?.prefs.language, k),
      }}
    >
      <Header search={() => find(true)} />
      {offline && (
        <div className="offline">
          Offline · Availability may have changed.{' '}
          <button className="link" onClick={() => refresh().catch(() => {})}>
            Reconnect
          </button>
        </div>
      )}
      {d.hold && d.hold.expires > now && !['review', 'checkout', 'failed'].includes(path) && (
        <a className="resume row" href={'#review/' + d.hold.id}>
          Resume checkout · {d.hold.seats.join(', ')} <Countdown end={d.hold.expires} />
        </a>
      )}
      <main data-view={path} key={url}>
        <Screen />
      </main>
      <footer className="wrap between wraprow">
        <Brand />
        <nav className="row wraprow">
          <a href="#about">About</a>
          <a href="#help">Help & FAQ</a>
          <a href="#privacy">Privacy & demo</a>
          <a href="#tickets">My tickets</a>
          <a href="#admin">Staff</a>
        </nav>
        <small>© VELORA · Sri Lanka</small>
      </footer>
      <MobileDock />
      {auth && <Auth close={() => sign(null)} done={auth.done} />}
      {search && <QuickSearch close={() => find(false)} />}
      {notice && (
        <div role="status" className="toast row">
          <CheckCircle2 size={18} />
          {notice.msg}
          {notice.undo && (
            <button
              className="link"
              onClick={() => {
                notice.undo?.()
                show(undefined)
              }}
            >
              Undo
            </button>
          )}
          <button aria-label="Dismiss" className="icon" onClick={() => show(undefined)}>
            <X />
          </button>
        </div>
      )}
    </AppContext.Provider>
  )
}
