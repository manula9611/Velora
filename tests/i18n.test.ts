import assert from 'node:assert/strict'
import test from 'node:test'
import { translate, languageName, languageCode, formatMessage } from '../app/i18n'
import messages from '../app/messages.json'
import { catalogue } from '../lib/seed'
import { dateLabel } from '../lib/model'

test('Every translation preserves the placeholders and uses the intended script', () => {
  const variables = (s: string) => s.match(/\{\w+\}/g)?.sort() ?? []
  for (const [key, pair] of Object.entries(messages)) {
    assert.equal(pair.length, 2, key)
    pair.forEach((s, i) => {
      if (key !== 'SmartSeat ·')
        assert.match(s, i === 0 ? /\p{Script=Sinhala}/u : /\p{Script=Tamil}/u, key)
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
