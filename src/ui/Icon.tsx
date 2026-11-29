import type { CSSProperties } from 'react'

const P: Record<string, string> = {
  play: 'M7 5v14l11-7z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  fwd: 'M6 5v14l9-7zM17 5h2v14h-2z',
  back: 'M18 5v14l-9-7zM5 5h2v14H5z',
  first: 'M6 5h2v14H6zM19 5v14l-9-7z',
  last: 'M18 5h2v14h-2zM5 5v14l9-7z',
  sun: 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7l1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2l-1.4-1.4M12 7a5 5 0 100 10 5 5 0 000-10z',
  moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zm9 17l-5-5',
  reset: 'M3 12a9 9 0 1015.5-6.4M21 3v6h-6',
  copy: 'M9 9h10v12H9zM5 15V3h10',
  input: 'M4 7h16M4 12h10M4 17h7',
  layers: 'M12 3l9 5-9 5-9-5 9-5zm9 9l-9 5-9-5',
  bolt: 'M13 2L4 14h6l-1 8 9-12h-6l1-8z',
  book: 'M4 4h7a3 3 0 013 3v13a3 3 0 00-3-3H4zM20 4h-7a3 3 0 00-3 3v13a3 3 0 013-3h7z',
  list: 'M4 6h16M4 12h16M4 18h16',
  chart: 'M4 20V10m5 10V4m5 16v-7m5 7V8',
  code: 'M9 18l-6-6 6-6m6 12l6-6-6-6',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  stepover: 'M4 5h3v14H4zM11 12h9m-4-4l4 4-4 4',
  stepback: 'M20 5h-3v14h3zM13 12H4m4-4l-4 4 4 4',
  download: 'M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2',
  link: 'M10 13a5 5 0 007 0l2-2a5 5 0 00-7-7l-1 1M14 11a5 5 0 00-7 0l-2 2a5 5 0 007 7l1-1',
  dot: 'M12 7a5 5 0 100 10 5 5 0 000-10z',
}

export function Icon({
  name,
  size = 17,
  style,
}: {
  name: keyof typeof P | string
  size?: number
  style?: CSSProperties
}) {
  const d = P[name] ?? P.list
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'play' || name === 'pause' || name === 'fwd' || name === 'back' || name === 'first' || name === 'last' ? 'currentColor' : 'none'}
      stroke={name === 'play' || name === 'pause' || name === 'fwd' || name === 'back' || name === 'first' || name === 'last' ? 'none' : 'currentColor'}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      aria-hidden
    >
      <path d={d} />
    </svg>
  )
}
