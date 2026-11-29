import type { PlaneState } from '../core/types'
import { HI_CSS, strokeOf } from './colors'

/**
 * 坐标系视图：散点 + 线段 + 闭合多边形。
 * 用于计算几何（凸包、叉积判定、最近点对），是第 8 种视图。
 */
export function PlaneViz({ s }: { s: PlaneState }) {
  if (!s.points.length) return <div className="empty">没有点</div>

  const xs = s.points.map((p) => p.x)
  const ys = s.points.map((p) => p.y)
  // ① 纯数据跨度归一化：把点集映射到内框（560px），pad 不参与缩放——
  //    单位坐标（0,0)(1,0)(0,1) 的间距 = 560px，不会再叠成一团
  const dataSpan = Math.max(1e-6, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  const INNER = 560
  const scale = INNER / dataSpan
  const padPx = 46
  const dataW = (Math.max(...xs) - Math.min(...xs)) * scale
  const dataH = (Math.max(...ys) - Math.min(...ys)) * scale
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const W = Math.round(dataW + padPx * 2)
  const H = Math.round(dataH + padPx * 2)

  // 数据坐标 → SVG 坐标（y 轴翻转；pad 在像素空间外扩）
  const sx = (x: number) => padPx + (x - minX) * scale
  const sy = (y: number) => padPx + (maxY - y) * scale

  const byId = new Map(s.points.map((p) => [String(p.id), p]))

  const ptrById = new Map<string, string[]>()
  for (const [name, at] of Object.entries(s.ptr)) {
    if (at === null || at === undefined) continue
    const k = String(at)
    const a = ptrById.get(k) ?? []
    a.push(name)
    ptrById.set(k, a)
  }

  // 网格：显示步长自适应钳制 20~80px，线条总数上限 96 防卡死；accent 零线取最接近坐标原点的一条
  const grid: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = []
  const u = Math.min(80, Math.max(20, Math.round(((s.unit > 0 ? s.unit : 50) * scale) / 8) * 8))
  const zeroX = sx(0) // 复用 sx/sy，主网格线（坐标原点）与 (0,0) 精确对齐
  const zeroY = sy(0)
  for (let x = 0; x <= W && grid.length < 48; x += u) {
    grid.push({ x1: x, y1: 0, x2: x, y2: H, major: Math.abs(x - zeroX) <= u / 2 })
  }
  for (let y = 0; y <= H && grid.length < 96; y += u) {
    grid.push({ x1: 0, y1: y, x2: W, y2: y, major: Math.abs(y - zeroY) <= u / 2 })
  }

  const polyPath =
    s.poly.length > 1
      ? s.poly
          .map((id, i) => {
            const p = byId.get(String(id))
            if (!p) return ''
            return `${i === 0 ? 'M' : 'L'} ${sx(p.x)} ${sy(p.y)}`
          })
          .join(' ') + ' Z'
      : ''

  return (
    <div style={{ overflow: 'auto', flex: 1, minHeight: 240, display: 'flex', alignItems: 'flex-start' }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height="auto"
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block', maxHeight: '100%' }}
      >
        {/* 网格 */}
        {grid.map((g, i) => (
          <line
            key={`g${i}`}
            x1={g.x1}
            y1={g.y1}
            x2={g.x2}
            y2={g.y2}
            stroke={g.major ? 'var(--line-2)' : 'var(--line)'}
            strokeWidth={g.major ? 1.2 : 0.7}
            opacity={g.major ? 0.9 : 0.45}
          />
        ))}

        {/* 凸包多边形 */}
        {polyPath && (
          <path
            d={polyPath}
            fill="color-mix(in srgb, var(--accent) 16%, transparent)"
            stroke={HI_CSS.path}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
        )}

        {/* 线段 */}
        {s.segs.map((seg, i) => {
          const a = byId.get(String(seg.a))
          const b = byId.get(String(seg.b))
          if (!a || !b) return null
          const color = seg.st ? HI_CSS[seg.st] : 'var(--line-2)'
          return (
            <line
              key={`s${i}`}
              x1={sx(a.x)}
              y1={sy(a.y)}
              x2={sx(b.x)}
              y2={sy(b.y)}
              stroke={color}
              strokeWidth={seg.st === 'dim' ? 1 : 1.8}
              strokeDasharray={seg.st === 'dim' ? '4 4' : undefined}
              opacity={seg.st === 'dim' ? 0.4 : 1}
            />
          )
        })}

        {/* 点 */}
        {s.points.map((p) => {
          const k = String(p.id)
          const st = s.hi[k]
          const ptrs = ptrById.get(k)
          const lbl = s.lbl[k] ?? p.label ?? k
          const cx = sx(p.x)
          const cy = sy(p.y)
          return (
            <g key={k}>
              <circle
                cx={cx}
                cy={cy}
                r={st ? 7 : 6}
                fill={st ? strokeOf(st) : 'var(--bg-1)'}
                stroke={st ? 'var(--fg)' : 'var(--line-2)'}
                strokeWidth={st ? 1.6 : 1.4}
              />
              <text
                x={cx + 9}
                y={cy - 8}
                fontSize={10.5}
                fill="var(--fg-2)"
                fontFamily="ui-monospace, monospace"
                style={{ paintOrder: 'stroke', stroke: 'var(--bg-1)', strokeWidth: 3 }}
              >
                {lbl}
              </text>
              {ptrs && (
                <text
                  x={cx}
                  y={cy + 20}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--accent)"
                  fontFamily="ui-monospace, monospace"
                  style={{ paintOrder: 'stroke', stroke: 'var(--bg-1)', strokeWidth: 3 }}
                >
                  {ptrs.join(',')}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
