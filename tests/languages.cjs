const { chromium } = require('playwright'),
  fs = require('fs'),
  assert = require('node:assert/strict')
const url = process.env.TEST_URL
assert.equal(url, 'http://127.0.0.1:3110/')
const out = 'tmp/locales'
fs.mkdirSync(out, { recursive: true })
;(async () => {
  const b = await chromium.launch({ channel: 'msedge' })
  const errors = []
  try {
    for (const [lang, code] of [
      ['සිංහල', 'si'],
      ['தமிழ்', 'ta'],
    ]) {
      const context = await b.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 0.75,
        hasTouch: true,
      })
      const p = await context.newPage()
      p.setDefaultTimeout(12000)
      p.on('pageerror', (e) => errors.push(e.message))
      let initialReads = 0
      let translations = 0
      p.on('request', (request) => {
        if (request.url() === url + 'api/state') initialReads++
        if (request.url().includes('/cinema/messages-')) translations++
      })
      await p.goto(url)
      await p.waitForSelector('.quick-show')
      assert.equal(initialReads, 1, 'The initial state preload must be reused')
      assert.equal(translations, 0, 'The English home page should skip the translation bundle')
      const savedLanguage = () => p.evaluate(() => localStorage.getItem('velora-language'))
      assert.equal(await savedLanguage(), null, 'The default language is not a guest choice')
      const englishTitle = await p.title()
      await p.locator('.language-picker select').selectOption(lang)
      const localized = () => p.waitForSelector('html[lang=' + code + '] .language-picker')
      await localized()
      assert.equal(await savedLanguage(), lang)
      assert.notEqual(await p.title(), englishTitle)
      assert.equal(translations, 1, 'Selecting a translated language should fetch its copy once')
      await p.reload()
      await localized()
      await p.locator('.quick-show').waitFor()
      const texts = {}
      async function inspect(route, snap = false) {
        await p.evaluate(() => document.fonts.ready)
        await p.waitForTimeout(140)
        assert.equal(await p.locator('html').getAttribute('lang'), code)
        texts[route] = await p.locator('body').innerText()
        if (route === 'double') assert.doesNotMatch(texts[route], /\bTBC\b/)
        assert.doesNotMatch(
          texts[route],
          /\b(Simulate payment|Genres|Cinema staff|Sign in|Showtimes|Book tickets|Choose seats|Review booking|Now showing|Bookings|Search movies|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/,
          code + ' ' + route,
        )
        const labels = await p.locator('[aria-label], [title], [placeholder]').evaluateAll((nodes) =>
          nodes
            .flatMap((node) =>
              ['aria-label', 'title', 'placeholder'].map((name) => node.getAttribute(name)),
            )
            .filter(Boolean)
            .join(' '),
        )
        assert.doesNotMatch(
          texts[route] + ' ' + labels,
          /\{[a-zA-Z]+\}|\b(undefined|per pair|seats left|seats off centre|Choose seats at|Your choice|Seat categories|Previous seat|Next seat|Screen angle|Search movies|Zoom in|Zoom out|Show password|Hide password|Select best seats|Book first film|Book second film|Row [A-P]|minutes between films|guests)\b/,
          code + ' ' + route,
        )
        for (const width of [320, 390, 768, 1440]) {
          await p.setViewportSize({ width, height: width > 768 ? 960 : 844 })
          if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth))
            errors.push(code + ' ' + route + ' overflow ' + width)
          if (route === 'seat-preview') {
            const [close, back, next] = await p
              .locator('dialog .icon')
              .evaluateAll((buttons) =>
                buttons.map((button) => button.getBoundingClientRect().toJSON()),
              )
            for (const box of [back, next, close]) {
              assert.ok(box.width >= 44 && box.height >= 44, code + ' tap target at ' + width)
              assert.ok(box.left >= 0 && box.right <= width)
            }
            assert.ok(Math.abs(back.top - next.top) < 1 && back.right < next.left)
            assert.ok(close.left >= next.left - 1)
          }
          if (snap && [390, 1440].includes(width)) {
            await p.waitForTimeout(310)
            await p.screenshot({
              path: out + '/' + code + '-' + route.replaceAll('/', '-') + '-' + width + '.png',
            })
          }
        }
        await p.setViewportSize({ width: 390, height: 844 })
      }
      async function go(route, snap = false) {
        await p.goto(url + '#' + route)
        await p.waitForSelector('main[data-view="' + route.split('/')[0] + '"] h1')
        if (route.startsWith('admin')) await p.waitForSelector('.admin-content')
        await inspect(route, snap)
      }
      const body = await p.locator('body').innerText()
      assert.ok(body.includes(code === 'si' ? 'දැන් තිරගත වේ' : 'இப்போது திரையில்'))
      await inspect('home', true)
      for (const r of [
        'explore',
        'soon',
        'film/lk00',
        'cinemas',
        'cinemas/v0',
        'showtimes',
        'mood',
        'help',
        'privacy',
        'about',
        'double',
        'together',
      ])
        await go(r, r === 'together' || r === 'double')
      await p.locator('.group-matches .primary').first().click()
      await p.waitForSelector('.seat-map')
      await inspect('seats', true)
      const names = await p
        .locator('.seat-map .seat')
        .evaluateAll((seats) => seats.map((b) => b.getAttribute('aria-label')))
      assert.ok(names.length >= 36)
      for (const label of names) {
        assert.match(label, code === 'si' ? /\p{Script=Sinhala}/u : /\p{Script=Tamil}/u)
        assert.doesNotMatch(
          label,
          /\b(Available|Held|Selected|Booked|Companion|Wheelchair|Standard|Couple|LKR)\b/,
        )
      }
      await p.locator('.seat-tools button').click()
      await p.waitForSelector('.seat-theatre')
      await inspect('seat-preview', true)
      assert.match(await p.locator('.seat-caption small').innerText(), /\d+ \/ \d+/)
      const original = await p.locator('.seat-caption h2').innerText()
      await p.locator('.seat-navigation button').last().click()
      assert.notEqual(await p.locator('.seat-caption h2').innerText(), original)
      await p.keyboard.press('Escape')
      await p.locator('.seat-summary .primary').click()
      await p.locator('dialog .demo button').first().click()
      await p.waitForSelector('main[data-view=review] .primary')
      // Clear the browser choice to test the profile on its own.
      const choose = async (value, tag) => {
        await p.locator('.language-picker select').selectOption(value)
        await p.waitForSelector('html[lang=' + tag + '] .language-picker')
      }
      await choose('English', 'en')
      await choose(lang, code)
      await p.evaluate(() => localStorage.removeItem('velora-language'))
      await p.reload()
      await localized()
      await p.waitForSelector('main[data-view=review] .primary')
      await p.waitForFunction((saved) => localStorage.getItem('velora-language') === saved, lang)
      await inspect('review')
      await p.locator('main .primary').click()
      await p.waitForSelector('main[data-view=checkout] .primary')
      await inspect('checkout')
      await p.locator('main button.primary').click()
      await p.waitForSelector('.code img')
      await inspect('pass', true)
      const download = p.waitForEvent('download')
      await p.locator('button:has(.lucide-download)').click()
      await (await download).saveAs(out + '/' + code + '.pdf')
      assert.equal(fs.readFileSync(out + '/' + code + '.pdf').toString('ascii', 0, 4), '%PDF')
      const ref = await p.locator('.mono').innerText()
      await p.locator('details:has(a[href*="wallet"]) summary').click()
      await p.locator('details:has(a[href*="wallet"]) button').click()
      await p.waitForFunction(
        () => JSON.parse(localStorage.getItem('velora-offline-v1') || '[]').length === 1,
      )
      await p.context().setOffline(true)
      try {
        const wallet = await p.context().newPage()
        await wallet.goto(url + 'wallet/pass.html')
        assert.equal(await wallet.locator('html').getAttribute('lang'), code)
        assert.equal(await wallet.locator('code').innerText(), ref)
        assert.equal(
          await wallet.locator('article img').getAttribute('src'),
          await p.locator('.code img').getAttribute('src'),
        )
        await wallet.close()
      } finally {
        await p.context().setOffline(false)
      }
      await p.locator('a[href^="#order/"]').first().click()
      await p.waitForSelector('main[data-view=order] .danger')
      let prompt = ''
      p.once('dialog', (d) => {
        prompt = d.message()
        return d.accept()
      })
      await p.locator('main button.danger').click()
      await p.locator('.code img').waitFor({ state: 'hidden' })
      assert.ok(prompt.includes(ref))
      assert.doesNotMatch(prompt, /Cancel |releases the seats|\{[a-z]+\}/)
      for (const r of ['account', 'profile', 'watchlist', 'journey', 'tickets', 'history']) await go(r)
      await p.locator('.tools .user').click()
      await p.locator('.menu button').last().click()
      await p.locator('.signin').waitFor()
      assert.equal(await p.locator('html').getAttribute('lang'), code)
      await p.locator('.signin').click()
      await p.locator('.demo button').last().click()
      await p.waitForSelector('.user')
      for (const r of [
        'overview',
        'movies',
        'cinemas',
        'halls',
        'showtimes',
        'prices',
        'bookings',
        'users',
        'verify',
        'logs',
        'reports',
      ])
        await go('admin/' + r, r === 'overview')
      fs.writeFileSync(out + '/' + code + '.json', JSON.stringify(texts, null, 2))
      console.log(code, Object.keys(texts).length, 'screens')
      await context.close()
    }
    assert.deepEqual(errors, [])
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
