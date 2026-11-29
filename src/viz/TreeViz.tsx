import type { Id, TreeState } from '../core/types'
import { fillOf, strokeOf } from './colors'

const NW = 40 // 节点直径
const GX = 52 // 横向间距
const GY = 72 // 层间距

function layout(s: TreeState) {
  const pos: Record<string, { x: number; y: number }> = {}
  let col = 0
  const seen = new Set<string>()

  const walk = (id: Id | null, depth: number): void => {
    if (id === null || id === undefined) return
    const k = String(id)
    if (seen.has(k)) return
    const n = s.nodes[k]
    if (!n) return
    seen.add(k)
    walk(n.left, depth + 1)
    pos[k] = { x: col++ * GX, y: depth * GY }
    walk(n.right, depth + 1)
  }
  walk(s.root, 0)

  // 不可达节点（分离子树 / 尚未挂上父结点的建树中间态）单独排在**最底下一行**：
  // 以前写死 y = 0 会挤在顶层与根结点重叠
  const maxDepth = Object.values(pos).reduce((m, q) => Math.max(m, q.y / GY), 0)
  let extra = col
  for (const k of Object.keys(s.nodes)) {
    if (!seen.has(k)) pos[k] = { x: extra++ * GX, y: (maxDepth + 1) * GY }
  }
  return pos
}

export function TreeViz({ s }: { s: TreeState }) {
  const ids = Object.keys(s.nodes)
  if (!ids.length) return <div className="empty">空树</div>

  const pos = layout(s)
  const xs = Object.values(pos).map((p) => p.x)
  const ys = Object.values(pos).map((p) => p.y)
  const maxX = Math.max(...xs, 0) + NW
  const maxY = Math.max(...ys, 0) + NW
  const pad = 26
  const W = maxX + pad * 2
  const H = maxY + pad * 2

  const ptrById = new Map<string, string[]>()
  for (const [name, at] of Object.entries(s.ptr)) {
    if (at === null || at === undefined) continue
    const k = String(at)
    const a = ptrById.get(k) ?? []
    a.push(name)
    ptrById.set(k, a)
  }

  const edges: { x1: number; y1: number; x2: number; y2: number; key: string }[] = []
  for (const k of ids) {
    const n = s.nodes[k]
    const p = pos[k]
    if (!p) continue
    for (const c of [n.left, n.right]) {
      if (c === null || c === undefined) continue
      const cp = pos[String(c)]
      if (!cp) continue
      edges.push({ x1: p.x + pad, y1: p.y + pad, x2: cp.x + pad, y2: cp.y + pad, key: `${k}-${c}` })
    }
  }

  // 线索边：虚线弧从「来源结点底部」绕到「目标结点」，表示改造后的前驱/后继指针
  const threadPaths: { d: string; key: string }[] = []
  for (const t of s.threads ?? []) {
    const fp = pos[String(t.from)]
    const tp = pos[String(t.to)]
    if (!fp || !tp) continue
    const x1 = fp.x + pad
    const y1 = fp.y + pad + NW / 2
    const x2 = tp.x + pad
    const y2 = tp.y + pad + NW / 2
    const drop = 20 + Math.abs(x2 - x1) * 0.12
    threadPaths.push({
      d: `M ${x1} ${y1} C ${x1} ${y1 + drop}, ${x2} ${y2 + drop}, ${x2} ${y2}`,
      key: `th-${t.from}-${t.to}`,
    })
  }

  return (
    <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
      <svg
        width={Math.max(W, 200)}
        height={Math.max(H + (s.threads?.length ? 42 : 14), 120)}
        style={{ display: 'block' }}
      >
        <defs>
          <marker id="th-arw" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--pivot)" />
          </marker>
        </defs>
        {threadPaths.map((t) => (
          <path
            key={t.key}
            d={t.d}
            fill="none"
            stroke="var(--pivot)"
            strokeWidth={1.4}
            strokeDasharray="4 3"
            opacity={0.85}
            markerEnd="url(#th-arw)"
          />
        ))}
        {edges.map((e) => (
          <line
            key={e.key}
            x1={e.x1}
            y1={e.y1 + NW / 2}
            x2={e.x2}
            y2={e.y2 - NW / 2}
            stroke="var(--line-2)"
            strokeWidth={1.6}
          />
        ))}
        {ids.map((k) => {
          const n = s.nodes[k]
          const p = pos[k]
          if (!p) return null
          const cx = p.x + pad
          const cy = p.y + pad
          const st = s.hi[k]
          const ptrs = ptrById.get(k)
          return (
            <g key={k}>
              {ptrs && (
                <text
                  x={cx}
                  y={cy - NW / 2 - 8}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={700}
                  fill="var(--accent)"
                  fontFamily="ui-monospace, monospace"
                >
                  {ptrs.join(',')}▾
                </text>
              )}
              <circle
                cx={cx}
                cy={cy}
                r={NW / 2}
                fill={fillOf(st)}
                stroke={strokeOf(st)}
                strokeWidth={st ? 2.2 : 1.4}
              />
              <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                fontSize={12.5}
                fontWeight={600}
                fill="var(--fg)"
                fontFamily="ui-monospace, monospace"
              >
                {n.val}
              </text>
              {n.tag && (
                <text
                  x={cx}
                  y={cy + NW / 2 + 13}
                  textAnchor="middle"
                  fontSize={9.5}
                  fill="var(--fg-dim)"
                  fontFamily="ui-monospace, monospace"
                >
                  {n.tag}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
