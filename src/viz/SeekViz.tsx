import type { SeekState } from '../core/types'

const W = 420
const H = 286
const LEFT = 46
const RIGHT = 402
const Y_TOP = 26
const Y_BOT = 250

/**
 * 寻道轨迹：纵轴磁道号、横轴服务顺序，折线是磁头移动路径。
 * 用 SVG 画，PNG 导出走 exportView 的 SVG 分支。
 */
export function SeekViz({ s }: { s: SeekState }) {
  if (!s.verts.length) return <div className="empty">空轨迹</div>

  const maxT = Math.max(1, s.maxTrack)
  const n = s.verts.length
  /** 横轴槽位数：用预先声明的顶点总数，播放过程中比例不变（折线不会左移抖动） */
  const slots = Math.max(s.total || 0, n, 1)
  const stepX = slots > 1 ? (RIGHT - LEFT) / (slots - 1) : 0
  const x = (i: number) => LEFT + i * stepX
  const y = (track: number) => Y_BOT - (Math.max(0, Math.min(maxT, track)) / maxT) * (Y_BOT - Y_TOP)

  /** 已走到的顶点下标；-1 表示还没出发，只显示起点 */
  const cur = Math.min(s.cur, n - 1)
  const drawn = Math.max(0, cur)

  /** 服务序号：与结果表一致，折返 / 回跳不占号 */
  const seqOf: number[] = []
  let seq = 0
  s.verts.forEach((v, i) => {
    if (i === 0 || v.turn) seqOf.push(0)
    else seqOf.push(++seq)
  })

  // 199 是标准磁盘的满量程，用整数刻度更好读；其它上限按四分位取整
  const axisTracks =
    maxT === 199 ? [0, 50, 100, 150, 199] : [0, 0.25, 0.5, 0.75, 1].map((v) => Math.round(v * maxT))

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      height="auto"
      preserveAspectRatio="xMidYMid meet"
      style={{ display: 'block' }}
      role="img"
      aria-label={s.title ?? '磁头寻道轨迹'}
    >
      {s.title && (
        <text x={8} y={14} fontSize={10} fill="var(--fg-dim)">
          {s.title}
        </text>
      )}

      {/* 纵轴刻度与网格 */}
      {axisTracks.map((t) => (
        <g key={`ay${t}`}>
          <line x1={LEFT} y1={y(t)} x2={RIGHT} y2={y(t)} stroke="var(--line)" strokeWidth={1} opacity={0.55} />
          <text x={LEFT - 6} y={y(t) + 3.5} fontSize={10} textAnchor="end" fill="var(--fg-dim)">
            {t}
          </text>
        </g>
      ))}
      <line x1={LEFT} y1={Y_BOT} x2={RIGHT} y2={Y_BOT} stroke="var(--line)" strokeWidth={1} />
      <text x={LEFT - 6} y={Y_TOP - 8} fontSize={9.5} textAnchor="end" fill="var(--fg-dim)">
        磁道
      </text>

      {/* 移动段 */}
      {s.verts.map((v, i) => {
        if (i === 0 || i > drawn) return null
        const prev = s.verts[i - 1]
        const x1 = x(i - 1)
        const x2 = x(i)
        const midX = (x1 + x2) / 2
        const midY = (y(prev.track) + y(v.track)) / 2
        const dist = Math.abs(v.track - prev.track)
        return (
          <g key={`seg${i}`}>
            <line
              x1={x1}
              y1={y(prev.track)}
              x2={x2}
              y2={y(v.track)}
              stroke={v.jump ? 'var(--fg-dim)' : 'var(--accent)'}
              strokeWidth={v.jump ? 1.4 : 2.2}
              strokeDasharray={v.jump ? '5 4' : undefined}
              strokeLinecap="round"
            />
            <text
              x={midX}
              y={midY + (i % 2 === 0 ? -8 : 14)}
              fontSize={10}
              textAnchor="middle"
              fill="var(--fg-2)"
              /* 光晕保证压在折线上也能读 */
              paintOrder="stroke"
              stroke="var(--bg)"
              strokeWidth={4}
            >
              {v.jump ? '回跳' : dist}
            </text>
          </g>
        )
      })}

      {/* 顶点 */}
      {s.verts.map((v, i) => {
        if (i > drawn) return null
        const cx = x(i)
        const cy = y(v.track)
        if (v.turn) {
          return (
            <rect
              key={`v${i}`}
              x={cx - 3.5}
              y={cy - 3.5}
              width={7}
              height={7}
              transform={`rotate(45 ${cx} ${cy})`}
              fill="var(--bg-1)"
              stroke="var(--fg-dim)"
              strokeWidth={1.4}
            />
          )
        }
        return <circle key={`v${i}`} cx={cx} cy={cy} r={3.2} fill="var(--accent)" />
      })}

      {/* 当前磁头 */}
      {cur >= 0 && (
        <g>
          <circle cx={x(cur)} cy={y(s.verts[cur].track)} r={6.5} fill="var(--bg-1)" stroke="var(--accent)" strokeWidth={2.2} />
          <circle cx={x(cur)} cy={y(s.verts[cur].track)} r={2.2} fill="var(--accent)" />
          <text
            x={x(cur) - (cur === n - 1 ? 3 : 0)}
            y={y(s.verts[cur].track) - 12}
            fontSize={10}
            textAnchor={cur === n - 1 ? 'end' : 'middle'}
            fill="var(--accent)"
            paintOrder="stroke"
            stroke="var(--bg)"
            strokeWidth={4}
          >
            当前 {s.verts[cur].track}
          </text>
        </g>
      )}

      {/* 横轴：起点与每次服务 */}
      {s.verts.map((v, i) => (
        <text
          key={`x${i}`}
          x={x(i)}
          y={H - 14}
          fontSize={10}
          textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
          fill={v.turn ? 'var(--fg-dim)' : 'var(--fg-2)'}
        >
          {i === 0 ? '起点' : v.turn ? (v.label ?? '折返') : String(seqOf[i])}
        </text>
      ))}
    </svg>
  )
}
