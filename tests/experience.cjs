const { chromium } = require('playwright'),
  fs = require('node:fs'),
  assert = require('node:assert/strict')
const url = process.env.TEST_URL
assert.equal(url, 'http://127.0.0.1:3116/')
const dir = 'tmp/experience/'
fs.mkdirSync(dir, { recursive: true })
;(async () => {
  const browser = await chromium.launch({ channel: 'msedge' })
  const errors = []
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1060 },
      permissions: ['clipboard-read', 'clipboard-write'],
    })
    const p = await context.newPage()
    p.setDefaultTimeout(14000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (
        ['font', 'image', 'script', 'stylesheet'].includes(r.request().resourceType()) &&
        r.status() >= 400
      )
        errors.push([r.status(), r.url()])
    })
    const shot = async (name) => {
      await p.evaluate(() => document.fonts.ready)
      await p.waitForTimeout(350)
      await p.screenshot({ path: dir + name + '.png' })
    }
    const checkWidths = async (route) => {
      for (const width of [320, 390, 768, 1024, 1440]) {
        await p.setViewportSize({ width, height: width < 600 ? 840 : 1060 })
        await p.waitForTimeout(90)
        const extra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        if (extra > 0) errors.push([route, width, extra])
        if (width === 390 || width === 1440) await shot(route + '-' + width)
      }
    }
    const bad = await p.goto(url + 'this-show-does-not-exist')
    assert.equal(bad.status(), 404)
    await p.locator('.recovery h1').waitFor()
    await checkWidths('404')
    await p.emulateMedia({ colorScheme: 'light' })
    await p.evaluate(() => localStorage.setItem('velora-theme', 'system'))
    let release
    const wait = new Promise((resolve) => {
      release = resolve
    })
    await p.route('**/api/state', async (route) => {
      await wait
      await route.abort()
    })
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    assert.equal(
      await p.locator('head script:not([type="module"]):not([defer]):not([async])').count(),
      0,
    )
    await p.locator('html[data-theme="light"] .loader').waitFor()
    const loadingAnimations = () =>
      p.locator('.loader').evaluate((el) => el.getAnimations({ subtree: true }).length)
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    assert.equal(await loadingAnimations(), 1, 'Only the progress rail should move')
    await p.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await loadingAnimations(), 0, 'Respect reduced motion during startup')
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await shot('loading')
    const openingImage = await p.locator('.hero-img').elementHandle()
    release()
    await p.locator('.signal').waitFor()
    await shot('offline')
    await p.unroute('**/api/state')
    await p.locator('.signal button').click()
    await p.locator('.quick-show').waitFor()
    assert.ok(
      await openingImage.evaluate((image) => image === document.querySelector('.hero-img')),
      'Keep the opening image mounted when availability arrives',
    )
    await checkWidths('home')
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await p.getByRole('heading', { name: 'Popular now' }).waitFor()
    await p.getByRole('heading', { name: 'Recently added' }).waitFor()
    await p.evaluate(() => window.scrollTo(0, 0))
    for (const hash of ['unknown', 'film/missing', 'cinemas/gone', 'showtimes/missing']) {
      await p.goto(url + '#' + hash)
      await p.waitForSelector('main[data-view="' + hash.split('/')[0] + '"] .recovery')
    }
    console.log('HTTP 404, broken links, initial loading, disconnect and retry passed')
    await p.setViewportSize({ width: 390, height: 844 })
    await p.goto(url + '#home')
    await p.evaluate(() => localStorage.setItem('velora-theme', 'dark'))
    await p.reload()
    await p.locator('main[data-view="home"] .quick-show').waitFor()
    assert.equal(await p.getAttribute('html', 'data-theme'), 'dark')
    console.log('Non-blocking startup, system theme and saved override passed')
    const firstShelf = p.locator('.home > .shelf')
    await firstShelf.locator('.poster h3').first().waitFor()
    assert.equal(await p.locator('.pending-shelf').count(), 0)
    assert.equal(await firstShelf.locator('.poster h3').count(), 6)
    assert.equal(await firstShelf.locator('.cover img').count(), 4)
    await p.evaluate(() => document.fonts.ready)
    const cover = firstShelf.locator('.cover').first()
    const frame = await cover.boundingBox()
    await cover.locator('img').evaluate((image) => image.decode())
    assert.deepEqual(await cover.boundingBox(), frame, 'Decoding a poster must keep its frame stable')
    assert.deepEqual(await cover.locator('img').boundingBox(), frame, 'Artwork fills the frame')
    await firstShelf.evaluate((row) => {
      row.scrollLeft = row.scrollWidth
    })
    const lastPoster = firstShelf.locator('.poster').last()
    await lastPoster.locator('.cover img').evaluate((image) => image.decode())
    const lastFilm = lastPoster.locator('a').first()
    await lastFilm.focus()
    assert.equal(await lastFilm.evaluate((a) => a === document.activeElement), true)
    const y = await p.evaluate(() => window.scrollY)
    assert.ok(y > 0, 'Focusing the last film should bring the shelf into view')
    await lastFilm.click()
    await p.locator('main[data-view="film"] h1').waitFor()
    await p.goBack()
    await firstShelf.locator('.poster h3').first().waitFor()
    assert.ok(
      Math.abs((await p.evaluate(() => window.scrollY)) - y) <= 1,
      'Restore shelf scroll position',
    )
    console.log('Mobile shelf loaded on first visit and retained scroll position on return')
    await p.setViewportSize({ width: 390, height: 640 })
    await p.reload()
    const banner = p.locator('.double-banner')
    await banner.waitFor()
    assert.equal(await p.locator('.double-art img, .promos').count(), 0)
    await banner.focus()
    await p.keyboard.press('Tab')
    const mood = p.locator('.promos a[href="#mood"]')
    await mood.waitFor()
    assert.ok(await mood.evaluate((a) => a === document.activeElement))
    assert.equal(await p.locator('.double-art img').count(), 3)
    await p.reload()
    await banner.waitFor()
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await p.locator('.promos').waitFor()
    await p.getByRole('heading', { name: 'Recently added' }).waitFor()
    console.log('Lower home panels loaded on keyboard focus and on scroll')
    await p.setViewportSize({ width: 1440, height: 1060 })
    console.log('All six mobile titles available and distant artwork loaded on scroll')
    await p.locator('.double-banner').click()
    await p.locator('.bill-film').first().waitFor()
    await checkWidths('double')
    const pair = () => p.locator('.bill-film h2').allTextContents()
    const first = await pair()
    assert.notEqual(first[0], first[1])
    await p.getByLabel('Next pairing').click()
    await p.getByLabel('Previous pairing').click()
    assert.deepEqual(await pair(), first)
    await p.locator('.bill-controls input[type=number]').last().fill('100')
    await p.locator('.bill-results .empty').waitFor()
    await p.locator('.bill-results button').click()
    await p.getByText('Copy itinerary', { exact: true }).click()
    const read = () => p.evaluate(() => navigator.clipboard.readText())
    const plan = await read()
    assert.ok(plan.startsWith(url + '#double?'))
    const shared = await browser.newPage()
    await shared.goto(plan)
    await shared.locator('.bill-film h2').first().waitFor()
    assert.deepEqual(await shared.locator('.bill-film h2').allTextContents(), first)
    await shared.close()
    // Focus the first available seat as soon as it appears, before the next paint.
    await p.evaluate(() => {
      const observer = new MutationObserver(() => {
        const seat = document.querySelector('button.seat:enabled')
        if (!seat) return
        observer.disconnect()
        seat.focus()
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
    await p.locator('.bill-film .btn').first().click()
    await p.locator('.seat-map').waitFor()
    await p.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    assert.equal(await p.locator('button.seat:focus').count(), 1, 'New page stole seat focus')
    assert.equal(await p.locator('.seat.Selected').count(), 2)
    await p.locator('.seat-tools select').selectOption('VIP')
    assert.ok((await p.locator('.outside-tier').count()) > 0)
    assert.equal(await p.locator('.VIP.outside-tier').count(), 0)
    await p.locator('.seat-tools button').click()
    const caption = p.locator('.seat-caption h2')
    const original = await caption.textContent()
    const preview = p.getByRole('img', { name: /Estimated screen position/ })
    await preview.waitFor()
    const backdrop = await p
      .locator('dialog[open]')
      .evaluate((dialog) => getComputedStyle(dialog, '::backdrop').backgroundColor)
    assert.match(backdrop, /^rgb\(/, 'The preview backdrop must be opaque')
    const view = () =>
      preview.evaluate((canvas) => {
        const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
        let sum = 0
        for (let i = 0; i < pixels.length; i += 64) sum += pixels[i]
        return sum
      })
    const before = await view()
    assert.ok(before > 0)
    await p.getByLabel('Next seat', { exact: true }).click()
    assert.notEqual(original, await caption.textContent())
    await checkWidths('perspective')
    assert.notEqual(await view(), before)
    assert.match(await preview.getAttribute('aria-label'), new RegExp(await caption.textContent()))
    await p.keyboard.press('Escape')
    await p.locator('.seat-tools select').selectOption('')
    await p.evaluate(() => scrollTo(0, 0))
    await checkWidths('seats')
    await p.locator('.seat-summary .primary').click()
    await p.locator('dialog .demo button').first().click()
    await p.locator('main[data-view=review] .primary').click()
    await p.locator('main[data-view=checkout] button.primary').click()
    await p.waitForSelector('.code img')
    const ref = await p.locator('.code .mono').innerText()
    const qr = await p.locator('.code img').getAttribute('src')
    await p.locator('details.costs summary').click()
    assert.equal(await p.locator('.cost-share').count(), 2)
    await p.getByText('By ticket', { exact: true }).click()
    await p.getByText('Copy breakdown', { exact: true }).click()
    const note = await read()
    assert.ok(
      note.includes('LKR') && !note.includes(ref) && !note.includes('VL-') && !note.includes(original),
    )
    await p.locator('details.costs').scrollIntoViewIfNeeded()
    await shot('split')
    await p.locator('main a[href^="#double?"]').click()
    await p.locator('.bill-film a[href^="#pass/"]').first().waitFor()
    assert.deepEqual(await pair(), first)
    console.log(
      'Itinerary, seat filters, perspective, group checkout, cost privacy and return to plan passed',
    )
    await p.locator('.tools .icon:has(.lucide-sun)').click()
    await p.waitForSelector('html[data-theme=light]')
    await p.evaluate(() => scrollTo(0, 0))
    await checkWidths('light')
    await p.goto(url + '#home')
    await p.locator('.quick-show').waitFor()
    await p.evaluate(() => scrollTo(0, 0))
    await shot('day')
    const staff = await browser.newPage()
    staff.setDefaultTimeout(12000)
    await staff.goto(url)
    await staff.locator('.signin').click()
    await staff.locator('.demo button').last().click()
    await staff.waitForSelector('.tools .user')
    await staff.goto(url + '#admin/verify')
    await staff.waitForSelector('.admin-content .lucide-camera')
    const camera = staff.locator('button:has(.lucide-camera)')
    const reference = staff.getByLabel('Ticket reference', { exact: true })
    const confirm = staff.getByText('Confirm check-in', { exact: true })
    await staff.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException('Permission denied', 'NotAllowedError')
      }
    })
    await camera.click()
    await staff
      .getByRole('status')
      .getByText(/Camera unavailable/)
      .waitFor()
    assert.equal(await staff.locator('video').count(), 0)
    assert.ok(await reference.evaluate((input) => input === document.activeElement))
    await reference.fill(ref)
    await reference.press('Enter')
    await confirm.waitFor()
    await staff.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement('canvas')
        window.testStream = canvas.captureStream(1)
        return window.testStream
      }
    })
    await camera.click()
    await staff.waitForFunction(() => window.testStream?.active)
    assert.equal(await confirm.count(), 0)
    assert.equal(await reference.inputValue(), '')
    await camera.click()
    await staff.waitForFunction(() => !window.testStream.active)
    await camera.click()
    await staff.waitForFunction(() => window.testStream.active)
    await staff.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
    })
    await staff.waitForFunction(() => !window.testStream.active && !document.querySelector('video'))
    console.log('Camera denial, reference focus, manual stop and simulated backgrounding passed')
    // Supply the issued QR as video. No physical camera is opened during the test.
    await staff.evaluate((src) => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 480
        const ctx = canvas.getContext('2d')
        const image = new Image()
        image.src = src
        await image.decode()
        const stream = canvas.captureStream(8)
        window.testStream = stream
        const interval = setInterval(() => {
          if (!stream.active) {
            clearInterval(interval)
            return
          }
          ctx.fillStyle = 'white'
          ctx.fillRect(0, 0, 480, 480)
          ctx.drawImage(image, 60, 60, 360, 360)
        }, 120)
        return stream
      }
    }, qr)
    await camera.click()
    await confirm.waitFor()
    await staff.waitForFunction(() => !window.testStream.active)
    assert.equal(await staff.locator('.admin-content input').inputValue(), ref)
    await staff.getByText('Confirm check-in', { exact: true }).click()
    await staff.getByText('Accepted', { exact: true }).waitFor()
    await camera.click()
    await staff.getByText('Already used', { exact: true }).waitFor()
    await staff.waitForFunction(() => !window.testStream.active)
    await staff.screenshot({ path: dir + 'admission.png' })
    await staff.close()
    console.log('Simulated QR camera stream, admission and repeated scan passed')
    assert.deepEqual(errors, [])
    console.log('Five widths and two themes passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
