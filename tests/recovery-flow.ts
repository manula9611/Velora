import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Booking, Data, Hold } from '../lib/model'
import { dateKey, day } from '../lib/model'
import { transaction } from '../lib/db'
import { Failure, request } from '../lib/service'

async function run() {
  const url = new URL(process.env.DATABASE_URL || '')
  assert(url.hostname === '127.0.0.1' && url.port && url.username === 'velora_app')
  assert(['/source_db', '/restored_db'].includes(url.pathname) && !url.search)
  assert(
    process.env.VERCEL === '0' &&
      !process.env.FIREBASE_WEB_API_KEY &&
      process.env.VELORA_FIXTURES === '1',
  )
  assert(url.password && url.password === process.env.VELORA_DEMO_PASSWORD)
  const seats = ['F7', 'F8', 'F9', 'F10']
  const total = 4000
  if (url.pathname === '/source_db') {
    const login = async (name: string) => {
      const reply = await request('auth/login', '', {
        email: name + '@velora.test',
        password: url.password,
      })
      assert(reply.session)
      return reply.session
    }
    const customer = await login('demo')
    const other = await login('guest1')
    const admin = await login('admin')
    await request('admin/artwork', admin, {
      mime: 'image/webp',
      content: readFileSync('public/art/wide-102.webp').toString('base64'),
    })
    // Include an unexpired rate-limit record in the backup as well.
    const attempt = await request('auth/login', '', {
      email: 'absent@velora.test',
      password: 'invalid',
    })
    assert.equal(attempt.code, 401)
    const date = dateKey(Date.now() + day)
    const show = 'lk-' + date + '-v0h1-2'
    const input = { show, seats, children: 0, total }
    const hold = (await request('holds', customer, input)).result as Hold
    const ticket = (await request('payments', customer, { id: hold.id, outcome: 'Success' }))
      .result as Booking
    assert.equal(ticket.total, total)
    await request('holds', other, { ...input, seats: ['F11', 'F12'], total: 2000 })
    await request('groups', customer, {
      date,
      last: date,
      people: 4,
      children: 0,
      budget: 4500,
      from: '17:00',
      until: '21:00',
      venue: '',
      movie: '',
    })
    return
  }

  // Recover the existing fixture sessions rather than signing in again.
  const sessions = await transaction((db) => db('SELECT owner,id FROM sessions'))
  const session = (owner: string) => {
    const id = sessions.find((row) => row.owner === owner)?.id
    assert(id, 'Missing fixture session')
    return id
  }
  const customer = session('u0'),
    other = session('u1'),
    staff = session('u10')
  const state = async (sid: string) => (await request('state', sid, {}, 'GET')).result as Data
  const guest = await state(customer)
  const ticket = guest.orders.find(
    (order) =>
      order.seats.join(',') === seats.join(',') &&
      order.total === total &&
      !order.cancelled &&
      !order.used &&
      order.show.endsWith('-v0h1-2'),
  )
  assert(ticket && guest.plans.length === 1)
  const retry = (await request('payments', customer, { id: ticket.hold, outcome: 'Success' }))
    .result as Booking
  assert.equal(retry.id, ticket.id)
  const hold = (await state(other)).hold
  assert(hold && hold.show === ticket.show)
  assert.deepEqual(hold.seats, ['F11', 'F12'])
  await request('holds/release', other, { id: hold.id })
  assert.equal((await state(other)).hold, null)
  await assert.rejects(
    request('holds', other, { show: ticket.show, seats, total, children: 0 }),
    (err: unknown) =>
      err instanceof Failure && err.code === 409 && /seats were just taken/.test(err.message),
  )
  const admit = async () =>
    ((await request('admin/verify', staff, { id: ticket.id, admit: true })).result as { state: string })
      .state
  assert.equal(await admit(), 'Accepted')
  assert.equal(await admit(), 'Already used')
}

run()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
