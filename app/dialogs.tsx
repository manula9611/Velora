'use client'
import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useText } from './i18n'
import { go, Modal, message, useApp, useRecent, thumbnail } from './shared'

export function Auth({ close, done }: { close: () => void; done?: () => void }) {
  const tr = useText()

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
            {tr('Full name')}
            <input name="name" required autoComplete="name" maxLength={64} />
          </label>
        )}
        <label>
          {tr('Email')}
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
          {tr('Password')}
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
              aria-label={tr(visible ? 'Hide password' : 'Show password')}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </label>
        {reg && (
          <small>
            {tr('Use at least 8 characters and a demo-only password.')}{' '}
            <button type="button" className="link" onClick={() => setPrivacy(!privacy)}>
              {tr('Privacy')}
            </button>
            {privacy && (
              <p>
                {tr(
                  'This demo stores account details, preferences and bookings on this server. Shared plans reveal only screening filters. Use fictional information.',
                )}
              </p>
            )}
          </small>
        )}
        {error && (
          <p className="error" role="alert">
            {tr(error)}
          </p>
        )}
        <button className="btn primary" disabled={busy}>
          {tr(reg ? 'Create account' : 'Sign in')}
        </button>
        <button
          className="link"
          type="button"
          onClick={() => {
            setReg(!reg)
            setError('')
          }}
        >
          {tr(reg ? 'Already registered? Sign in' : 'New to VELORA? Create an account')}
        </button>
      </form>
      {d.demo && !reg && (
        <div className="stack demo">
          <small>{tr('Explore with a sample account')}</small>
          <div className="row">
            <button
              className="btn"
              disabled={busy}
              onClick={() => submit({ email: 'demo@velora.test', password: 'Movies27!' })}
            >
              {tr('Demo customer')}
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => submit({ email: 'admin@velora.test', password: 'Cinema27!' })}
            >
              {tr('Demo admin')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
export function QuickSearch({ close }: { close: () => void }) {
  const tr = useText()

  const { d } = useApp()
  const [q, set] = useState('')
  const recent = useRecent('velora-search')
  const results = d.movies.filter(
    (m) =>
      ['showing', 'soon'].includes(m.status) &&
      [m.title, m.cast, m.genre, tr(m.genre), tr(m.language)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  return (
    <Modal title={tr('Search movies')} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          close()
          go('explore?q=' + encodeURIComponent(q.trim()))
        }}
      >
        <input
          aria-label={tr('Movie search')}
          autoFocus
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder={tr('Search by title, actor or genre')}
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
          <img src={thumbnail(m)} alt="" />
          <div>
            <b>{m.title}</b>
            <small>
              {tr(m.genre)} · {tr(m.language)}
            </small>
          </div>
        </a>
      ))}
      {!results.length && <p>{tr('No matches. Try another title or genre.')}</p>}
      <a className="btn primary" href={'#explore?q=' + encodeURIComponent(q.trim())} onClick={close}>
        {tr('View all results')}
      </a>
    </Modal>
  )
}
