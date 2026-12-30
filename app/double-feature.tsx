'use client'
import { useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Share2,
  Clock3,
  MapPin,
  Clapperboard,
  Check,
  SlidersHorizontal,
} from 'lucide-react'
import { clock, dateKey, day, dateLabel, finish, money } from '../lib/model'
import { doubleFeatures, Outing } from '../lib/outings'
import { useText } from './i18n'
import { copy, days, Field, Select, poster, useApp, useRemember, Empty } from './shared'

export default function DoubleFeature() {
  const { d, query, toast } = useApp()
  const tr = useText()
  const initial = dateKey(d.now + day)
  const dates = days(d.now)
  const cinemas = d.venues.filter((v) => v.open)
  const films = d.movies.filter((m) => m.status === 'showing')
  const num = (name: string, fallback: number, max: number) => {
    const v = Number(query.get(name))
    return Number.isInteger(v) && v >= 1 && v <= max ? v : fallback
  }
  const defaults: Outing = {
    date: initial,
    venue: '',
    movie: '',
    people: 2,
    budget: 5000,
    breakMinutes: 20,
    access: false,
  }
  const [plan, update] = useRemember<Outing>('double-' + query.toString(), {
    date: dates.includes(query.get('date') || '') ? query.get('date')! : initial,
    venue: cinemas.find((v) => v.id === query.get('venue'))?.id || '',
    movie: films.find((m) => m.id === query.get('movie'))?.id || '',
    people: num('people', 2, 12),
    budget: num('budget', 5000, 10000000),
    breakMinutes: [10, 20, 30, 45, 60].includes(num('gap', 20, 60)) ? num('gap', 20, 60) : 20,
    access: query.get('access') === '1',
  })
  const [key, choose] = useState(query.get('pair') || '')
  const change = (values: Partial<Outing>) => {
    update({ ...plan, ...values })
    choose('')
  }
  const matches = useMemo(() => doubleFeatures(d, plan), [d, plan])
  const selected = matches.findIndex((item) => item.key === key)
  const index = Math.max(0, selected)
  const match = matches[index]
  function sharePath(pair: string) {
    return (
      'double?' +
      new URLSearchParams({
        date: plan.date,
        venue: plan.venue,
        movie: plan.movie,
        people: String(plan.people),
        budget: String(plan.budget),
        gap: String(plan.breakMinutes),
        access: plan.access ? '1' : '0',
        pair,
      })
    )
  }
  const [expanded, expand] = useState(false)
  const turn = (by: number) => choose(matches[(index + by + matches.length) % matches.length].key)
  return (
    <section className="wrap page stack double">
      <div className="between wraprow">
        <div>
          <div className="kicker">{tr('Plan your visit')}</div>
          <h1>{tr('Double feature')}</h1>
        </div>
        <a href="#together" className="btn">
          {tr('Together')}
          <ArrowRight size={17} />
        </a>
      </div>
      <p className="muted">
        {tr('Two films at one cinema. Pick a break and a total budget for everyone.')}
      </p>
      <div className="double-grid">
        <button
          className="btn bill-toggle"
          aria-controls="outing-filters"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          <SlidersHorizontal size={17} />
          {tr('Filters')}
          <small>
            {tr(plan.people === 1 ? '{count} guest' : '{count} guests', { count: plan.people })} ·{' '}
            {tr(money(plan.budget))}
          </small>
        </button>
        <div
          id="outing-filters"
          className={'panel stack bill-controls' + (expanded ? ' expanded' : '')}
        >
          <Select
            label={tr('Date')}
            options={dates.map((v) => [v, dateLabel(v)])}
            value={plan.date}
            on={(date) => change({ date })}
          />
          <Select
            label={tr('Cinema')}
            all={tr('All cinemas')}
            options={cinemas.map((v) => [v.id, v.name])}
            value={plan.venue}
            on={(venue) => change({ venue })}
          />
          <Select
            label={tr('Include a film')}
            all={tr('Any')}
            options={films.map((m) => [m.id, m.title])}
            value={plan.movie}
            on={(movie) => change({ movie })}
          />
          <div className="bill-numbers">
            <Field label={tr('Guests')}>
              <input
                type="number"
                min={1}
                max={12}
                value={plan.people || ''}
                onChange={(e) => change({ people: Number(e.target.value) })}
              />
            </Field>
            <Select
              label={tr('Min. break')}
              options={[10, 20, 30, 45, 60].map((n) => [String(n), String(n) + 'm'])}
              value={String(plan.breakMinutes)}
              on={(gap) => change({ breakMinutes: Number(gap) })}
            />
          </div>
          <Field label={tr('Total budget (LKR)')}>
            <input
              type="number"
              min={1}
              max={10000000}
              step={100}
              value={plan.budget || ''}
              onChange={(e) => change({ budget: Number(e.target.value) })}
            />
          </Field>
          <label className="row check">
            <input
              type="checkbox"
              checked={plan.access}
              onChange={(e) => change({ access: e.target.checked })}
            />
            {tr('Wheelchair space')}
          </label>
          <button className="link" onClick={() => change(defaults)}>
            {tr('Reset filters')}
          </button>
        </div>
        <div className="bill-results stack">
          {key && selected < 0 && (
            <p role="status" className="error">
              {tr('That pairing is no longer available. Check the latest options below.')}
            </p>
          )}
          {match ? (
            <>
              <div className="between wraprow">
                <strong className="row" aria-live="polite">
                  <MapPin size={19} />
                  {tr(match.a.venue.name)} · {tr(dateLabel(match.a.s.start))}
                </strong>
                <div className="row">
                  <button
                    className="icon circle"
                    aria-label={tr('Previous pairing')}
                    disabled={matches.length < 2}
                    onClick={() => turn(-1)}
                  >
                    <ArrowLeft />
                  </button>
                  <span className="mono" aria-live="polite">
                    {index + 1} / {matches.length}
                  </span>
                  <button
                    className="icon circle"
                    aria-label={tr('Next pairing')}
                    disabled={matches.length < 2}
                    onClick={() => turn(1)}
                  >
                    <ArrowRight />
                  </button>
                </div>
              </div>
              <div className="bill-timeline">
                {[match.a, match.b].map(({ s, q, movie, hall, booked: order }, i) => {
                  return (
                    <div className="bill-part" key={s.id}>
                      {i === 1 && (
                        <div className="interval">
                          <Clock3 size={16} />
                          {tr('{count} minutes between films', { count: match.gap })}
                        </div>
                      )}
                      <article className="bill-film">
                        <img className="bill-backdrop" src={poster(movie)} alt="" />
                        <img alt="" src={poster(movie)} />
                        <div className="bill-info">
                          <div className="gold">
                            <b>
                              {clock(s.start)} – {tr(finish(s))}
                            </b>
                          </div>
                          <h2>
                            <a href={'#film/' + movie.id}>{movie.title}</a>
                          </h2>
                          <small>
                            {tr(hall.name)} · {s.format} · {tr(s.language)} · {tr(movie.rating)}
                          </small>
                          <small>
                            {q.seats.join(' · ')} &nbsp; / &nbsp; {tr(money(q.total))}
                          </small>
                          {order ? (
                            <a className="btn" href={'#pass/' + order.id}>
                              <Check size={16} />
                              {tr('Open ticket')}
                            </a>
                          ) : (
                            <a
                              className="btn"
                              onClick={() => {
                                try {
                                  sessionStorage.setItem(
                                    'velora-pair',
                                    JSON.stringify({
                                      path: sharePath(match.key),
                                      shows: [match.a.s.id, match.b.s.id],
                                    }),
                                  )
                                } catch {}
                              }}
                              href={
                                '#seats/' +
                                s.id +
                                '?party=' +
                                plan.people +
                                '&budget=' +
                                q.total +
                                (plan.access ? '&access=1' : '')
                              }
                            >
                              {tr(i ? 'Book second film' : 'Book first film')}
                              <ArrowRight size={16} />
                            </a>
                          )}
                        </div>
                      </article>
                    </div>
                  )
                })}
              </div>
              <div className="between wraprow bill-total">
                <div>
                  <small>
                    {tr('Both films')} ·{' '}
                    {tr(plan.people === 1 ? '{count} guest' : '{count} guests', { count: plan.people })}
                  </small>
                  <h2>{tr(money(match.cost))}</h2>
                  <small>{tr('{amount} left', { amount: tr(money(plan.budget - match.cost)) })}</small>
                </div>
                <button className="btn primary" onClick={() => copy(sharePath(match.key), toast)}>
                  <Share2 size={18} />
                  {tr('Copy itinerary')}
                </button>
              </div>
            </>
          ) : (
            <Empty
              action={
                <button className="btn" onClick={() => change(defaults)}>
                  {tr('Reset filters')}
                </button>
              }
            >
              {tr('No pair fits yet. Try a shorter break, another cinema or a higher budget.')}
            </Empty>
          )}
          <small className="bill-note">
            <Clapperboard size={16} />
            {tr(
              'Each film needs its own booking. Standard adult rates apply where available. A link shares filters and showtimes only. Seats and prices can change.',
            )}
          </small>
        </div>
      </div>
    </section>
  )
}
