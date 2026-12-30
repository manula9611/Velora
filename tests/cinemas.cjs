const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require('playwright')
const site = process.env.TEST_URL
const out = 'tmp/cinemas'
const localDate = (time) => new Date(time + 330 * 60000).toISOString().slice(0, 10)
assert.equal(site, 'http://127.0.0.1:3110/')
assert.equal(process.env.VELORA_FIXTURES, '0')
fs.mkdirSync(out, { recursive: true })
;(async () => {
  const b = await chromium.launch({ channel: 'msedge' })
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 900 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(16000)
    const capture = async (name) => {
      await p.evaluate(() => document.fonts.ready)
      await p.waitForTimeout(200)
      await p.screenshot({ path: out + '/' + name + '.png' })
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
    }
    const state = async () => (await p.request.get(site + 'api/state')).json()
    const data = await state()
    assert.equal(data.venues.filter((v) => v.source).length, 10)
    for (const s of data.shows) {
      assert.ok(s.seller?.startsWith('https://lk.bookmyshow.com/buytickets/'))
      assert.ok(s.prices.Standard >= 1)
    }
    await p.goto(site + '#cinemas')
    await p.waitForSelector('.branch')
    assert.equal(await p.locator('.branch').count(), 10)
    await capture('venues')
    console.log('Published cinemas', data.venues.length, 'mapped screenings', data.shows.length)
    for (const v of data.venues) {
      await p.goto(site + '#cinemas/' + v.id)
      await p.locator('main h1').filter({ hasText: v.name }).waitFor()
      const expected = data.shows.filter(
        (s) => s.start > data.now && data.halls.find((h) => h.id === s.hall).venue === v.id,
      )
      assert.equal(await p.locator('main .panel a.source-link').getAttribute('href'), v.source)
      const date = p.locator('main input[type=date]')
      const selected = await date.inputValue()
      const direct = (v.others || []).filter((o) => localDate(o.start) === selected)
      if (direct.length) {
        const links = await p
          .locator('main .provider-notice a.btn')
          .evaluateAll((anchors) => anchors.map((a) => a.href))
        assert.deepEqual(links.sort(), direct.map((o) => o.seller).sort(), v.name)
      }
      if (expected.length) {
        // The last show tonight may be sold only by the cinema, with demo seats starting tomorrow.
        const day = localDate(Math.min(...expected.map((s) => s.start)))
        if (selected !== day) {
          assert.ok(direct.length, v.name + ' should show a booking link on its opening date')
          await date.fill(day)
          console.log(v.name, 'checked seller links on', selected, 'and demo seats on', day)
        }
        await p.locator('.offer-actions a.btn').first().waitFor()
        const link = await p.locator('.offer-actions a.btn').first().getAttribute('href')
        assert.ok(
          expected.some((s) => localDate(s.start) === day && s.seller === link),
          v.name,
        )
      }
    }
    await p.goto(site + '#showtimes')
    await p.waitForSelector('main[data-view=showtimes]')
    const offer = data.shows.find((s) => s.start > data.now + 600000)
    assert.ok(offer, 'No future offers. Refresh the dated source snapshot.')
    await p.locator('main input[type=date]').fill(localDate(offer.start))
    const choice = p.locator('a[href="#seats/' + offer.id + '"]')
    await choice.waitFor()
    await capture('schedule')
    await p.setViewportSize({ width: 390, height: 900 })
    await capture('phone')
    await choice.click()
    await p.locator('.seat-map').waitFor()
    assert.equal(await p.locator('.provider-notice a').getAttribute('href'), offer.seller)
    await capture('seat-pricing')
    await p.locator('[data-seat=C5]').click()
    await p
      .getByRole('button', {
        name: 'Review selection LKR ' + offer.prices.Standard.toLocaleString('en-US'),
        exact: true,
      })
      .click()
    await p.getByRole('button', { name: 'Demo customer' }).click()
    const checkout = p.getByRole('link', { name: 'Continue to checkout' })
    await checkout.waitFor()
    const held = await state()
    assert.equal(held.hold.total, offer.prices.Standard)
    await checkout.click()
    await p.locator('main button.primary').click()
    await p.locator('.code img').waitFor()
    assert.equal((await state()).orders.find((o) => o.show === offer.id).total, offer.prices.Standard)
    console.log('One simulated sale matched the displayed price', offer.prices.Standard)
    for (const [code, label] of [
      ['si', 'සිංහල'],
      ['ta', 'தமிழ்'],
    ]) {
      await p.goto(site + '#showtimes')
      await p.locator('main input[type=date]').fill(localDate(offer.start))
      await p.locator('.language-picker select').selectOption(label)
      await p.waitForSelector('html[lang=' + code + '] .offer-actions')
      await p.setViewportSize({ width: 320, height: 840 })
      await capture(code)
      await p.goto(site + '#seats/' + offer.id)
      const notice = p.locator('.provider-notice')
      await notice.waitFor()
      const fare = offer.prices.Standard.toLocaleString('en-US')
      const localized = code === 'si' ? 'රු. ' + fare + ' සිට' : 'ரூ. ' + fare + ' முதல்'
      assert.ok((await notice.locator('strong').innerText()).includes(localized), localized)
      assert.equal(await notice.locator('a').getAttribute('href'), offer.seller)
      if (code === 'ta') {
        const lines = await p.locator('main h1').evaluate((heading) => {
          const word = document.createRange()
          word.setStart(heading.firstChild, 0)
          word.setEnd(heading.firstChild, heading.textContent.indexOf(' '))
          return new Set(Array.from(word.getClientRects(), (rect) => Math.round(rect.top))).size
        })
        assert.equal(lines, 1, 'Keep the first Tamil word together at 320px')
      }
      await notice.evaluate((panel) => panel.scrollIntoView({ block: 'center' }))
      await capture(code + '-price')
    }
    assert.deepEqual(errors, [])
    console.log(
      'Cinema links, showtimes, seat selection, checkout and translated mobile layouts passed',
    )
  } finally {
    await b.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
