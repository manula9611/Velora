// Run against a disposable, seeded server only.
const { chromium } = require('@playwright/test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const url = process.env.TEST_URL || 'http://127.0.0.1:3110/'
const out = path.join('tmp', 'browser')
fs.mkdirSync(out, { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    channel: process.env.EDGE_CHANNEL || 'msedge',
    headless: true,
  })
  const errors = []
  async function open(width, height) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500 })
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => errors.push('Client error: ' + e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
        errors.push(m.text().slice(0, 340))
    })
    await page.goto(url)
    await page.locator('.hero h1').waitFor()
    return page
  }
  const snap = async (p, file) => {
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(500)
    await p.screenshot({ path: path.join(out, file + '.png'), fullPage: true })
    const width = await p.evaluate(() => document.body.scrollWidth)
    if (width > p.viewportSize().width) errors.push(file + ' page width ' + width)
  }
  const button = (p, name) => p.getByRole('button', { name, exact: true })
  const link = (p, name) => p.getByRole('link', { name, exact: true })
  const route = async (p, r) => {
    await p.goto(url + '#' + r)
    await p.waitForTimeout(350)
  }
  try {
    const p = await open(1440, 970),
      mobile = await open(390, 844)
    await mobile.locator('.hero-img').evaluate((img) => img.decode())
    const art = await mobile
      .locator('.hero-img')
      .evaluate((img) => ({ src: img.currentSrc, width: img.naturalWidth }))
    assert.match(art.src, /\/responsive\/wide-102\.avif$/)
    assert.ok(art.width > 0 && art.width <= 640)
    assert.ok((await mobile.request.get(art.src)).headers()['content-type'].includes('image/avif'))
    await button(p, 'Next featured movie').click()
    assert.equal(await p.locator('.hero h1').innerText(), 'DUNE: PART THREE')
    await button(p, 'Toggle theme').click()
    await button(p, 'Coming soon').click()
    await snap(p, 'light')
    await button(p, 'Toggle theme').click()
    await link(p, 'Together').click()
    const nextDate = new Date(Date.now() + 86400000 + 330 * 60000).toISOString().slice(0, 10)
    await p.getByLabel('From date').fill(nextDate)
    await p.locator('article .btn.primary').first().waitFor()
    await snap(p, 'together')
    const first = p.locator('article.panel').first()
    assert.match(await first.innerText(), /F7 · F8 · F9 · F10/)
    assert.match(await first.innerText(), /20:35/)
    assert.match(await first.innerText(), /4,000/)
    await first.locator('a').click()
    await p.locator('.seat-map').waitFor()
    assert.equal(await p.locator('.Selected').count(), 4)
    await button(p, 'Compare seats').click()
    assert.equal(await p.locator('.view-option').count(), 2)
    await p.locator('.view-option button').first().click()
    assert.equal(await p.locator('.Selected').count(), 4)
    const seats = p.url().split('#')[1]
    await snap(p, 'seats')
    await route(mobile, seats)
    await snap(mobile, 'seats-mobile')
    await button(p, 'Review selection').click()
    await button(p, 'Demo customer').click()
    await link(p, 'Continue to checkout').waitFor()
    await p.reload()
    await link(p, 'Continue to checkout').waitFor()
    await mobile.reload()
    await mobile.locator('.seat.Held').first().waitFor()
    assert.equal(await mobile.locator('.Held').count(), 4)
    console.log('Held seats visible after refresh in two sessions')
    await link(p, 'Continue to checkout').click()
    await p.locator('main select').selectOption('Decline')
    await p.locator('button.primary').click()
    await link(p, 'Retry payment').click()
    await p.locator('button.primary').click()
    await p.locator('.code img').waitFor()
    const ref = await p.locator('.mono').innerText()
    console.log('Confirmed', ref)
    const dl = p.waitForEvent('download')
    await button(p, 'Download PDF').click()
    const download = await dl
    await download.saveAs(path.join(out, 'ticket.pdf'))
    assert.ok(fs.readFileSync(path.join(out, 'ticket.pdf')).toString('ascii', 0, 4) === '%PDF')
    await snap(p, 'ticket')
    const qr = await p.locator('.code img').getAttribute('src')
    const raw = await require('sharp')(Buffer.from(qr.split(',')[1], 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    assert.equal(
      require('jsqr')(new Uint8ClampedArray(raw.data), raw.info.width, raw.info.height).data,
      ref,
    )
    console.log('Decoded ticket QR matches booking reference')
    await p.getByText('Offline CinemaPass', { exact: true }).click()
    await button(p, 'Save offline').click()
    await p.getByText(/Saved on this device/).waitFor()
    await p.context().setOffline(true)
    const wallet = await p.context().newPage()
    await wallet.goto(url + 'wallet/pass.html')
    assert.equal(await wallet.locator('code').innerText(), ref)
    assert.equal(await wallet.locator('article img').getAttribute('src'), qr)
    await p.context().setOffline(false)
    console.log('Saved QR and reference available offline')
    await p.reload()
    await p.locator('.code img').waitFor()
    assert.equal(await p.locator('.mono').innerText(), ref)
    await mobile.reload()
    await mobile.locator('.seat.Booked').first().waitFor()
    for (const n of [7, 8, 9, 10])
      assert.equal(await mobile.locator('.seat.Booked[data-seat=F' + n + ']').count(), 1)
    await button(mobile, 'Sign in').click()
    await button(mobile, 'Demo admin').click()
    await mobile.locator('.user').waitFor()
    await route(mobile, 'admin/verify')
    await mobile.locator('input[placeholder*="VL"]').fill(ref)
    await button(mobile, 'Verify reference').click()
    await button(mobile, 'Confirm check-in').click()
    await mobile.getByText('Accepted', { exact: true }).waitFor()
    await button(mobile, 'Verify reference').click()
    await mobile.getByText('Already used', { exact: true }).waitFor()
    await snap(mobile, 'verified')
    console.log('PDF and ticket persisted, one admission, duplicate rejected')
    await route(p, 'history')
    await wallet.getByText('No active passes saved on this device.').waitFor({ state: 'attached' })
    await wallet.close()
    await p.locator('.film-summary').first().waitFor()
    await snap(p, 'history')
    await route(p, 'together')
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    // Late in the day there can be just one affordable screening left tonight.
    await p.getByLabel('From date').fill(nextDate)
    await p
      .getByLabel('To date')
      .fill(new Date(Date.parse(nextDate) + 86400000).toISOString().slice(0, 10))
    await p.locator('.group-matches article').nth(1).waitFor()
    await p.getByRole('button', { name: /Poll these/ }).click()
    await link(p, 'Open poll').click()
    await button(p, 'Vote').first().click()
    await button(p, 'Withdraw').waitFor()
    await button(p, 'Withdraw').click()
    await p.locator('.poll-entry').first().getByText('0 votes').waitFor()
    console.log('Shared poll created, voted and withdrawn')
    await route(mobile, 'admin')
    await snap(mobile, 'admin-mobile')
    for (const r of [
      'movies',
      'movies?edit=new',
      'cinemas',
      'halls',
      'showtimes',
      'prices',
      'bookings',
      'users',
      'reports',
      'logs',
    ]) {
      await route(mobile, 'admin/' + r)
      await mobile.locator('.admin-content').waitFor()
      if (await mobile.evaluate(() => document.body.scrollWidth > innerWidth))
        errors.push('overflow admin/' + r)
    }
    await route(mobile, 'admin/movies?edit=new')
    await mobile.locator('input[name=title]').fill('New release')
    await mobile.locator('input[name=director]').fill('A. Director')
    await mobile.locator('input[name=cast]').fill('A. Actor')
    await mobile.locator('textarea[name=synopsis]').fill('A sample film created in the browser.')
    await mobile.locator('input[type=file]').first().setInputFiles('public/art/film-7.webp')
    await mobile.getByAltText('Poster preview').waitFor()
    await button(mobile, 'Publish movie').click()
    await mobile.getByText('New release', { exact: true }).first().waitFor()
    await mobile
      .locator('.panel')
      .filter({ hasText: 'New release' })
      .getByText('Schedule', { exact: true })
      .click()
    await mobile.getByLabel('Cinema & hall').selectOption('v0h1')
    await mobile.getByLabel('Screening date').fill(nextDate)
    await mobile.getByRole('button', { name: /Use next opening/ }).waitFor()
    assert.equal(await button(mobile, 'Publish screening').isDisabled(), true)
    await mobile.getByRole('button', { name: /Use next opening/ }).click()
    await mobile.getByText('No hall conflicts').waitFor()
    await mobile.locator('input[name=time]').fill('18:30')
    await mobile
      .getByLabel('Screening date')
      .fill(new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10))
    await button(mobile, 'Publish screening').click()
    await mobile.getByText('18:30 · New release', { exact: true }).waitFor()
    await route(p, 'explore?q=New%20release')
    await p.locator('.poster h3').getByText('New release', { exact: true }).click()
    await p.locator('.show .btn').first().waitFor()
    assert.ok((await p.locator('.detailposter').getAttribute('src')).includes('/api/artwork/'))
    console.log('Staff published a movie with uploaded art and a public showtime')
    await route(mobile, 'home')
    await mobile.locator('.user').click()
    await button(mobile, 'Sign out').click()
    await button(mobile, 'Sign in').waitFor()
    for (const r of [
      'explore',
      'cinemas',
      'cinemas/v0',
      'mood',
      'together',
      'film/lk00',
      'showtimes/lk00',
    ]) {
      await route(mobile, r)
      await snap(mobile, r.replace('/', '-') + '-mobile')
    }
    await route(mobile, seats.replace('-2?', '-1?').split('?')[0])
    await mobile.locator('[data-seat=F7]').click()
    await mobile.getByRole('button', { name: /Review selection/ }).click()
    await mobile.getByText('New to VELORA?', { exact: false }).click()
    await mobile.locator('input[name=name]').fill('Test patron')
    await mobile.locator('input[name=email]').fill('phone-' + Date.now() + '@velora.test')
    await mobile.locator('input[name=password]').fill('MobileDemo27!')
    await button(mobile, 'Create account').click()
    await link(mobile, 'Continue to checkout').click()
    await mobile.locator('button.primary').click()
    await mobile.locator('.code img').waitFor()
    await snap(mobile, 'ticket-mobile')
    await link(mobile, 'Manage booking').click()
    mobile.once('dialog', (d) => d.accept())
    await button(mobile, 'Cancel booking').click()
    await mobile.getByText('DEMO PASS / Cancelled', { exact: true }).waitFor()
    assert.equal(
      await mobile.locator('.pass .code img').count(),
      0,
      'Cancelled ticket must hide its QR',
    )
    console.log('Mobile registration, one-seat purchase and cancellation passed')
    assert.deepEqual(errors, [])
  } catch (e) {
    for (const [i, c] of browser.contexts().entries()) {
      const page = c.pages()[0]
      if (page) {
        console.log(page.url(), (await page.locator('body').innerText()).slice(0, 800))
        await snap(page, 'error-' + i)
      }
    }
    console.error(errors)
    throw e
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
