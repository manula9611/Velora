// Use the installed browsers and the desktop's own screen size, without a device profile.
const { chromium } = require('@playwright/test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const url = process.env.TEST_URL
assert.equal(url, 'http://127.0.0.1:3119/')
assert.equal(process.env.VELORA_FIXTURES, '1')
const dir = 'tmp/desktop'
fs.mkdirSync(dir, { recursive: true })
const browsers = []
const results = {
  at: new Date(),
  build: fs.readFileSync('.next/BUILD_ID', 'utf8').trim(),
  revision: fs.existsSync('.git')
    ? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    : undefined,
  platform: process.platform,
  browsers: [],
  checks: [],
  passed: false,
}
const record = (description) => {
  results.checks.push(description)
  console.log(description)
}
const errors = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
async function open(channel) {
  const browser = await chromium.launch({ channel, headless: false })
  browsers.push(browser)
  const context = await browser.newContext({ viewport: null })
  const p = await context.newPage()
  p.setDefaultTimeout(18000)
  p.on('pageerror', (e) => errors.push(e.name))
  await p.goto(url)
  await p.locator('.quick-show').waitFor()
  assert.equal(p.viewportSize(), null)
  const display = await p.evaluate(() => ({
    screen: [screen.width, screen.height],
    viewport: [innerWidth, innerHeight],
    pixelRatio: devicePixelRatio,
    touchPoints: navigator.maxTouchPoints,
    mobile: navigator.userAgentData.mobile,
    secureContext: isSecureContext,
    overflow: document.documentElement.scrollWidth > innerWidth,
  }))
  assert(!display.mobile && display.secureContext && !display.overflow)
  results.browsers.push({ channel, version: browser.version(), ...display })
  return p
}

async function desktop() {
  const customer = await open('chrome')
  await customer.goto(url + '#together')
  const tomorrow = new Date(Date.now() + 86400000 + 330 * 60000).toISOString().slice(0, 10)
  await customer.getByLabel('From date').fill(tomorrow)
  const match = customer.locator('.group-matches article').first()
  await match
    .getByText(/F7 · F8 · F9 · F10/)
    .first()
    .waitFor()
  assert.match(await match.innerText(), /4,000/)
  await match.locator('a').first().press('Enter')
  const seat = customer.locator('button[data-seat=F7]')
  await seat.waitFor()
  assert.equal(await seat.getAttribute('aria-pressed'), 'true')
  assert.match(await seat.getAttribute('aria-label'), /F7.*Standard.*Selected.*1,000/)
  await seat.press('ArrowRight')
  assert.equal(await customer.locator('button.seat:focus').getAttribute('data-seat'), 'F8')
  await customer.keyboard.press('Space')
  await customer.locator('[data-seat=F8][aria-pressed=false]').waitFor()
  await customer.keyboard.press('Space')
  await customer.locator('[data-seat=F8][aria-pressed=true]').waitFor()
  assert.equal(await customer.locator('button.seat.Selected').count(), 4)
  record('Chrome group selection, seat labels and keyboard controls')
  await customer.getByRole('button', { name: /^Review selection(?: LKR 4,000)?$/ }).press('Enter')
  await button(customer, 'Demo customer').click()
  await customer.getByRole('link', { name: 'Continue to checkout' }).click()
  await customer.locator('main[data-view=checkout] button.primary').click()
  const pass = customer.locator('.code')
  const reference = await pass.locator('.mono').innerText()
  await pass.locator('img').waitFor()
  const qr = await pass.locator('img').getAttribute('src')
  assert.match(reference, /^VL-/)
  await customer.getByText('Offline CinemaPass', { exact: true }).click()
  await button(customer, 'Save offline').click()
  await customer.getByText(/Saved on this device/).waitFor()
  const ctx = customer.context()
  await ctx.setOffline(true)
  const wallet = await ctx.newPage()
  await wallet.goto(url + 'wallet/pass.html')
  assert.equal(await wallet.evaluate(() => navigator.onLine), false)
  assert.equal(await wallet.locator('code').innerText(), reference)
  assert.equal(await wallet.locator('article img').getAttribute('src'), qr)
  await ctx.setOffline(false)
  record('Saved ticket reopened in a new Chrome tab with browser networking disabled')

  const staff = await open('msedge')
  await staff.locator('.signin').click()
  await button(staff, 'Demo admin').click()
  await staff.locator('.tools .user').waitFor()
  await staff.goto(url + '#admin/verify')
  await staff.context().grantPermissions([], { origin: url })
  const permission = await staff.evaluate(
    async () => (await navigator.permissions.query({ name: 'camera' })).state,
  )
  assert.equal(permission, 'denied')
  await button(staff, 'Scan QR code').click()
  await staff
    .getByRole('status')
    .getByText(/Camera unavailable/)
    .waitFor()
  const field = staff.getByLabel('Ticket reference', { exact: true })
  assert.ok(await field.evaluate((input) => input === document.activeElement))
  await staff.keyboard.type(reference)
  await staff.keyboard.press('Enter')
  await button(staff, 'Confirm check-in').click()
  await staff.getByText('Accepted', { exact: true }).waitFor()
  await button(staff, 'Verify reference').click()
  await staff.getByText('Already used', { exact: true }).waitFor()
  record('Edge camera permission denied, keyboard fallback, admission and repeat rejection')
  await customer.bringToFront()
  await customer.goto(url + '#history')
  await wallet.getByText('No active passes saved on this device.').waitFor({ state: 'attached' })
  record('Chrome removed the used pass after synchronizing with the staff session')
  assert.deepEqual(errors, [])
  results.passed = true
}

desktop()
  .catch((error) => {
    console.error(error.message.replace(/VL-[A-Z0-9]+/g, '[ticket]'))
    process.exitCode = 1
  })
  .finally(async () => {
    await Promise.all(browsers.map((browser) => browser.close()))
    fs.writeFileSync(dir + '/results.json', JSON.stringify(results, null, 2) + '\n')
  })
