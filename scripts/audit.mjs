import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:net'
import { freemem } from 'node:os'
import { chromium } from '@playwright/test'

// Keep the optional audit tools outside the dependencies shipped to Vercel.
const modules = createRequire(resolve(process.env.AUDIT_TOOLS || 'tmp/lighthouse', 'package.json'))
const { default: lighthouse } = await import(pathToFileURL(modules.resolve('lighthouse')))
const [target, directory, runs = '10', ...browsers] = process.argv.slice(2)
if (!target || !directory || !Number.isSafeInteger(+runs) || +runs < 1)
  throw Error('Expected a URL, a new output directory and a positive run count')
const url = new URL(target).href
const paths = {
  chrome: [
    process.env.CHROME_PATH,
    join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
    join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe'),
  ],
  edge: [
    process.env.EDGE_PATH,
    join(process.env['ProgramFiles(x86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
    join(process.env.ProgramFiles || '', 'Microsoft/Edge/Application/msedge.exe'),
  ],
}
const batch = browsers.length ? browsers : ['chrome', 'edge']
const executables = batch.map((name) => {
  const path = paths[name]?.find((p) => p && existsSync(p))
  if (!path) throw Error('Set the executable path for ' + name)
  return { name, path }
})
if (existsSync(directory)) throw Error('Use a fresh results directory')
mkdirSync(directory, { recursive: true })
const save = (file, data) => writeFileSync(join(directory, file + '.json'), JSON.stringify(data))
// Lighthouse's simulated blocking time can include work outside JavaScript.
// Keep the main thread timings without saving the page content from the trace.
function mainThreadTasks(events) {
  const renderer =
    events.find((e) => e.name === 'largestContentfulPaint::Candidate') ??
    events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain')
  if (!renderer) return []
  return events
    .filter((e) => e.pid === renderer.pid && e.tid === renderer.tid && e.dur >= 500)
    .map(({ name, ts, dur, tdur }) => ({ name, ts, dur, tdur }))
}
const wait = (n) => new Promise((resolve) => setTimeout(resolve, n))
// A slow run can coincide with paging. Keep the samples with the result
// so timing outliers can be investigated without filtering any scores.
async function audit(port) {
  let available = freemem()
  let resident = process.memoryUsage.rss()
  const sample = () => {
    available = Math.min(available, freemem())
    resident = Math.max(resident, process.memoryUsage.rss())
  }
  const timer = setInterval(sample, 1000)
  try {
    const { lhr, artifacts } = await lighthouse(url, { port, logLevel: 'error' })
    sample()
    return {
      lhr,
      tasks: mainThreadTasks(artifacts.Trace.traceEvents),
      minFreeMiB: Math.round(available / 1048576),
      runnerMiB: Math.round(resident / 1048576),
    }
  } finally {
    clearInterval(timer)
  }
}
const results = []
for (const { name, path } of executables) {
  const socket = createServer()
  await new Promise((resolve, reject) => socket.on('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = socket.address()
  await new Promise((resolve) => socket.close(resolve))
  const browser = await chromium.launch({
    executablePath: path,
    args: ['--remote-debugging-port=' + port, '--remote-debugging-address=127.0.0.1'],
  })
  try {
    const version = browser.version()
    console.log(name, version)
    // Let the empty profile finish initialising without visiting the site.
    await wait(6500)
    for (let n = 1; n <= Number(runs); n++) {
      const { lhr, tasks, minFreeMiB, runnerMiB } = await audit(port)
      const id = name + '-' + n
      save(id, lhr)
      save(id + '-tasks', tasks)
      if (
        lhr.runtimeError ||
        lhr.finalDisplayedUrl !== url ||
        lhr.audits['http-status-code'].score !== 1
      )
        throw Error('Invalid navigation in ' + id)
      const metric = (key) => Math.round(lhr.audits[key].numericValue)
      const score = (key) => Math.round(100 * lhr.categories[key].score)
      const longest = tasks
        .filter((task) => task.name === 'RunTask')
        .reduce((a, b) => (b.dur > a.dur ? b : a), { dur: 0 })
      const row = {
        id,
        browser: version,
        version: lhr.lighthouseVersion,
        performance: score('performance'),
        accessibility: score('accessibility'),
        practices: score('best-practices'),
        seo: score('seo'),
        lcp: metric('largest-contentful-paint'),
        tbt: metric('total-blocking-time'),
        cls: lhr.audits['cumulative-layout-shift'].numericValue,
        bytes: metric('total-byte-weight'),
        benchmark: lhr.environment.benchmarkIndex,
        maxTaskMs: longest.dur / 1000,
        maxTaskCpuMs: longest.tdur == null ? null : longest.tdur / 1000,
        minFreeMiB,
        runnerMiB,
      }
      results.push(row)
      save('summary', results)
      console.log(
        id,
        row.performance,
        'LCP',
        row.lcp,
        'TBT',
        row.tbt,
        'CLS',
        row.cls,
        'bytes',
        row.bytes,
        'CPU',
        row.benchmark,
      )
      if (n < Number(runs)) await wait(2000)
    }
  } finally {
    await browser.close()
  }
}
if (results.some((r) => r.performance <= 95)) process.exitCode = 1
