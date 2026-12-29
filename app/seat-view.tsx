'use client'
import { useId, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Hall, colOf, rowOf, range } from '../lib/model'
import { useText } from './i18n'
import { Modal } from './shared'

export function SeatView({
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
  const id = useId().replaceAll(':', '')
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
  const points = corners.map((p) => p.x + ',' + p.y).join(' ')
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
  return (
    <Modal title={tr('View from your seat')} close={close}>
      <div className="seat-theatre">
        <svg
          viewBox="0 0 840 450"
          role="img"
          aria-label={tr('Estimated screen position') + ' · ' + seat}
        >
          <defs>
            <radialGradient id={id + 'haze'}>
              <stop stopColor="#786c91" />
              <stop offset=".66" stopColor="#252333" />
              <stop offset="1" stopColor="#0a0911" />
            </radialGradient>
            <linearGradient id={id + 'chair'} x2="0" y2="1">
              <stop stopColor="#643440" />
              <stop offset=".32" stopColor="#321928" />
              <stop offset="1" stopColor="#130d18" />
            </linearGradient>
            <clipPath id={id + 'screen'}>
              <polygon points={points} />
            </clipPath>
          </defs>
          <rect width="840" height="450" fill={'url(#' + id + 'haze)'} />
          {range(14).map((i) => (
            <path key={i} d={'M' + (i * 90 - 150) + ' 0 L420 210'} stroke="#ffffff12" strokeWidth="3" />
          ))}
          <path d={'M0 450 L' + left + ' ' + down + ' H' + right + ' L840 450Z'} fill="#13131c" />
          {[-1, 1].map((dir) => (
            <path
              key={dir}
              d={'M' + (dir === 1 ? 840 : 0) + ' 405 L' + (dir === 1 ? right : left) + ' ' + down}
              stroke="#e8b766"
              strokeWidth="3"
              strokeDasharray="8 10"
            />
          ))}
          <polygon points={points} stroke="#07070d" strokeWidth="20" strokeLinejoin="round" />
          <image
            href={art}
            preserveAspectRatio="xMidYMid slice"
            x={left}
            y={up}
            width={right - left}
            height={down - up}
            clipPath={'url(#' + id + 'screen)'}
          />
          <polygon
            points={points}
            stroke="#fff5de"
            strokeOpacity=".45"
            strokeWidth="2"
            fill="#fff"
            fillOpacity=".06"
          />
          {chairs.map((p, i) => (
            <g key={i} transform={'translate(' + p.x + ' ' + p.y + ') scale(' + p.scale + ')'}>
              <path
                d="M-43 85 V17 Q-42 1 -27 0 Q0 -3 27 0 Q42 1 43 17 V85Z"
                fill={'url(#' + id + 'chair)'}
                stroke="#190f1d"
                strokeWidth="3"
              />
              <path
                d="M-41 20 Q-41 2 -26 1 Q0 -2 27 1 Q41 3 41 20"
                fill="none"
                stroke="#d18a6a"
                strokeOpacity=".6"
              />
            </g>
          ))}
        </svg>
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
            {tr('Row')} {row + 1} {tr('of')} {hall.rows} · {tr('Screen angle')}{' '}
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
