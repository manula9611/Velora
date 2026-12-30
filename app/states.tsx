'use client'
import { useEffect, useState } from 'react'
import { ArrowRight, RefreshCw, Ticket } from 'lucide-react'
import { loadMessages, languageCode, languageName, translate, useText } from './i18n'
import { Brand, Backdrop } from './shared'

export function Marquee({ opening = false }: { opening?: boolean }) {
  const tr = useText()
  return (
    <div className={opening ? 'loader loader-opening' : 'loader wrap'} role="status">
      <div className="row">
        <span className="projector" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <strong>{tr(opening ? 'Loading showtimes…' : 'Loading page')}</strong>
      </div>
      <div className="loader-rail" aria-hidden />
      {!opening && <div className="skeleton" aria-hidden />}
    </div>
  )
}

export function OpeningMessage({ offline = false, retry }: { offline?: boolean; retry?: () => void }) {
  const tr = useText()
  return (
    <>
      {' '}
      {offline ? (
        <div className="stack signal" role="alert">
          <h1>{tr('Connection lost')}</h1>
          <p>{tr('Reconnect to see the latest seats. Saved passes still work on this device.')}</p>
          <div className="row wraprow">
            <button className="btn primary" onClick={retry}>
              <RefreshCw size={17} />
              {tr('Retry')}
            </button>
            <a className="btn glass" href="/wallet/pass.html">
              <Ticket />
              {tr('Offline wallet')}
            </a>
          </div>
        </div>
      ) : (
        <Marquee opening />
      )}
    </>
  )
}

export function Opening({ offline = false, retry }: { offline?: boolean; retry?: () => void }) {
  return (
    <main className="opening" aria-busy={!offline}>
      <div className="wrap bar">
        <Brand />
      </div>
      <section className="hero">
        <Backdrop src="/art/wide-102.webp" />
        <div className="wrap hero-content">
          <OpeningMessage offline={offline} retry={retry} />
        </div>
      </section>
      {!offline && (
        <div className="wrap reel-shelf" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} />
          ))}
        </div>
      )}
    </main>
  )
}

export function Recovery({ retry, standalone = false }: { retry?: () => void; standalone?: boolean }) {
  const tr = useText()
  const [language, setLanguage] = useState(languageName())
  useEffect(() => {
    if (!standalone) return
    const lang = languageName(localStorage.getItem('velora-language'))
    let active = true
    async function localize() {
      if (lang !== 'English') await loadMessages()
      if (!active) return
      document.documentElement.lang = languageCode(lang)
      setLanguage(lang)
    }
    void localize().catch(() => {})
    return () => {
      active = false
    }
  }, [standalone])
  const t = standalone ? (s: string) => translate(language, s) : tr
  const from = standalone ? '/' : ''
  return (
    <section className={'recovery' + (standalone ? ' solo' : '')}>
      <div className="wrap recovery-body">
        {standalone && (
          <a className="brand" href="/">
            <img src="/icon.svg" alt="" width="37" height="37" />
            VELORA
          </a>
        )}
        <div className="stub" aria-hidden="true">
          <i />
          <b>{retry ? '!' : '404'}</b>
          <span /> <i />
        </div>
        <div className="stack">
          <div className="kicker">{t(retry ? 'Playback interrupted' : 'Page not found')}</div>
          <h1>{t(retry ? 'Let’s try that again' : 'Lost between scenes')}</h1>
          <p>
            {t(
              retry
                ? 'If you just checked out, look in My tickets before trying again.'
                : 'This link may have changed. Find a new film or jump straight to showtimes.',
            )}
          </p>
          <div className="row wraprow">
            {retry ? (
              <button className="btn primary" onClick={retry}>
                <RefreshCw size={18} />
                {t('Retry')}
              </button>
            ) : (
              <a className="btn primary" href={from + '#explore'}>
                {t('Explore movies')}
                <ArrowRight size={18} />
              </a>
            )}
            <a className="btn glass" href={from + (retry ? '#tickets' : '#showtimes')}>
              {t(retry ? 'My tickets' : 'Showtimes')}
            </a>
            <a className="link" href={from + '#home'}>
              {t('Home')}
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
