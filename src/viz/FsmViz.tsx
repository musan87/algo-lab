import type { FsmState } from '../core/types'
import { HI_CSS, fillOf, strokeOf } from './colors'

const R = 21

/**
 * 状态转移图：状态为结点，转移为有向边，另有「当前状态」令牌与底部历史条带。
 * 结点不给坐标时自动环形布局，适合状态机（含自环）。
 */
export function FsmViz({ s }: { s: FsmState }) {
  if (!s.nodes.length) return <div className="empty">空状态机</div>

  const needLayout = s.nodes.some((n) => n.x === undefined || n.y === undefined)
  const n = s.nodes.length
  const cx0 = 160
  const cy0 = 130
  const RAD = Math.max(95, n * 26)

  const pos = new Map<string, { x: number; y: number }>()
  s.nodes.forEach((nd, i) => {
    if (!needLayout && nd.x !== undefined && nd.y !== undefined) {
      pos.set(String(nd.id), { x: nd.x, y: nd.y })
    } else {
      const ang = (2 * Math.PI * i) / n - Math.PI / 2
      pos.set(String(nd.id), { x: cx0 + RAD * Math.cos(ang), y: cy0 + RAD * Math.sin(ang) })
    }
  })

  const xs = [...pos.values()].map((p) => p.x)
  const ys = [...pos.values()].map((p) => p.y)
  const pad = 58
  const minX = Math.min(...xs) - pad
  const maxX = Math.max(...xs) + pad
  const minY = Math.min(...ys) - pad - 10
  const maxY = Math.max(...ys) + pad
  const W = maxX - minX
  const H = maxY - minY
  const tx = (x: number) => x - minX
  const ty = (y: number) => y - minY

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 220 }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height="auto"
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block', maxHeight: '100%' }}
      >
        <defs>
          {(['default', 'cmp', 'swap', 'ok', 'pivot', 'active', 'visit', 'path', 'dim', 'err'] as const).map((k) => (
            <marker
              key={k}
              id={`fsm-arw-${k}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill={k === 'default' ? 'var(--line-2)' : HI_CSS[k]} />
            </marker>
          ))}
        </defs>

        {s.edges.map((e, i) => {
          const a = pos.get(String(e.from))
          const b = pos.get(String(e.to))
          if (!a || !b) return null
          const st = s.est[`${e.from}->${e.to}`]
          const color = st ? HI_CSS[st] : 'var(--line-2)'
          const marker = `url(#fsm-arw-${st ?? 'default'})`

          // 自环：画在结点上方的圆弧
          if (String(e.from) === String(e.to)) {
            const x = tx(a.x)
            const y = ty(a.y)
            return (
              <g key={i}>
                <path
                  d={`M ${x - 8} ${y - R + 2} C ${x - 34} ${y - R - 34}, ${x + 34} ${y - R - 34}, ${x + 8} ${y - R + 2}`}
                  fill="none"
                  stroke={color}
                  strokeWidth={st ? 2.2 : 1.5}
                  markerEnd={marker}
                />
                {e.label && (
                  <text
                    x={x}
                    y={y - R - 34}
                    textAnchor="middle"
                    fontSize={10}
                    fontFamily="ui-monospace, monospace"
                    fill={st ? strokeOf(st) : 'var(--fg-dim)'}
                    style={{ paintOrder: 'stroke', stroke: 'var(--bg-1)', strokeWidth: 3 }}
                  >
                    {e.label}
                  </text>
                )}
              </g>
            )
          }

          const x1 = tx(a.x)
          const y1 = ty(a.y)
          const x2 = tx(b.x)
          const y2 = ty(b.y)
          const dx = x2 - x1
          const dy = y2 - y1
          const len = Math.hypot(dx, dy) || 1
          const ux = dx / len
          const uy = dy / len
          const sx = x1 + ux * (R + 2)
          const sy = y1 + uy * (R + 2)
          const ex = x2 - ux * (R + 4)
          const ey = y2 - uy * (R + 4)
          return (
            <g key={i}>
              <line
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke={color}
                strokeWidth={st ? 2.4 : 1.5}
                markerEnd={marker}
              />
              {e.label && (
                <text
                  x={(x1 + x2) / 2 - uy * 11}
                  y={(y1 + y2) / 2 + ux * 11 + 3}
                  textAnchor="middle"
                  fontSize={10}
                  fontFamily="ui-monospace, monospace"
                  fill={st ? strokeOf(st) : 'var(--fg-dim)'}
                  style={{ paintOrder: 'stroke', stroke: 'var(--bg-1)', strokeWidth: 3 }}
                >
                  {e.label}
                </text>
              )}
            </g>
          )
        })}

        {s.nodes.map((nd) => {
          const p = pos.get(String(nd.id))
          if (!p) return null
          const k = String(nd.id)
          const st = s.hi[k]
          const isCur = s.cur !== null && String(s.cur) === k
          const x = tx(p.x)
          const y = ty(p.y)
          return (
            <g key={k}>
              {isCur && (
                <circle
                  cx={x}
                  cy={y}
                  r={R + 6}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
              )}
              <circle cx={x} cy={y} r={R} fill={fillOf(st)} stroke={strokeOf(st)} strokeWidth={st ? 2.4 : 1.5} />
              <text
                x={x}
                y={y + 4.5}
                textAnchor="middle"
                fontSize={12}
                fontWeight={600}
                fill="var(--fg)"
                fontFamily="ui-monospace, monospace"
              >
                {nd.label}
              </text>
              {isCur && (
                <text
                  x={x}
                  y={y + R + 15}
                  textAnchor="middle"
                  fontSize={9.5}
                  fontWeight={700}
                  fill="var(--accent)"
                  fontFamily="ui-monospace, monospace"
                >
                  当前
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {s.hist.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
            fontFamily: 'ui-monospace, monospace',
            fontSize: 11,
            color: 'var(--fg-dim)',
            borderTop: '1px dashed var(--line)',
            paddingTop: 6,
          }}
        >
          {s.hist.slice(-6).map((h, i) => (
            <span
              key={i}
              style={{
                background: 'var(--bg-2)',
                border: '1px solid var(--line)',
                borderRadius: 5,
                padding: '1px 6px',
                color: i === Math.min(5, s.hist.length - 1) ? 'var(--fg)' : 'var(--fg-dim)',
              }}
            >
              {h}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
