import { needsUpdate, refreshCinemas } from '../../../lib/cinemas'
import type { Data } from '../../../lib/model'
import { after, NextRequest, NextResponse } from 'next/server'
import { transaction } from '../../../lib/db'
import { check, Failure, request } from '../../../lib/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
async function handle(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const path = (await params).path.join('/')
    if (req.method === 'GET' && /^artwork\/[a-f0-9]{36}$/.test(path)) {
      const [row] = await transaction((db) =>
        db('SELECT mime,content FROM artwork WHERE id=?', path.split('/')[1]),
      )
      check(row, 'Artwork not found.', 404)
      return new NextResponse(new Uint8Array(Buffer.from(row.content, 'base64')), {
        headers: {
          'Content-Type': row.mime,
          'Cache-Control': 'public, max-age=86400',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    }
    let input = {}
    if (req.method === 'POST') {
      const origin = req.headers.get('origin')
      check(!origin || new URL(origin).host === req.headers.get('host'), 'Origin mismatch.', 403)
      check(
        req.headers.get('x-velora') === '1' &&
          req.headers.get('content-type')?.startsWith('application/json'),
        'Invalid request.',
        403,
      )
      const raw = await req.text()
      check(raw.length <= (path === 'admin/artwork' ? 2950000 : 36000), 'Request too large.', 413)
      input = JSON.parse(raw)
      check(input && typeof input === 'object' && !Array.isArray(input))
    }
    const started = performance.now()
    const { result, session, error, code } = await request(
      path,
      req.cookies.get('velora')?.value,
      input,
      req.method,
    )
    if (path === 'state' && req.method === 'GET' && !error && result && needsUpdate(result as Data)) {
      after(async () => {
        try {
          await refreshCinemas()
        } catch {
          console.warn('Unable to update cinema listings')
        }
      })
    }
    const res = NextResponse.json(error ? { error } : result, {
      status: code || 200,
      headers: {
        'Cache-Control': 'no-store',
        ...(path === 'state'
          ? { 'Server-Timing': 'state;dur=' + Math.round(performance.now() - started) }
          : {}),
      },
    })
    if (session !== undefined)
      res.cookies.set('velora', session, {
        httpOnly: true,
        sameSite: 'lax',
        secure: req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https',
        path: '/',
        maxAge: session ? 1209600 : 0,
      })
    return res
  } catch (e) {
    if (e instanceof Failure) return NextResponse.json({ error: e.message }, { status: e.code })
    if (e instanceof SyntaxError) return NextResponse.json({ error: 'Invalid data.' }, { status: 400 })
    console.error(
      'VELORA API',
      e instanceof Error ? e.message.split('?')[0].slice(0, 250) : 'request failed',
    )
    return NextResponse.json({ error: 'Could not complete the request. Try again.' }, { status: 500 })
  }
}
export { handle as GET, handle as POST }
