// Each run owns a fresh SQLite file, even on a machine configured for cloud development.
const { spawn } = require('node:child_process')
const path = require('node:path')
const dir = path.resolve('tmp', 'browser')
require('node:fs').mkdirSync(dir, { recursive: true })
const ports = { competition: '3114', experience: '3116', desktop: '3119' }
const port = ports[process.argv[2]] || '3110'
const env = {
  ...process.env,
  DATABASE_URL: '',
  VERCEL: '0',
  VELORA_FIXTURES: process.argv[2] === 'cinemas' ? '0' : '1',
  FIREBASE_WEB_API_KEY: '',
  VELORA_ADMIN_UID: '',
  VELORA_DEMO_PASSWORD: '',
  VELORA_ADMIN_PASSWORD: '',
  VELORA_SQLITE: path.join(dir, 'e2e-' + Date.now() + '-' + process.pid + '.sqlite'),
  TEST_URL: 'http://127.0.0.1:' + port + '/',
}
const args = [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', port]
const server = spawn(process.execPath, args, { env, stdio: 'inherit', windowsHide: true })
let finished = false
server.on('exit', (code) => {
  if (!finished) {
    console.error('Test server exited early', code)
    process.exitCode = 1
  }
})
;(async () => {
  try {
    if (process.argv[2] === 'cinemas') {
      // The first state request can refresh fares after responding. Finish that
      // refresh in the test database before comparing the API with the browser.
      Object.assign(process.env, env)
      require('tsx/cjs')
      await require('../lib/cinemas').refreshCinemas()
    }
    let ready = false
    for (let i = 0; i < 50 && server.exitCode === null; i++) {
      await new Promise((r) => setTimeout(r, 400))
      try {
        if ((await fetch(env.TEST_URL + 'api/state')).ok) {
          ready = true
          break
        }
      } catch {}
    }
    if (!ready || server.exitCode !== null) throw Error('Test server did not start')
    const run = spawn(
      process.execPath,
      [
        ['competition', 'languages', 'experience', 'cinemas', 'desktop'].includes(process.argv[2])
          ? 'tests/' + process.argv[2] + '.cjs'
          : 'tests/browser.cjs',
      ],
      {
        env,
        stdio: 'inherit',
        windowsHide: true,
      },
    )
    process.exitCode = await new Promise((resolve) => run.once('exit', (c) => resolve(c ?? 1)))
  } finally {
    finished = true
    server.kill()
  }
})()
