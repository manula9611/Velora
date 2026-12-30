// Service calls and browser bookings need separate inventories.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const path = require('node:path')
const url = process.env.TEST_URL
assert.equal(url, 'http://127.0.0.1:3114/')
assert.notEqual(process.env.VERCEL, '1')
process.env.DATABASE_URL = ''
process.env.FIREBASE_WEB_API_KEY = ''
process.env.VELORA_SQLITE = ':memory:'
process.env.VELORA_ADMIN_PASSWORD = 'StaffTest27!'
process.env.VELORA_DEMO_PASSWORD = 'GuestTest27!'
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('tmp/pw'))
  process.env.PLAYWRIGHT_BROWSERS_PATH = path.resolve('tmp/pw')
require('tsx/cjs')
const { chromium, firefox } = require('playwright')
const { request } = require('../lib/service')
const { transaction } = require('../lib/db')
const {
  clock,
  day,
  minute,
  localDate,
  dateKey,
  finish,
  fits,
  overlap,
  smartSeat,
  quote,
  basePrices,
  validLayout,
  seatOptions,
  status,
} = require('../lib/model')
const { hallSlot, groupResults } = require('../lib/planning')
const { catalogue, programme, halls } = require('../lib/seed')
const counts = {
  Auth: 8,
  Roles: 7,
  Discovery: 6,
  Search: 6,
  Showtimes: 5,
  Seats: 8,
  Concurrency: 6,
  Pricing: 5,
  Payments: 5,
  Tickets: 5,
  Dashboard: 4,
  Admin: 5,
  Responsive: 4,
  Accessibility: 3,
  Performance: 3,
}
const out = 'tmp/competition'
fs.mkdirSync(out, { recursive: true })
const evidence = []
let device = 'Node ' + process.version + ' / SQLite memory'
async function check(section, expected, run) {
  const id = section + '-' + (1 + evidence.filter((t) => t.section === section).length)
  let result = 'PASS',
    observed
  try {
    observed = await run()
    assert.ok(observed !== undefined, 'No observation')
  } catch (e) {
    result = 'FAIL'
    observed = e.message.slice(0, 500)
    console.error(id, observed)
  }
  evidence.push({ id, section, expected, observed, result, device })
}
const read = async (sid = '') => (await request('state', sid, {}, 'GET')).result
const send = async (route, sid, p = {}) => (await request(route, sid, p)).result
const signup = async (email, password = 'Example27!') =>
  (await request('auth/register', '', { name: 'Test visitor', email, password })).session
const login = (email, password = 'Example27!') => request('auth/login', '', { email, password })
const equal = (actual, expected) => {
  assert.deepEqual(actual, expected)
  return actual
}
const reject = async (p, pattern) => {
  await assert.rejects(p, pattern)
  return 'Rejected as expected: ' + pattern.source
}
const noAccess = /Staff access/
const date = dateKey(Date.now() + day),
  films = catalogue(Date.now()),
  h = halls[1]
const screen = programme(date, films, halls, []).find(
  (t) => t.hall === h.id && clock(t.start) === '18:30',
)
const block = ['F7', 'F8', 'F9', 'F10']
const input = { show: screen.id, seats: block, total: 4000, children: 0 }
const shifted = (t) => ({ ...screen, start: t, end: t + 125 * minute })
async function service() {
  const email = 'first@velora.test'
  let a, b, admin, ref, hold, second, film, show
  await check('Auth', 'Registration creates a customer session', async () => {
    a = await signup(email)
    b = await signup('second@velora.test')
    assert.ok(a && b)
    return equal((await read(a)).user.admin, false)
  })
  await check('Auth', 'Reject an invalid email', () => reject(signup('invalid'), /valid email/))
  await check('Auth', 'Reject passwords shorter than eight characters', () =>
    reject(signup('short@velora.test', 'Ab1'), /8 characters|length/),
  )
  await check('Auth', 'Reject duplicate registration', () => reject(signup(email), /already has/))
  await check('Auth', 'Wrong password gives no session', async () => {
    const x = await login(email, 'WrongPass!')
    assert.ok(!x.session && x.error)
    return x.error
  })
  await check('Auth', 'Credentials open an independent second session', async () => {
    second = (await login(email)).session
    assert.ok(second !== a)
    return equal((await read(second)).sessions, 2)
  })
  await check('Auth', 'Logout invalidates only that session', async () => {
    await send('auth/logout', second)
    return equal([(await read(second)).user === null, (await read(a)).sessions], [true, 1])
  })
  await check('Auth', 'Expired session loses access', async () => {
    const temp = (await login(email)).session
    await transaction((db) => db('UPDATE sessions SET expires=0 WHERE id=?', temp))
    return equal((await read(temp)).user, null)
  })
  await check('Roles', 'Guest cannot reserve seats', () => reject(send('holds', '', input), /Sign in/))
  for (const action of ['movies', 'showtimes', 'verify', 'overview'])
    await check('Roles', 'Customer cannot use staff ' + action, () =>
      reject(send('admin/' + action, a), noAccess),
    )
  await check('Roles', 'Staff account can access dashboard', async () => {
    admin = (await login('admin@velora.test', 'StaffTest27!')).session
    return equal((await send('admin/overview', admin)).orders.length, 120)
  })
  await check('Showtimes', '18:30 plus trailers and film ends at 20:35', () =>
    equal(finish(screen), '20:35'),
  )
  await check('Showtimes', 'Exact finish cutoff allowed, one minute earlier excluded', () =>
    equal([fits(screen, '18:30', '20:35'), fits(screen, '18:30', '20:34')], [true, false]),
  )
  await check('Showtimes', '23:40 ends next day at 01:45', () => {
    const late = shifted(localDate(date, '23:40'))
    assert.ok(fits(late, '23:40', '01:45'))
    return equal([clock(late.end), dateKey(late.end)], ['01:45', dateKey(late.start + day)])
  })
  await check('Showtimes', 'Respect ten-minute cleaning boundary and separate halls', () =>
    equal(
      [9, 10]
        .map((n) => overlap(screen, shifted(screen.end + n * minute)))
        .concat(overlap(screen, { ...screen, hall: 'other' })),
      [true, false, false],
    ),
  )
  await check('Showtimes', 'Skip consecutive conflicts to the first free start', () => {
    const later = shifted(screen.end + 10 * minute)
    return equal(hallSlot([later, screen], h.id, screen.start, 135).free, later.end + 10 * minute)
  })
  const best = (n, opts = {}) => smartSeat(h, { ...screen, ...opts }, n)
  await check('Seats', 'Four adjacent centre seats F7 through F10', () => equal(best(4).seats, block))
  await check('Seats', 'Reject duplicate and out-of-range labels', () =>
    equal(
      [['F1', 'F1'], ['A0'], ['F17'], ['J1']].map((ids) => quote(h, basePrices, ids)),
      [null, null, null, null],
    ),
  )
  await check('Seats', 'No recommendation crosses aisle eight', () => {
    const seats = smartSeat({ ...h, aisles: [8] }, screen, 4).seats
    assert.ok(!seats.includes('F8') || !seats.includes('F9'))
    return seats
  })
  await check('Seats', 'Skip held and sold positions', () => {
    const seats = best(4, { held: ['F7'], sold: ['F8'] }).seats
    assert.ok(!seats.some((id) => ['F7', 'F8'].includes(id)))
    return seats
  })
  await check('Seats', 'Wheelchair request gets wheelchair space', () => {
    const seats = smartSeat(h, screen, 2, 2500, 0, 'Best overall', true).seats
    assert.ok(seats.includes('A1'))
    return seats
  })
  await check('Seats', 'Companion requires wheelchair space', () =>
    equal([quote(h, basePrices, ['A2']), quote(h, basePrices, ['A1', 'A2']).total], [null, 2000]),
  )
  await check('Seats', 'Couple seats must be paired', () => equal(quote(h, basePrices, ['I1']), null))
  await check('Seats', 'Compare separate blocks without exceeding LKR 4000', () => {
    const other = seatOptions(h, screen, 4, 4000).find((q) => q.seats.every((k) => !block.includes(k)))
    assert.ok(other.total <= 4000)
    return other.seats
  })
  await check('Pricing', 'Mixed categories cost 5400', () =>
    equal(quote(h, basePrices, ['G1', 'H1', 'I3']).total, 5400),
  )
  await check('Pricing', 'Standard group with one child costs 3650', () =>
    equal(quote(h, basePrices, block, 1).total, 3650),
  )
  await check('Pricing', 'Reject child fare in premium seats', () =>
    equal(quote(h, basePrices, ['G1'], 1), null),
  )
  await check('Pricing', 'Couple pair charged once at 3200', () => {
    const q = quote(h, basePrices, ['I1', 'I2'])
    return equal([q.lines.length, q.total], [1, 3200])
  })
  await check('Pricing', 'Server rejects stale price', () =>
    reject(send('holds', a, { ...input, total: 1 }), /Prices changed/),
  )
  await check('Concurrency', 'Racing groups obtain exactly one complete hold', async () => {
    const both = await Promise.allSettled([
      send('holds', a, input),
      send('holds', b, { ...input, seats: ['F9', 'F10', 'F11', 'F12'] }),
    ])
    hold = both[0].value
    return equal(
      both.map((r) => r.status),
      ['fulfilled', 'rejected'],
    )
  })
  await check('Concurrency', 'Second session sees winning seats and no partial hold', async () => {
    const state = await read(b)
    assert.equal(state.hold, null)
    return equal(state.shows.find((s) => s.id === screen.id).held.sort(), [...block].sort())
  })
  await check('Concurrency', 'Retry returns same hold within 5 minutes', async () => {
    const s = await read(a)
    assert.equal((await send('holds', a, input)).id, hold.id)
    assert.ok(hold.expires - s.now <= 300000 && hold.expires > s.now)
    return hold.expires - s.now
  })
  await check('Concurrency', 'Foreign release cannot remove a hold', async () => {
    await send('holds/release', b, { id: hold.id })
    return equal((await read(a)).hold.id === hold.id, true)
  })
  const other = { ...input, show: 'lk-' + date + '-v0h1-3' }
  let temp
  await check('Concurrency', 'Same labels can be held for another screening', async () => {
    temp = await send('holds', b, other)
    return equal(temp.seats, block)
  })
  await check('Concurrency', 'Expired hold rejected and seats freed', async () => {
    await transaction((db) => db('UPDATE holds SET expires=0 WHERE id=?', temp.id))
    await reject(send('payments', b, { id: temp.id, outcome: 'Success' }), /expired/)
    return equal((await read(b)).shows.find((s) => s.id === other.show).held.length, 0)
  })
  const pay = (sid, id, outcome) => send('payments', sid, { id, outcome })
  await check('Payments', 'Another customer cannot pay for the hold', () =>
    reject(pay(b, hold.id, 'Success'), /expired/),
  )
  await check('Payments', 'Decline keeps hold available for retry', async () => {
    await pay(a, hold.id, 'Decline')
    return equal((await read(a)).hold.id === hold.id, true)
  })
  await check('Payments', 'Simultaneous retry and double submission result in one order', async () => {
    const [x, y] = await Promise.all([pay(a, hold.id, 'Success'), pay(a, hold.id, 'Success')])
    ref = x.id
    assert.equal(x.id, y.id)
    return equal((await read(a)).orders.length, 1)
  })
  await check('Payments', 'A repeated success returns the original ticket and amount', async () => {
    const x = await pay(a, hold.id, 'Success')
    assert.equal(x.id, ref)
    return equal(x.total, 4000)
  })
  await check('Payments', 'Payment cancellation releases seats', async () => {
    const x = await send('holds', b, other)
    await pay(b, x.id, 'Cancel')
    return equal((await read(b)).hold, null)
  })
  await check('Roles', 'Foreign booking hidden and cancellation rejected', async () => {
    assert.equal((await read(b)).orders.length, 0)
    return reject(send('bookings/cancel', b, { id: ref }), /not found/)
  })
  const verify = (id, admit = false) => send('admin/verify', admin, { id, admit })
  await check('Tickets', 'Ticket starts active with unique reference', async () => {
    assert.match(ref, /^VL-[A-F0-9]{12}$/)
    return equal((await verify(ref)).state, 'Active')
  })
  await check('Tickets', 'First admission accepted', async () =>
    equal((await verify(ref, true)).state, 'Accepted'),
  )
  await check('Tickets', 'Repeat scan denied', async () =>
    equal((await verify(ref, true)).state, 'Already used'),
  )
  await check('Tickets', 'Unknown ticket denied', async () =>
    equal((await verify('VL-NONE')).state, 'Invalid'),
  )
  await check('Tickets', 'Cancelled ticket denied and seats freed', async () => {
    const x = await send('holds', b, other)
    const order = await pay(b, x.id, 'Success')
    await send('bookings/cancel', b, { id: order.id })
    assert.equal((await read(a)).shows.find((s) => s.id === other.show).sold.length, 0)
    return equal((await verify(order.id, true)).state, 'Cancelled')
  })
  await check('Dashboard', 'Theme and Tamil preference persist on new login', async () => {
    await send('profile', a, { theme: 'light', language: 'தமிழ்' })
    const u = (await read((await login(email)).session)).user
    return equal([u.prefs.theme, u.prefs.language], ['light', 'தமிழ்'])
  })
  await check('Dashboard', 'Private watchlist does not leak', async () => {
    await send('watchlist', a, { id: 'lk00' })
    return equal([(await read(a)).user.watchlist, (await read(b)).user.watchlist], [['lk00'], []])
  })
  await check('Dashboard', 'Checked-in booking accepts rating', async () => {
    await send('bookings/rate', a, { id: ref, rating: 4 })
    return equal((await read(a)).orders[0].rating, 4)
  })
  await check('Dashboard', 'Shared plan is revocable and omits owner identity', async () => {
    const p = await send('groups', a, {
      people: 4,
      children: 0,
      budget: 4500,
      venue: '',
      movie: '',
      from: '17:00',
      until: '21:00',
      date,
      last: date,
    })
    const view = async () => request('groups/' + p.id, '', {}, 'GET')
    assert.ok(!JSON.stringify((await view()).result).includes(email))
    await send('groups/revoke', a, { id: p.id })
    return reject(view(), /expired or was revoked/)
  })
  const body = () => ({
    ...screen,
    start: localDate(dateKey(Date.now() + 10 * day), '18:30'),
    movie: film,
  })
  await check('Admin', 'Publish movie and screening', async () => {
    film = await send('admin/movies', admin, { ...films[0], title: 'QA movie', id: '' })
    show = await send('admin/showtimes', admin, body())
    return equal(
      (await read()).shows.some((s) => s.id === show),
      true,
    )
  })
  await check('Admin', 'Reject overlapping publication', () =>
    reject(send('admin/showtimes', admin, body()), /Conflicts/),
  )
  await check('Admin', 'Reject negative prices', () =>
    reject(
      send('admin/prices', admin, { id: show, prices: { ...basePrices, Child: -1 } }),
      /whole number|prices|Invalid/,
    ),
  )
  await check('Admin', 'Cancel future screening and remove from discovery', async () => {
    await send('admin/showtimes/cancel', admin, { id: show, count: 0 })
    return equal(
      (await read()).shows.some((s) => s.id === show),
      false,
    )
  })
  await check('Admin', 'Archived movie disappears from catalogue', async () => {
    await send('admin/movies', admin, { ...films[0], id: film, title: 'QA movie', status: 'archived' })
    return equal(
      (await read()).movies.some((m) => m.id === film),
      false,
    )
  })
}
async function browser() {
  const browsers = []
  async function open(engine, channel, width, height, touch) {
    const b = await engine.launch({ channel, headless: true })
    browsers.push(b)
    const p = await b.newPage({ viewport: { width, height }, hasTouch: touch })
    p.setDefaultTimeout(8500)
    await p.goto(url)
    await p.waitForSelector('.quick-show')
    device =
      (channel === 'msedge' ? 'Edge' : engine === firefox ? 'Firefox' : 'Chrome for Testing') +
      ' ' +
      b.version() +
      ' ' +
      width +
      'x' +
      height +
      (touch ? ' touch' : '')
    return p
  }
  const go = async (p, route, selector = 'main h1') => {
    await p.goto(url + '#' + route)
    await p.waitForSelector('main[data-view="' + route.split('/')[0] + '"]')
    await p.waitForSelector(selector)
  }
  try {
    const p = await open(chromium, 'chromium', 1440, 970, false)
    const titles = () => p.locator('.poster h3').allTextContents()
    await check('Discovery', 'Home shows featured film and six cards', async () => {
      assert.equal(await p.locator('.hero h1').textContent(), 'Avengers: Doomsday')
      return equal(await p.locator('.home>.posters .poster').count(), 6)
    })
    await check('Discovery', 'Carousel moves to Dune: Part Three', async () => {
      await p.getByLabel('Next featured movie').click()
      return equal(await p.locator('.hero h1').textContent(), 'Dune: Part Three')
    })
    await check('Discovery', 'Upcoming shelf opens all eight releases', async () => {
      await go(p, 'soon', '.poster')
      return equal((await titles()).length, 8)
    })
    await check('Discovery', 'Movie detail contains future sessions and similar films', async () => {
      await go(p, 'film/lk00', '.show')
      assert.ok(await p.locator('.show .btn').count())
      assert.equal(
        await p.getByText('Check cinema listings').getAttribute('href'),
        'https://fdfs.lk/movies/ekageyi-sokari-sinhala',
      )
      return equal((await titles()).length, 6)
    })
    await check('Discovery', 'Four branches have details', async () => {
      await go(p, 'cinemas', '.branch')
      await p.getByText('Local cinema prices').click()
      assert.match(await p.locator('main details').innerText(), /Majestic Colombo/)
      return equal(await p.locator('.branch').count(), 4)
    })
    await check('Discovery', 'Together gives the reference Gampaha plan', async () => {
      await go(p, 'together', '.group-matches article')
      await p.getByLabel('From date').fill(date)
      const first = await p.locator('.group-matches article').first().innerText()
      for (const part of [
        'Eka Geyi Sokari',
        'Gampaha',
        'F7 · F8 · F9 · F10',
        '4,000',
        '500 left',
        '25 minutes',
      ])
        assert.ok(first.includes(part), part)
      return first
    })
    const search = p.locator('main input[type=search]')
    await check('Search', 'Partial case-insensitive title', async () => {
      await go(p, 'explore', '.poster')
      await search.fill('eKa GeY')
      return equal(await titles(), ['Eka Geyi Sokari'])
    })
    await check('Search', 'Cast name includes Eka Geyi Sokari', async () => {
      await search.fill('Akila Anthony')
      const found = await titles()
      assert.ok(found.includes('Eka Geyi Sokari'))
      return found
    })
    await check('Search', 'Unknown search returns reset action', async () => {
      await search.fill('no-film-00000')
      await p.getByText('Reset filters').click()
      return equal((await titles()).length, 24)
    })
    await check('Search', 'Genre filter narrows all results to Drama', async () => {
      await p
        .locator('main')
        .getByRole('combobox', { name: 'Genre', exact: true })
        .selectOption('Drama')
      return equal(
        (await titles()).sort(),
        films
          .filter((f) => f.genre === 'Drama')
          .map((m) => m.title)
          .sort(),
      )
    })
    await check('Search', 'Combined filtering keeps Sinhala dramas only', async () => {
      await p
        .locator('main')
        .getByRole('combobox', { name: 'Language', exact: true })
        .selectOption('Sinhala')
      return equal(
        (await titles()).sort(),
        films
          .filter((f) => f.genre === 'Drama' && f.language === 'Sinhala')
          .map((m) => m.title)
          .sort(),
      )
    })
    await check('Search', 'Runtime sort is ascending', async () => {
      await p.getByText('Clear all', { exact: true }).click()
      await p.getByLabel('Sort by').selectOption('Runtime')
      const times = (await titles()).map((t) => films.find((m) => m.title === t).runtime)
      assert.equal(times.length, 24)
      return equal(
        times,
        [...times].sort((a, b) => a - b),
      )
    })
    async function layouts(target, dimensions, code) {
      const screenshots = []
      for (const [width, height] of dimensions) {
        await target.setViewportSize({ width, height })
        for (const r of ['home', 'film/lk00', 'together', 'showtimes']) {
          await go(target, r, r === 'home' ? '.quick-show' : 'main h1')
          await target.evaluate(() => document.fonts.ready)
          await target.waitForTimeout(100)
          const actual = await target.evaluate(() => document.documentElement.scrollWidth)
          assert.ok(actual <= width, r + ' overflows at ' + width + ' by ' + (actual - width))
          if (r === 'home') {
            const file = code + '-' + width + 'x' + height + '.png'
            await target.screenshot({ path: out + '/' + file })
            screenshots.push(file)
          }
        }
      }
      return screenshots
    }
    await check('Responsive', 'Desktop and wide layouts fit', () =>
      layouts(
        p,
        [
          [1440, 970],
          [1920, 1080],
        ],
        'chrome',
      ),
    )
    await p.setViewportSize({ width: 1366, height: 768 })
    device = 'Chrome for Testing 1366x768 keyboard'
    await check('Accessibility', 'Keyboard-only booking through QR', async () => {
      await go(p, 'together', '.group-matches .primary')
      const activate = async (selector) => {
        const target = p.locator(selector).first()
        await target.waitFor()
        for (let i = 0; i < 320; i++) {
          if (await target.evaluate((el) => el === document.activeElement)) break
          await p.keyboard.press('Tab')
        }
        assert.ok(
          await target.evaluate((el) => el === document.activeElement),
          'Focus failed ' + selector,
        )
        await p.keyboard.press('Enter')
      }
      await activate('.group-matches .primary')
      await p.locator('.seat-map').waitFor()
      await activate('.seat-summary .primary')
      await activate('dialog .demo button')
      await p.waitForSelector('main[data-view=review] .primary')
      await activate('main .primary')
      await p.waitForSelector('main[data-view=checkout] button.primary')
      await activate('main button.primary')
      await p.waitForSelector('.code img')
      await p.screenshot({ path: out + '/keyboard-ticket.png' })
      return 'QR rendered · keyboard-ticket.png'
    })
    await check(
      'Accessibility',
      'Visible focus and named seat controls support arrow navigation',
      async () => {
        await go(p, 'showtimes', '.show a.btn')
        await p.locator('.show a.btn').first().click()
        const entry = p.locator('button.seat:enabled').first()
        const firstId = await entry.getAttribute('data-seat')
        await entry.focus()
        await p.keyboard.press('ArrowRight')
        const focused = p.locator('button.seat:enabled:focus')
        assert.equal(await focused.count(), 1, 'Arrow navigation lost focus on the seat map')
        assert.notEqual(await focused.getAttribute('data-seat'), firstId, 'ArrowRight did not advance')
        const info = await p.evaluate(() => [
          document.activeElement.getAttribute('aria-label'),
          getComputedStyle(document.activeElement).outlineStyle,
        ])
        assert.ok(info[0]?.includes('Available') && info[1] !== 'none', JSON.stringify(info))
        return info
      },
    )
    await check('Performance', 'Ten warm local state requests have median below 500 ms', async () => {
      const values = []
      for (let i = 0; i < 10; i++) {
        const start = performance.now()
        const r = await fetch(url + 'api/state')
        assert.equal((await r.json()).movies.length, 24)
        values.push(Math.round(performance.now() - start))
      }
      const sorted = [...values].sort((a, b) => a - b)
      assert.ok((sorted[4] + sorted[5]) / 2 < 500)
      return values
    })
    await check('Performance', 'Disconnected session reconnects with the saved booking', async () => {
      await p.context().setOffline(true)
      try {
        await p.evaluate(() => window.dispatchEvent(new Event('focus')))
        await p.waitForSelector('.offline')
      } finally {
        await p.context().setOffline(false)
      }
      await p.locator('.offline').waitFor({ state: 'hidden' })
      await go(p, 'tickets', '.wallet-row')
      return await p.locator('.wallet-row').first().innerText()
    })
    await check('Performance', 'Warm navigation renders seat controls within 2.5 seconds', async () => {
      await go(p, 'showtimes', '.show a.btn')
      const start = performance.now()
      await p.locator('.show a.btn').first().click()
      await p.waitForSelector('.seat-map .seat')
      const elapsed = Math.round(performance.now() - start)
      assert.ok(elapsed <= 2500)
      return elapsed + ' ms'
    })
    const phone = await open(chromium, 'chromium', 320, 690, true)
    await check('Responsive', 'Small Android-sized screen rotates without overflow', async () => {
      await phone.getByLabel('Next featured movie').tap()
      assert.equal(await phone.locator('.hero h1').textContent(), 'Dune: Part Three')
      return layouts(
        phone,
        [
          [320, 690],
          [690, 320],
        ],
        'android',
      )
    })
    const edge = await open(chromium, 'msedge', 390, 844, true)
    await check('Responsive', 'iPhone-sized touch screen and landscape fit', () =>
      layouts(
        edge,
        [
          [390, 844],
          [844, 390],
        ],
        'iphone',
      ),
    )
    const ff = await open(firefox, undefined, 768, 1024, false)
    await check('Responsive', 'Firefox tablet and laptop layouts fit', () =>
      layouts(
        ff,
        [
          [768, 1024],
          [1366, 768],
        ],
        'firefox',
      ),
    )
    await check('Accessibility', 'Sinhala and Tamil labels persist at doubled text size', async () => {
      for (const [name, code] of [
        ['සිංහල', 'si'],
        ['தமிழ்', 'ta'],
      ]) {
        await ff.locator('.language-picker select').selectOption(name)
        await ff.reload()
        await ff.waitForSelector('html[lang=' + code + '] .language-picker')
        await ff.waitForSelector('main[data-view=showtimes] .show')
        // Measure before resizing so nested text doubles only once.
        await ff.evaluate(async () => {
          await document.fonts.ready
          const sizes = Array.from(document.querySelectorAll('body, body *:not(svg,svg *)'), (el) => [
            el,
            parseFloat(getComputedStyle(el).fontSize),
          ])
          for (const [el, size] of sizes)
            el.style.setProperty('font-size', size * 2 + 'px', 'important')
        })
        await ff.evaluate(() => document.fonts.ready)
        await ff.screenshot({ path: out + '/' + code + '-zoom.png' })
        const overflow = await ff.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        assert.ok(await ff.locator('.tools .mobile').isVisible())
        assert.ok(overflow <= 0, code + ' overflows by ' + overflow + ' px')
      }
      return 'si-zoom.png, ta-zoom.png'
    })
  } finally {
    await Promise.all(browsers.map((b) => b.close()))
  }
}
;(async () => {
  try {
    await service()
    await browser()
  } finally {
    const build = fs.readFileSync('.next/BUILD_ID', 'utf8').trim()
    // git archive expands this marker so the suite also runs from the source ZIP.
    const archived = '$Format:%H$'
    const revision = /^[0-9a-f]{40,64}$/.test(archived)
      ? archived
      : fs.existsSync('.git')
        ? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
        : 'unversioned'
    fs.writeFileSync(
      out + '/results.json',
      JSON.stringify({ build, revision, at: new Date(), evidence }, null, 2),
    )
    const passed = evidence.filter((r) => r.result === 'PASS').length
    console.log(passed + ' of ' + evidence.length + ' passed · ' + out + '/results.json')
  }
  for (const [s, n] of Object.entries(counts))
    assert.equal(evidence.filter((r) => r.section === s).length, n, s)
  assert.equal(evidence.filter((r) => r.result === 'PASS').length, 80)
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
