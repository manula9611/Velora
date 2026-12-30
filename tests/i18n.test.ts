import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import { loadMessages, translate, languageName, languageCode, formatMessage } from '../app/i18n'
import messages from '../app/messages.json'
import { catalogue } from '../lib/seed'
import { dateLabel } from '../lib/model'

before(loadMessages)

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
