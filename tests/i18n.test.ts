import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import { loadMessages, translate, languageName, languageCode, formatMessage } from '../app/i18n'
import messages from '../app/messages.json'
import { catalogue } from '../lib/seed'
import { dateLabel, money, localDate } from '../lib/model'

before(loadMessages)

test('Booking dates cross midnight in Colombo and keep the translated label format', () => {
  const stamp = localDate('2027-01-01')
  assert.equal(dateLabel(stamp - 1), 'Thu 31 Dec')
  assert.equal(dateLabel(stamp, true), 'Fri, 1 Jan 2027')
  assert.equal(dateLabel('2027-09-01'), 'Wed 1 Sept')
  assert.equal(dateLabel('invalid'), 'Invalid date')
})

test('Whole rupees and split costs use the same grouping and rounding rules', () => {
  const expected = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
  for (const price of [0, 300, 4200, 1200000, 4000 / 3, 275.5, -1200])
    assert.equal(money(price), 'LKR ' + expected.format(price))
})

test('Every translation preserves the placeholders and uses the intended script', () => {
  const variables = (s: string) => s.match(/\{\w+\}/g)?.sort() ?? []
  for (const [key, pair] of Object.entries(messages)) {
    assert.equal(pair.length, 2, key)
    pair.forEach((s, i) => {
      if (key !== 'SmartSeat ·')
        assert.match(s, i === 0 ? /\p{Script=Sinhala}/u : /\p{Script=Tamil}/u, key)
      assert.doesNotMatch(s, i === 0 ? /\p{Script=Tamil}/u : /\p{Script=Sinhala}/u, key)
      assert.doesNotMatch(s, /\uFFFD|\bundefined\b/, key)
      assert.deepEqual(variables(s), variables(key), key)
      assert.equal(translate(i === 0 ? 'සිංහල' : 'தமிழ்', key), s)
    })
  }
})
test('All film synopses, genres and show dates are translated', () => {
  for (const language of ['සිංහල', 'தமிழ்']) {
    const tr = (s: string) => translate(language, s)
    for (const m of catalogue(Date.now())) {
      for (const key of [m.synopsis, m.genre, m.language])
        assert.notEqual(tr(key), key, m.title + ' ' + key)
    }
    for (let i = 0; i < 12; i++) {
      const stamp = Date.UTC(2027, i, i + 1)
      for (const date of [dateLabel(stamp), dateLabel(stamp, true)])
        assert.doesNotMatch(tr(date), /[A-Za-z]/)
    }
    assert.doesNotMatch(tr('Simulate payment · LKR 4,000'), /[A-Za-z]/)
  }
})
test('Unrecognised preferences use English and inserted names remain literal', () => {
  assert.equal(languageCode(languageName('other')), 'en')
  assert.equal(translate('සිංහල', 'An original title'), 'An original title')
  assert.equal(formatMessage('{name} {amount}', { name: '$& {amount}', amount: 12 }), '$& {amount} 12')
})

test('Seat names, prices and durations use local word order', () => {
  const si = (key: string) => translate('සිංහල', key)
  const ta = (key: string) => translate('தமிழ்', key)
  assert.equal(si('2h 15m'), 'පැය 2 මිනිත්තු 15')
  assert.equal(ta('2h 15m'), '2 மணி 15 நிமி')
  assert.equal(si('Row B'), 'B පේළිය')
  assert.equal(ta('Row B'), 'B வரிசை')
  assert.equal(si('LKR 3,200 per pair'), 'රු. 3,200 යුගලයකට')
  assert.equal(ta('LKR 3,200 per pair'), 'ரூ. 3,200 ஒரு ஜோடிக்கு')
  for (const tr of [si, ta]) {
    for (const source of [
      'Row F · beside an aisle',
      '3 seats off centre',
      '0.5 seats off centre',
      '15 seats left',
      '2d 02h 01m',
      'Hall 1 · LKR 2,500',
      'B6 · Standard · Available · LKR 1,000',
    ])
      assert.doesNotMatch(tr(source), /[A-Za-z]{2,}|[{}]/, source)
    const row = formatMessage(tr('Row {row} of {rows}'), { row: 3, rows: 10 })
    assert.match(row, /3 \/ 10/)
  }
})

test('Published fares put the amount first and preserve cinema names', () => {
  for (const [language, fare, adult] of [
    ['සිංහල', 'රු. 1,100 සිට', 'වැඩිහිටියෙකුට රු. 1,100 සිට'],
    ['தமிழ்', 'ரூ. 1,100 முதல்', 'ஒரு பெரியவருக்கு ரூ. 1,100 முதல்'],
  ]) {
    const tr = (s: string) => translate(language, s)
    const amount = tr(money(1100))
    assert.equal(formatMessage(tr('From {amount}'), { amount }), fare)
    assert.equal(formatMessage(tr('From {amount} per adult'), { amount }), adult)
    const cinema = 'Regal at One & Two'
    assert.ok(formatMessage(tr('Choose seats at {cinema}'), { cinema }).startsWith(cinema))
  }
})

test('Staff warnings translate whole sentences without changing film names or times', () => {
  const title = 'You and I at Dawn · Part Two'
  for (const lang of ['සිංහල', 'தமிழ்']) {
    const tr = (key: string) => translate(lang, key)
    const warning = tr('Conflicts with ' + title + '. Hall clears Wed 1 Sept at 19:45.')
    assert.ok(warning.includes(title))
    assert.ok(warning.includes('19:45'))
    assert.doesNotMatch(warning.replace(title, ''), /[a-zA-Z{}]/)
    for (const key of [
      'Expected a whole number between 1 and 12.',
      'Resolve 3 active screenings before closing.',
      'Resolve 12 scheduled shows before changing the title, runtime or publication.',
    ]) {
      assert.deepEqual(tr(key).match(/\d+/g), key.match(/\d+/g))
      assert.doesNotMatch(tr(key), /[A-Za-z{}]/)
    }
  }
})
