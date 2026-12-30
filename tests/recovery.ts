import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import postgres from 'postgres'

const host = '127.0.0.1'
const directory = resolve('tmp/recovery')
const executable = (name: string) =>
  process.env.VELORA_PG_BIN ? resolve(process.env.VELORA_PG_BIN, name) : name

async function freePort() {
  const socket = createServer()
  await new Promise<void>((resolve, reject) => socket.once('error', reject).listen(0, host, resolve))
  const address = socket.address()
  assert(address && typeof address === 'object')
  await new Promise<void>((resolve) => socket.close(() => resolve()))
  return address.port
}

// Compare a consistent copy before the application can initialise tables or expire holds.
async function snapshot(sql: postgres.Sql) {
  return sql.begin('isolation level repeatable read read only', async (tx) => {
    const tables = await tx`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1`
    assert.equal(tables.length, 15)
    const counts: Record<string, number> = {}
    const hashes: Record<string, string> = {}
    for (const { tablename } of tables) {
      const rows = await tx`SELECT row_to_json(r)::text AS value FROM ${tx(tablename)} AS r`
      counts[tablename] = rows.length
      // Sorting retains duplicate event rows and ignores physical row order.
      const values = rows.map((row) => row.value as string).sort()
      hashes[tablename] = createHash('sha256').update(JSON.stringify(values)).digest('hex')
    }
    const columns = await tx`
      SELECT table_name,column_name,data_type,is_nullable,column_default
      FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position`
    const indexes = await tx`
      SELECT indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY indexname`
    const constraints = await tx`
      SELECT conrelid::regclass::text AS relation,conname,contype,convalidated,
        pg_get_constraintdef(oid) AS definition
      FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1,2`
    assert(constraints.every((c) => c.convalidated))
    assert.equal(constraints.filter((c) => c.contype === 'f').length, 7)
    assert(indexes.some((i) => i.indexdef.includes('inventory_claim')))
    // Compare in both directions. Cancelled bookings must no longer claim seats.
    const [result] = await tx`
      WITH expected AS (
        SELECT screening,jsonb_array_elements_text(body::jsonb->'seats'),id,'sold'
        FROM bookings WHERE (body::jsonb->>'cancelled')::bigint=0
        UNION ALL
        SELECT screening,jsonb_array_elements_text(body::jsonb->'seats'),id,'held' FROM holds
      ), delta AS (
        (SELECT * FROM expected EXCEPT ALL SELECT * FROM inventory)
        UNION ALL
        (SELECT * FROM inventory EXCEPT ALL SELECT * FROM expected)
      ) SELECT count(*)::int AS discrepancies FROM delta`
    assert.equal(result.discrepancies, 0, 'Seat claims disagree with bookings and holds')
    return {
      counts,
      hashes,
      columns: [...columns],
      indexes: [...indexes],
      constraints: [...constraints],
    }
  })
}

async function rehearse() {
  mkdirSync(directory, { recursive: true })
  writeFileSync(
    join(directory, 'results.json'),
    JSON.stringify({ status: 'incomplete', started: new Date() }),
  )
  const port = await freePort()
  const password = randomBytes(24).toString('hex')
  const dbUser = 'velora_app'
  // Do not inherit connection profiles, Cloud SQL settings or the developer's database URL.
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: 'test' }
  for (const key of Object.keys(env)) {
    if (/^(PG|DATABASE_URL|VERCEL|FIREBASE|VELORA_)/i.test(key)) delete env[key]
  }
  const work = mkdtempSync(join(directory, 'cluster-'))
  const tool = (name: string, args: string[]) =>
    execFileSync(executable(name), args, {
      cwd: work,
      windowsHide: true,
      encoding: 'utf8',
      // On Windows the server can inherit a pipe from pg_ctl and keep its parent waiting.
      stdio: name === 'pg_ctl' ? 'ignore' : 'pipe',
      env: {
        ...env,
        PGHOST: host,
        PGPORT: String(port),
        PGUSER: dbUser,
        PGPASSWORD: password,
        PGCONNECT_TIMEOUT: '5',
      },
    })
  const connect = (database: string, username = dbUser) =>
    postgres({ host, port, database, username, password, max: 1, connect_timeout: 5, ssl: false })
  const flow = (database: 'source_db' | 'restored_db') => {
    // Each probe gets a fresh process, so the service cannot reuse the source pool.
    execFileSync(process.execPath, ['--import', 'tsx', 'tests/recovery-flow.ts'], {
      windowsHide: true,
      stdio: 'inherit',
      env: {
        ...env,
        VERCEL: '0',
        VELORA_FIXTURES: '1',
        VELORA_ADMIN_PASSWORD: password,
        VELORA_DEMO_PASSWORD: password,
        DATABASE_URL: `postgres://${dbUser}:${password}@${host}:${port}/${database}`,
      },
    })
  }
  let started = false
  try {
    const version = tool('pg_dump', ['--version']).trim()
    tool('pg_restore', ['--version'])
    tool('pg_ctl', ['--version'])
    writeFileSync(join(work, 'pw'), password + '\n', { mode: 0o600 })
    tool('initdb', [
      '-D',
      'db',
      '-U',
      'drill_admin',
      '--pwfile=pw',
      '--auth=scram-sha-256',
      '--locale=C',
      '--encoding=UTF8',
    ])
    writeFileSync(
      join(work, 'db', 'postgresql.conf'),
      `\nlisten_addresses='${host}'\nport=${port}\nunix_socket_directories=''\n`,
      { flag: 'a' },
    )
    tool('pg_ctl', ['-D', 'db', '-l', 'server.log', '-w', 'start'])
    started = true
    console.log('Isolated PostgreSQL cluster ready')
    const admin = connect('postgres', 'drill_admin')
    let serverVersion = ''
    try {
      const [server] = await admin`SHOW server_version`
      serverVersion = server.server_version
      // This password consists only of locally generated hex digits.
      await admin.unsafe(`CREATE ROLE velora_app LOGIN PASSWORD '${password}'`)
      await admin`CREATE DATABASE source_db OWNER velora_app`
      await admin`CREATE DATABASE restored_db OWNER velora_app`
    } finally {
      await admin.end()
    }
    flow('source_db')
    console.log('Source bookings and active hold ready')
    const source = connect('source_db'),
      target = connect('restored_db')
    try {
      const before = await snapshot(source)
      assert(
        Object.values(before.counts).every((count) => count > 0),
        'Each table needs fixture data',
      )
      assert.equal(before.counts.bookings, 121)
      assert.equal(before.counts.holds, 1)
      assert.equal((await target`SELECT 1 FROM pg_tables WHERE schemaname='public'`).length, 0)
      const start = performance.now()
      tool('pg_dump', ['--no-password', '-Fc', '-f', 'backup.dump', 'source_db'])
      const dumped = performance.now()
      tool('pg_restore', [
        '--no-password',
        '--single-transaction',
        '--exit-on-error',
        '--no-owner',
        '--no-privileges',
        '-d',
        'restored_db',
        'backup.dump',
      ])
      const restored = performance.now()
      const copy = await snapshot(target)
      assert.deepEqual(copy, before, 'Restored rows or schema differ')
      flow('restored_db')
      const after = await snapshot(target)
      assert.equal(after.counts.holds, 0)
      assert.equal(after.counts.payments, before.counts.payments)
      assert.equal(after.counts.bookings, before.counts.bookings)
      assert.deepEqual(await snapshot(source), before, 'Recovery checks altered the source')
      const backup = readFileSync(join(work, 'backup.dump'))
      return {
        status: 'passed',
        at: new Date().toISOString(),
        serverVersion,
        version,
        fixture: 'Isolated local PostgreSQL',
        dumpMs: Math.round(dumped - start),
        restoreMs: Math.round(restored - dumped),
        archiveBytes: backup.length,
        archiveSha256: createHash('sha256').update(backup).digest('hex'),
        counts: before.counts,
        columns: before.columns.length,
        indexes: before.indexes.length,
        constraints: before.constraints.length,
        foreignKeys: before.constraints.filter((c) => c.contype === 'f').length,
        checks: [
          'row and schema equality',
          'inventory reconciliation',
          'payment retry',
          'sold seat conflict',
          'hold release',
          'admission and repeat scan',
          'source unchanged',
        ],
      }
    } finally {
      await Promise.all([source.end(), target.end()])
    }
  } finally {
    if (started || existsSync(join(work, 'db', 'postmaster.pid'))) {
      tool('pg_ctl', ['-D', 'db', '-m', 'fast', '-w', 'stop'])
    }
    rmSync(work, { recursive: true, force: true, maxRetries: 4 })
  }
}

rehearse()
  .then((result) => {
    writeFileSync(join(directory, 'results.json'), JSON.stringify(result, null, 2) + '\n')
    console.log(
      'PostgreSQL',
      result.serverVersion,
      'recovery passed',
      result.counts.bookings,
      'bookings,',
      result.restoreMs,
      'ms restore',
    )
  })
  .catch((error) => {
    console.error(
      error.code === 'ENOENT'
        ? 'PostgreSQL tools missing. Set VELORA_PG_BIN to the bin directory.'
        : error.message,
    )
    process.exitCode = 1
  })
