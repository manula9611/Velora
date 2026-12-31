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
    p.on('popup', () => errors.push('Booking opened a second tab'))
    p.on('response', (r) => {
      if (r.request().resourceType() === 'image' && r.status() >= 400) errors.push(r.url())
    })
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
    await p.goto(site)
    const book = p.getByRole('link', { name: 'Book tickets', exact: true })
    const showtimes = await book.getAttribute('href')
    assert.match(showtimes, /^#showtimes\//)
    await book.click()
    await p.locator('main[data-view=showtimes] .show .btn.primary').first().waitFor()
    assert.equal(p.url(), site + showtimes)
    const seats = p.locator('.show .btn.primary').first()
    const seatLink = await seats.getAttribute('href')
    assert.match(seatLink, /^#seats\//)
    await seats.click()
    await p.locator('.seat-map').waitFor()
    assert.equal(p.url(), site + seatLink)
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
      assert.equal(v.others?.length || 0, 0)
      assert.equal(await p.locator('main a[href*="bookmyshow"]').count(), 0)
      if (expected.length) {
        const day = localDate(Math.min(...expected.map((s) => s.start)))
        assert.equal(selected, day, v.name)
        const links = await p
          .locator('main .show a.btn.primary')
          .evaluateAll((anchors) => anchors.map((a) => [a.getAttribute('href'), a.target]))
        assert.deepEqual(
          links.sort(),
          expected
            .filter((s) => localDate(s.start) === day)
            .map((s) => ['#seats/' + s.id, ''])
            .sort(),
          v.name,
        )
      }
    }
    await p.goto(site + '#showtimes')
    await p.waitForSelector('main[data-view=showtimes]')
    const future = data.shows.filter((s) => s.start > data.now + 600000)
    const offer =
      future.find((s) => data.movies.some((m) => m.id === s.movie && !m.runtime)) || future[0]
    assert.ok(offer, 'No future offers. Refresh the dated source snapshot.')
    await p.locator('main input[type=date]').fill(localDate(offer.start))
    const choice = p.locator('a[href="#seats/' + offer.id + '"]')
    await choice.waitFor()
    await capture('schedule')
    await p.setViewportSize({ width: 390, height: 900 })
    await capture('phone')
    await choice.click()
    await p.locator('.seat-map').waitFor()
    assert.equal(await p.locator('main a[href*="bookmyshow"]').count(), 0)
    await p.locator('.booking-notice').waitFor()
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
    const outcome = p.locator('main[data-view=checkout] select')
    await outcome.waitFor()
    await p.locator('.language-picker select').selectOption('සිංහල')
    await p.waitForSelector('html[lang=si] main[data-view=checkout]')
    await outcome.selectOption('Decline')
    await p.locator('main button.primary').click()
    await p.locator('main[data-view=failed] a.btn.primary').click()
    await outcome.waitFor()
    await p.locator('.language-picker select').selectOption('தமிழ்')
    await p.waitForSelector('html[lang=ta] main[data-view=checkout]')
    await outcome.selectOption('Cancel')
    await outcome.selectOption('Success')
    await p.locator('main button.primary').click()
    await p.locator('.code img').waitFor()
    assert.ok(p.url().startsWith(site + '#confirmed/'))
    assert.equal(p.context().pages().length, 1)
    assert.equal((await state()).orders.filter((o) => o.show === offer.id).length, 1)
    assert.equal((await state()).orders.find((o) => o.show === offer.id).total, offer.prices.Standard)
    console.log('One simulated sale matched the displayed price', offer.prices.Standard)
    for (const [code, label] of [
      ['si', 'සිංහල'],
      ['ta', 'தமிழ்'],
    ]) {
      await p.goto(site + '#showtimes')
      await p.locator('main input[type=date]').fill(localDate(offer.start))
      await p.locator('.language-picker select').selectOption(label)
      await p.waitForSelector('html[lang=' + code + '] .show a.btn.primary')
      await p.setViewportSize({ width: 320, height: 840 })
      await capture(code)
      await choice.click()
      const notice = p.locator('.booking-notice')
      await notice.waitFor()
      const fare = offer.prices.Standard.toLocaleString('en-US')
      const localized = code === 'si' ? 'රු. ' + fare + ' සිට' : 'ரூ. ' + fare + ' முதல்'
      assert.ok((await notice.locator('strong').innerText()).includes(localized), localized)
      assert.equal(await p.locator('main a[href*="bookmyshow"]').count(), 0)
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
