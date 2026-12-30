'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Eye } from 'lucide-react'
import { Hall, Movie, colOf, rowOf, range } from '../lib/model'
import { useText } from './i18n'
import { previewArt, Modal } from './shared'

export function PreviewButton({
  movie,
  hall,
  seats,
  compact = false,
}: {
  movie: Movie
  hall: Hall
  seats: string[]
  compact?: boolean
}) {
  const tr = useText()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        className={compact ? 'link' : 'btn'}
        onClick={() => setOpen(true)}
        disabled={!seats.length}
      >
        {!compact && <Eye size={17} />}
        {tr(compact ? 'View estimate' : 'View from your seat')}
      </button>
      {open &&
        seats.length > 0 &&
        createPortal(
          <SeatView art={previewArt(movie)} seats={seats} hall={hall} close={() => setOpen(false)} />,
          document.body,
        )}
    </>
  )
}

function SeatView({
  hall,
  seats,
  art,
  close,
}: {
  hall: Hall
  seats: string[]
  art: string
  close: () => void
}) {
  const tr = useText()
  const [at, select] = useState(0)
  const seat = seats[at % seats.length]
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useMemo(() => projection(hall, seat), [hall, seat])
  const { row, yaw } = view
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d', { alpha: false })
    if (!ctx) return
    const image = new Image()
    image.decoding = 'async'
    image.src = art
    if (image.complete && image.naturalWidth) paintRoom(ctx, view, image)
    else {
      paintRoom(ctx, view)
      image.onload = () => paintRoom(ctx, view, image)
    }
    return () => {
      image.onload = null
    }
  }, [art, view])
  return (
    <Modal title={tr('View from your seat')} close={close}>
      <div className="seat-theatre">
        <canvas
          ref={canvas}
          width="840"
          height="450"
          role="img"
          aria-label={tr('Estimated screen position') + ' · ' + seat}
        />
      </div>
      <div className="seat-navigation">
        <button
          aria-label={tr('Previous seat')}
          className="circle icon"
          disabled={seats.length < 2}
          onClick={() => select((at + seats.length - 1) % seats.length)}
        >
          <ChevronLeft />
        </button>
        <div className="seat-caption" aria-live="polite">
          <h2>{seat}</h2>
          <small>
            {tr('Row {row} of {rows}', { row: row + 1, rows: hall.rows })} · {tr('Screen angle')}{' '}
            {Math.round((Math.abs(yaw) * 180) / Math.PI)}°
          </small>
        </div>
        <button
          aria-label={tr('Next seat')}
          className="circle icon"
          disabled={seats.length < 2}
          onClick={() => select((at + 1) % seats.length)}
        >
          <ChevronRight />
        </button>
      </div>
      <small>
        {tr(
          'Illustration based on the seating layout. Screen size, row spacing and angle are estimates.',
        )}
      </small>
    </Modal>
  )
}

function projection(hall: Hall, seat: string) {
  const row = rowOf(seat)

  // Aisles add walking space without changing the seat numbers on either side.
  const width = hall.cols + hall.aisles.length
  const xAt = (c: number) => c - 0.5 + hall.aisles.filter((a) => a < c).length - width / 2
  const eye = xAt(colOf(seat))
  const distance = width * 0.58 + row * 1.17
  const yaw = Math.atan2(-eye, distance)
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw)
  const project = (x: number, y: number, z: number) => {
    const depth = (x - eye) * sin + z * cos
    return { x: 420 + (454 * ((x - eye) * cos - z * sin)) / depth, y: 216 - (454 * y) / depth, depth }
  }
  const screenWidth = width * 0.83
  const top = screenWidth * 0.29 - row * 0.085
  const bottom = -screenWidth * 0.05 - row * 0.085
  const corners = [
    [-1, top],
    [1, top],
    [1, bottom],
    [-1, bottom],
  ].map(([x, y]) => project((x * screenWidth) / 2, y, distance))
  const left = Math.min(...corners.map((p) => p.x)),
    right = Math.max(...corners.map((p) => p.x))
  const up = Math.min(...corners.map((p) => p.y)),
    down = Math.max(...corners.map((p) => p.y))
  const chairs = range(row)
    .flatMap((r) =>
      range(hall.cols).flatMap((c) => {
        const gap = row - r
        const p = project(xAt(c + 1), -0.46 - gap * 0.16, gap * 1.17)
        if (p.depth < 0.6 || p.x < -100 || p.x > 940) return []
        return [{ ...p, scale: 4.4 / p.depth }]
      }),
    )
    .sort((a, b) => b.depth - a.depth)

  return { row, yaw, corners, left, right, up, down, chairs }
}

function paintRoom(
  ctx: CanvasRenderingContext2D,
  view: ReturnType<typeof projection>,
  artwork?: HTMLImageElement,
) {
  const { corners, left, right, up, down, chairs } = view
  const haze = ctx.createRadialGradient(420, 225, 0, 420, 225, 425)
  haze.addColorStop(0, '#786c91')
  haze.addColorStop(0.66, '#252333')
  haze.addColorStop(1, '#0a0911')
  ctx.fillStyle = haze
  ctx.fillRect(0, 0, 840, 450)
  ctx.strokeStyle = '#ffffff12'
  ctx.lineWidth = 3
  ctx.beginPath()
  for (let i = 0; i < 14; i++) {
    ctx.moveTo(i * 90 - 150, 0)
    ctx.lineTo(420, 210)
  }
  ctx.stroke()
  ctx.fillStyle = '#13131c'
  ctx.beginPath()
  ctx.moveTo(0, 450)
  ctx.lineTo(left, down)
  ctx.lineTo(right, down)
  ctx.lineTo(840, 450)
  ctx.fill()
  ctx.strokeStyle = '#e8b766'
  ctx.setLineDash([8, 10])
  ctx.beginPath()
  ctx.moveTo(0, 405)
  ctx.lineTo(left, down)
  ctx.moveTo(840, 405)
  ctx.lineTo(right, down)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.save()
  ctx.beginPath()
  for (const p of corners) ctx.lineTo(p.x, p.y)
  ctx.closePath()
  ctx.lineWidth = 20
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#07070d'
  ctx.stroke()
  ctx.clip()
  if (artwork) {
    const scale = Math.max((right - left) / artwork.width, (down - up) / artwork.height)
    const w = artwork.width * scale,
      h = artwork.height * scale
    ctx.drawImage(artwork, (left + right - w) / 2, (up + down - h) / 2, w, h)
  }
  ctx.fillStyle = '#ffffff10'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#fff5de73'
  ctx.stroke()
  ctx.restore()

  const chair = new Path2D('M-43 85 V17 Q-42 1 -27 0 Q0 -3 27 0 Q42 1 43 17 V85Z')
  const rim = new Path2D('M-41 20 Q-41 2 -26 1 Q0 -2 27 1 Q41 3 41 20')
  const fabric = ctx.createLinearGradient(0, 0, 0, 85)
  fabric.addColorStop(0, '#643440')
  fabric.addColorStop(0.32, '#321928')
  fabric.addColorStop(1, '#130d18')
  ctx.fillStyle = fabric
  for (const p of chairs) {
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.scale(p.scale, p.scale)
    ctx.lineWidth = 3
    ctx.strokeStyle = '#190f1d'
    ctx.fill(chair)
    ctx.stroke(chair)
    ctx.lineWidth = 1
    ctx.strokeStyle = '#d18a6a99'
    ctx.stroke(rim)
    ctx.restore()
  }
}
