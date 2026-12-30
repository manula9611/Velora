'use client'
import { useText } from './i18n'
import { useState } from 'react'
import { ChevronRight, Share2 } from 'lucide-react'
import { Booking, clock, dateLabel, context, dateKey, money, status, Prefs } from '../lib/model'
import { useApp, copy, Page, Movies, Empty, poster, Select, go, useRemember } from './shared'
export function Bars({ data }: { data: Record<string, number> }) {
  const tr = useText()

  const entries = Object.entries(data)
  const max = Math.max(1, ...Object.values(data))
  return entries.length ? (
    <table className="chart">
      <tbody>
        {entries.map(([name, count]) => (
          <tr key={name}>
            <th>{tr(name)}</th>
            <td>
              <div style={{ width: (100 * count) / max + '%' }} />
            </td>
            <td>{tr(count.toLocaleString())}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <small>{tr('No activity for this period.')}</small>
  )
}
export function counts(keys: string[]) {
  return keys.reduce(
    (obj, key) => {
      obj[key] = (obj[key] || 0) + 1
      return obj
    },
    Object.create(null) as Record<string, number>,
  )
}
function Profile() {
  const tr = useText()

  const { d, act, toast, appearance, busy, language, setLanguage } = useApp()
  const u = d.user!
  const [genres, set] = useState(u.prefs.genres || [])
  const pref = (v: Prefs) => act('profile', v)
  return (
    <div className="stack">
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          if (await act('profile', { ...Object.fromEntries(new FormData(form)), genres }))
            toast('Preferences saved')
        }}
      >
        <h2>{tr('Profile & preferences')}</h2>
        <div className="fields">
          <label>
            {tr('Name')}
            <input name="name" required defaultValue={u.name} maxLength={64} />
          </label>
          <label>
            {tr('Email')}
            <input value={u.email} readOnly />
          </label>
        </div>
        <div className="fields">
          <Select
            label={tr('Appearance')}
            value={u.prefs.theme || localStorage.getItem('velora-theme') || 'dark'}
            options={['system', 'dark', 'light']}
            on={(theme) => appearance({ theme })}
          />
          <Select
            label={tr('Navigation language')}
            value={language}
            options={['English', 'සිංහල', 'தமிழ்']}
            on={(v) => setLanguage(v as typeof language)}
          />
          <Select
            label={tr('Preferred cinema')}
            all={tr('All cinemas')}
            value={u.prefs.branch || ''}
            options={d.venues.filter((v) => v.open).map((v) => [v.id, v.name])}
            on={(branch) => pref({ branch })}
          />
        </div>
        <div className="row wraprow">
          <label className="row check">
            <input
              type="checkbox"
              checked={!!u.prefs.contrast}
              onChange={(e) => pref({ contrast: e.target.checked })}
            />
            {tr('High contrast')}
          </label>
          <label className="row check">
            <input
              type="checkbox"
              checked={!!u.prefs.motion}
              onChange={(e) => pref({ motion: e.target.checked })}
            />
            {tr('Reduce motion')}
          </label>
        </div>
        <h3>{tr('Favourite genres')}</h3>
        <div className="row wraprow">
          {d.genres.map((k) => (
            <button
              key={k}
              className={'chip ' + (genres.includes(k) ? 'active' : '')}
              type="button"
              onClick={() => set(genres.includes(k) ? genres.filter((x) => x !== k) : [...genres, k])}
            >
              {tr(k)}
            </button>
          ))}
        </div>
        <button className="btn primary" disabled={busy}>
          {tr('Save preferences')}
        </button>
      </form>
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          if (await act('profile', Object.fromEntries(new FormData(form)))) {
            form.reset()
            toast('Password changed and other sessions ended.')
          }
        }}
      >
        <h3>{tr('Change password')}</h3>
        <div className="fields">
          <label>
            {tr('Current password')}
            <input required type="password" name="currentPassword" autoComplete="current-password" />
          </label>
          <label>
            {tr('New password')}
            <input
              type="password"
              name="newPassword"
              autoComplete="new-password"
              required
              minLength={8}
            />
          </label>
        </div>
        <button className="btn" disabled={busy}>
          {tr('Update password')}
        </button>
      </form>
      <div className="between panel wraprow">
        <p>
          {d.sessions} {tr('active sessions')}
        </p>
        <button
          className="btn"
          disabled={d.sessions < 2}
          onClick={() => act('profile', { endOthers: true })}
        >
          {tr('End other sessions')}
        </button>
      </div>
    </div>
  )
}
function Journey() {
  const tr = useText()

  const { d, toast } = useApp()
  const [year, changeYear] = useState('')
  const orders = d.orders.filter((o) => !o.cancelled)
  const visits = orders
    .filter((o) => o.used)
    .map((o) => {
      const s = d.shows.find((s) => s.id === o.show)!
      return { ...context(d, s), s, o }
    })
  const years = [...new Set(visits.map((v) => dateKey(v.s.start).slice(0, 4)))].sort().reverse()
  const selected = years.includes(year) ? year : years[0]
  const annual = visits.filter((v) => dateKey(v.s.start).startsWith(selected))
  const top = (values: string[]) =>
    Object.entries(counts(values)).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'
  return (
    <div className="stack">
      <h2>{tr('Cinema Journey')}</h2>
      {annual.length > 0 && (
        <div className="panel stack recap">
          <div className="between wraprow">
            <h3>{tr('My year in film')}</h3>
            <select
              aria-label={tr('Recap year')}
              value={selected}
              onChange={(e) => changeYear(e.target.value)}
            >
              {years.map((y) => (
                <option key={y}>{tr(y)}</option>
              ))}
            </select>
          </div>
          <h2>
            {annual.length} {tr('visits ·')}{' '}
            {tr((annual.reduce((n, v) => n + v.movie.runtime, 0) / 60).toFixed(1))} {tr('hours')}
          </h2>
          <div className="between wraprow">
            <b>
              {tr('Top genre ·')} {tr(top(annual.map((v) => v.movie.genre)))}
            </b>
            <button
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    tr('My VELORA year in film ·') +
                      ' ' +
                      selected +
                      ' · ' +
                      annual.length +
                      ' ' +
                      tr('visits ·') +
                      ' ' +
                      (annual.reduce((n, v) => n + v.movie.runtime, 0) / 60).toFixed(1) +
                      ' ' +
                      tr('hours · Top genre') +
                      ' ' +
                      tr(top(annual.map((v) => v.movie.genre))),
                  )
                  toast('Recap copied without booking details')
                } catch {
                  toast('Could not copy. Select the recap text instead.')
                }
              }}
            >
              {tr('Copy recap')}
            </button>
          </div>
        </div>
      )}
      <div className="cards">
        {[
          ['Checked-in films', visits.length],
          ['Film hours', (visits.reduce((n, x) => n + x.movie.runtime, 0) / 60).toFixed(1)],
          ['Total spent', money(orders.reduce((n, b) => n + b.total, 0))],
          ['Top genre', top(visits.map((v) => v.movie.genre))],
          ['Favourite cinema', top(visits.map((v) => v.venue.name))],
          ['Favourite row', top(visits.flatMap((v) => v.o.seats.map((x) => x[0])))],
        ].map(([title, n]) => (
          <div key={title} className="panel stack">
            <small>{tr(String(title))}</small>
            <h2>{tr(String(n))}</h2>
          </div>
        ))}
      </div>
      <div className="panel stack">
        <h3>{tr('Visits per month')}</h3>
        <Bars data={counts(visits.map((v) => dateKey(v.s.start).slice(0, 7)).sort())} />
        <small>
          {tr(
            'Only checked-in screenings count as visits. Spending includes all uncancelled bookings.',
          )}
        </small>
      </div>
    </div>
  )
}
function History({ orders }: { orders: Booking[] }) {
  const tr = useText()

  const { d, path, now } = useApp()
  const key = path + '-' + d.user?.id
  const [q, set] = useRemember(key + '-q', ''),
    [tab, choose] = useRemember(key + '-tab', path === 'tickets' ? 'Upcoming' : 'All')
  const results = orders.filter((b) => {
    const s = d.shows.find((s) => s.id === b.show)!
    const category = b.cancelled ? 'Cancelled' : b.used || s.end <= now ? 'Past' : 'Upcoming'
    return (
      (tab === 'All' || tab === category) &&
      [b.id, context(d, s).movie.title, dateKey(s.start), dateLabel(s.start, true)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase())
    )
  })
  return (
    <div className="stack">
      {path === 'tickets' && (
        <a className="link" href="/wallet/pass.html">
          {tr('Offline wallet')}
        </a>
      )}
      {path !== 'account' && (
        <>
          <div className="row wraprow">
            {['All', 'Upcoming', 'Past', 'Cancelled'].map((k) => (
              <button
                key={k}
                onClick={() => choose(k)}
                className={'chip ' + (tab === k ? 'active' : '')}
              >
                {tr(k)}
              </button>
            ))}
          </div>
          <input
            aria-label={tr('Search bookings')}
            type="search"
            placeholder={tr('Search by film, date or reference')}
            value={q}
            onChange={(e) => set(e.target.value)}
          />
        </>
      )}
      {results.map((b) => {
        const s = d.shows.find((s) => s.id === b.show)!,
          { movie, venue } = context(d, s)
        const state = status(b, s, now)
        return (
          <a
            href={'#' + (path !== 'history' && state === 'Active' ? 'pass' : 'order') + '/' + b.id}
            key={b.id}
            className="panel between wraprow wallet-row"
          >
            <div className="row film-summary">
              <img src={poster(movie)} alt="" />
              <div>
                <h3>{movie.title}</h3>
                <small>
                  {tr(venue.name)} · {tr(dateLabel(s.start))} · {tr(clock(s.start))}
                </small>
                <small>
                  {b.id} · {tr(money(b.total))}
                </small>
              </div>
            </div>
            <span className="row gold">
              {tr(state)}
              {tr(b.rating ? ' · ' + b.rating + '★' : '')}
              <ChevronRight />
            </span>
          </a>
        )
      })}
      {!results.length && (
        <Empty
          action={
            <a href="#explore" className="btn primary">
              {tr('Explore movies')}
            </a>
          }
        >
          {tr('No ' + (tab === 'All' ? 'matching' : tab.toLowerCase()) + ' tickets')}
        </Empty>
      )}
    </div>
  )
}
export function Account() {
  const tr = useText()

  const { d, path, act, t, toast } = useApp()
  const u = d.user!
  const links: Record<string, string> = {
    account: 'Account',
    tickets: 'My tickets',
    history: 'History',
    watchlist: 'Watchlist',
    journey: 'Cinema Journey',
    profile: 'Profile',
  }
  const time = (o: Booking) => d.shows.find((s) => s.id === o.show)!.start
  const orders = [...d.orders].sort((a, b) => time(b) - time(a))
  return (
    <Page
      title={path === 'account' ? tr('Hello,') + ' ' + u.name : t(links[path])}
      actions={
        <button
          className="btn"
          onClick={async () => {
            if (await act('auth/logout', {})) go('home')
          }}
        >
          {t('Sign out')}
        </button>
      }
    >
      <nav className="scroll subnav">
        {Object.entries(links).map(([k, label]) => (
          <a className={path === k ? 'active' : ''} key={k} href={'#' + k}>
            {t(label)}
          </a>
        ))}
        {u.admin && <a href="#admin">{tr('Cinema admin')}</a>}
      </nav>
      {path === 'profile' ? (
        <Profile />
      ) : path === 'watchlist' ? (
        <Movies movies={d.movies.filter((m) => u.watchlist.includes(m.id))} />
      ) : path === 'journey' ? (
        <Journey />
      ) : path === 'account' ? (
        <>
          {!!u.notes.length && (
            <div className="panel stack">
              <h3>{tr('Notifications')}</h3>
              {u.notes.map((v, i) => (
                <p key={i}>{tr(v)}</p>
              ))}
              <button className="link" onClick={() => act('profile', { clearNotes: true })}>
                {tr('Dismiss all')}
              </button>
            </div>
          )}
          <h2>{tr('Next visit')}</h2>
          <History
            orders={orders.filter((o) => !o.cancelled && !o.used && time(o) > d.now).slice(-1)}
          />
          <div className="between">
            <h2>{tr('Saved plans')}</h2>
            <a href="#together" className="link">
              {tr('New plan')}
            </a>
          </div>
          {d.plans.length ? (
            d.plans.map((p) => (
              <div className="panel between wraprow" key={p.id}>
                <a href={(p.poll ? '#shared/' : '#together/') + p.id}>
                  {tr(p.poll ? 'Poll · ' : '')}
                  {p.filters.people} {tr('people ·')} {tr(dateLabel(p.filters.date))} ·{' '}
                  {tr(money(p.filters.budget))}
                  <small>
                    {tr('Expires')} {tr(dateLabel(p.expires))} {tr('at')} {tr(clock(p.expires))}
                  </small>
                </a>
                <div className="row">
                  <button className="btn" onClick={() => copy('shared/' + p.id, toast)}>
                    <Share2 />
                    {tr('Copy link')}
                  </button>
                  <button
                    className="link"
                    onClick={() => {
                      if (confirm(tr('Revoke this shared link?'))) act('groups/revoke', { id: p.id })
                    }}
                  >
                    {tr('Revoke')}
                  </button>
                </div>
              </div>
            ))
          ) : (
            <small>{tr('No shared plans yet.')}</small>
          )}
        </>
      ) : (
        <History orders={orders} />
      )}
    </Page>
  )
}
const topics: Record<string, string[][]> = {
  help: [
    [
      'How do I book for a group?',
      'Choose Together and enter the group budget, number of guests and finish time. Review a block of seats and sign in to hold them.',
    ],
    [
      'When does SeatLock begin?',
      'Your five minutes start when the server accepts your reservation. The hold ends earlier if the film starts. Resume from the banner on any page.',
    ],
    [
      'Where is my ticket?',
      'Open My tickets and select an upcoming visit. Show the QR or give the reference to staff.',
    ],
    [
      'Can I cancel?',
      'Open History and choose a booking. Unused tickets can be cancelled before the screening starts.',
    ],
    [
      'What if payment fails?',
      'A simulated decline allows retry until the hold expires. Reconnect and check your booking history after a lost connection.',
    ],
    [
      'What does a child ticket cost?',
      'The demo uses the advertised starting fare for every seat, including children. A pair costs twice that fare.',
    ],
  ],
  about: [
    [
      'Discover',
      'VELORA shows published cinema times and starting prices from fdfs.lk. Use the ticket seller for real bookings. Seat maps, checkout and passes here are simulations.',
    ],
    ['Plan together', 'Compare times and group costs, then ask SmartSeat to find adjacent seats.'],
    [
      'Take your CinemaPass',
      'Complete simulated checkout, download a pass and try staff check-in. Passes have no real admission value.',
    ],
  ],
  privacy: [
    [
      'Your account',
      'Use sample details and a unique demo password. The hosted app uses Firebase Authentication. VELORA stores an email, display name, sessions, preferences, plans, watchlist, ratings and booking history. The browser keeps recent searches, recently opened film IDs and appearance settings.',
    ],
    [
      'Sharing',
      'Anyone with a plan link can view your filters and refreshed suggestions for 48 hours. Revoke it in Account at any time. Keep ticket references private.',
    ],
    [
      'Simulation',
      'Never enter financial information. Payment outcomes are simulated. Staff accounts can access operational booking and user records. This demo includes shared test accounts.',
    ],
    [
      'Account controls',
      'Use Profile to manage appearance, change your password and sign out other sessions. Signing out ends the current session.',
    ],
  ],
}
export function Information() {
  const tr = useText()

  const { path } = useApp()
  const [q, set] = useState('')
  const items = topics[path].filter((a) =>
    a
      .map((s) => tr(s))
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase()),
  )
  return (
    <Page
      title={path === 'help' ? 'Help & FAQ' : path === 'about' ? 'About VELORA' : 'Privacy & demo'}
      narrow
    >
      {path === 'help' && (
        <input
          type="search"
          aria-label={tr('Search help')}
          placeholder={tr('Search help')}
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      )}
      {items.map(([k, v]) => (
        <details className="panel" key={k} open={path !== 'help'}>
          <summary>{tr(k)}</summary>
          <p>{tr(v)}</p>
        </details>
      ))}
      {!items.length && (
        <button className="btn" onClick={() => set('')}>
          {tr('No results · Clear search')}
        </button>
      )}
      <nav className="row wraprow">
        <a className="link" href="#explore">
          {tr('Explore')}
        </a>
        <a className="link" href="#together">
          {tr('Together')}
        </a>
        <a className="link" href="#tickets">
          {tr('My tickets')}
        </a>
        <a className="link" href="#history">
          {tr('History')}
        </a>
        <a className="link" href="#profile">
          {tr('Profile')}
        </a>
      </nav>
    </Page>
  )
}
