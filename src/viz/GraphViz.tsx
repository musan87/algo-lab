import type { GraphState } from '../core/types'
import { HI_CSS, fillOf, strokeOf } from './colors'

const R = 17

export function GraphViz({ s }: { s: GraphState }) {
  if (!s.nodes.length) return <div className="empty">空图</div>
  const pad = 34
  const maxX = Math.max(...s.nodes.map((n) => n.x), 1)
  const maxY = Math.max(...s.nodes.map((n) => n.y), 1)
  const W = maxX + pad * 2
  const H = maxY + pad * 2
  const at = new Map(s.nodes.map((n) => [String(n.id), n]))

  const ptrById = new Map<string, string[]>()
  for (const [name, p] of Object.entries(s.ptr)) {
    if (p === null || p === undefined) continue
    const k = String(p)
    const a = ptrById.get(k) ?? []
    a.push(name)
    ptrById.set(k, a)
  }

  return (
    <div style={{ overflow: 'auto', flex: 1, minHeight: 220, display: 'flex', alignItems: 'flex-start' }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height="auto"
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block', maxHeight: '100%' }}
      >
        <defs>
          {/* 每种高亮状态一个 marker：以前只定义了 -hi 且从没用过，高亮边的箭头永远是灰的 */}
          {(['default', 'cmp', 'swap', 'ok', 'pivot', 'active', 'visit', 'path', 'dim', 'err'] as const).map((k) => (
            <marker
              key={k}
              id={`arw-${k}`}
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
          const a = at.get(String(e.from))
          const b = at.get(String(e.to))
          if (!a || !b) return null
          const x1 = a.x + pad
          const y1 = a.y + pad
          const x2 = b.x + pad
          const y2 = b.y + pad
          const dx = x2 - x1
          const dy = y2 - y1
          const len = Math.hypot(dx, dy) || 1
          const ux = dx / len
          const uy = dy / len
          const sx = x1 + ux * (R + 2)
          const sy = y1 + uy * (R + 2)
          const ex = x2 - ux * (R + 3)
          const ey = y2 - uy * (R + 3)
          const st =
            s.est[`${e.from}->${e.to}`] ?? (e.dir === false ? s.est[`${e.to}->${e.from}`] : undefined)
          // 边色按语义区分：ok 选中进树（绿）、cmp 考察中（橙）、err 成环拒绝（红）——
          // 之前一律橙，Kruskal 的拒绝边看起来和选中的边一样，被误读成「成环」
          const color = st ? strokeOf(st) : 'var(--line-2)'
          return (
            <g key={i}>
              <line
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke={color}
                strokeWidth={st ? 2.6 : 1.5}
                strokeDasharray={e.dashed ? '6 4' : undefined}
                markerEnd={e.dir === false ? undefined : `url(#arw-${st ?? 'default'})`}
              />
              {(s.elab[`${e.from}->${e.to}`] ?? s.elab[`${e.to}->${e.from}`]) !== undefined ||
              e.w !== undefined ? (
                <text
                  x={(x1 + x2) / 2 - uy * 9}
                  y={(y1 + y2) / 2 + ux * 9 + 3}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontFamily="ui-monospace, monospace"
                  fill={st ? strokeOf(st) : 'var(--fg-dim)'}
                  style={{ paintOrder: 'stroke', stroke: 'var(--bg-1)', strokeWidth: 3 }}
                >
                  {s.elab[`${e.from}->${e.to}`] ?? s.elab[`${e.to}->${e.from}`] ?? e.w}
                </text>
              ) : null}
            </g>
          )
        })}

        {s.nodes.map((n) => {
          const k = String(n.id)
          const st = s.nst[k]
          const ptrs = ptrById.get(k)
          const lab = s.nlab[k]
          return (
            <g key={k}>
              <circle
                cx={n.x + pad}
                cy={n.y + pad}
                r={R}
                fill={fillOf(st)}
                stroke={strokeOf(st)}
                strokeWidth={st ? 2.4 : 1.4}
              />
              <text
                x={n.x + pad}
                y={n.y + pad + 4.5}
                textAnchor="middle"
                fontSize={12}
                fontWeight={600}
                fill="var(--fg)"
                fontFamily="ui-monospace, monospace"
              >
                {n.label}
              </text>
              {lab && (
                <text
                  x={n.x + pad}
                  y={n.y + pad + R + 12}
                  textAnchor="middle"
                  fontSize={10}
                  fill="var(--ok)"
                  fontFamily="ui-monospace, monospace"
                  style={{ paintOrder: 'stroke', stroke: 'var(--bg-1)', strokeWidth: 3 }}
                >
                  {lab}
                </text>
              )}
              {ptrs && (
                <text
                  x={n.x + pad}
                  y={n.y + pad - R - 7}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--accent)"
                  fontFamily="ui-monospace, monospace"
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
