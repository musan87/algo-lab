import type { Id, LinkedState } from '../core/types'
import { fillOf, strokeOf } from './colors'

const BW = 58
const BH = 32
const GX = 44
const GY = 78
const PER_ROW = 6

/**
 * 链表视图：节点按创建顺序固定在网格上，next 指针画成真实箭头。
 * 这样「反转链表」时能直接看到箭头掉头，而不是节点搬家。
 */
export function LinkedViz({ s }: { s: LinkedState }) {
  const keys = Object.keys(s.nodes).sort((a, b) => {
    const na = Number(a)
    const nb = Number(b)
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb
    return a < b ? -1 : 1
  })
  if (!keys.length) return <div className="empty">空链表</div>

  const pos = new Map<string, { x: number; y: number; row: number }>()
  keys.forEach((k, i) => {
    const row = Math.floor(i / PER_ROW)
    const col = i % PER_ROW
    pos.set(k, { x: 24 + col * (BW + GX), y: 44 + row * GY, row })
  })

  const ptrById = new Map<string, string[]>()
  for (const [name, at] of Object.entries(s.ptr)) {
    if (at === null || at === undefined) continue
    const k = String(at)
    const a = ptrById.get(k) ?? []
    a.push(name)
    ptrById.set(k, a)
  }

  const rows = Math.ceil(keys.length / PER_ROW)
  const W = PER_ROW * (BW + GX) + 20
  const H = rows * GY + 26

  const headPos = s.head === null ? null : pos.get(String(s.head))

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg width={W} height={Math.max(H, 110)} style={{ display: 'block' }}>
        <defs>
          <marker id="lnk-arw" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--line-2)" />
          </marker>
          <marker id="prev-arw" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--pivot)" />
          </marker>
        </defs>

        {/* head 指针 */}
        {headPos && (
          <g>
            <text x={2} y={headPos.y - 26} fontSize={10} fontWeight={700} fill="var(--accent)" fontFamily="ui-monospace, monospace">
              head
            </text>
            <path
              d={`M 6 ${headPos.y - 22} L ${headPos.x + BW / 2} ${headPos.y - 22} L ${headPos.x + BW / 2} ${headPos.y - 3}`}
              stroke="var(--accent)"
              strokeWidth={1.4}
              fill="none"
            />
          </g>
        )}

        {/* next 箭头 */}
        {keys.map((k) => {
          const n = s.nodes[k]
          if (n.next === null || n.next === undefined) return null
          const from = pos.get(k)
          const to = pos.get(String(n.next))
          if (!from || !to) return null
          const x1 = from.x + BW
          const y1 = from.y + BH / 2
          const sameRow = from.row === to.row
          const toRight = to.x > from.x

          if (sameRow && toRight) {
            return (
              <line
                key={`e${k}`}
                x1={x1 + 2}
                y1={y1}
                x2={to.x - 4}
                y2={to.y + BH / 2}
                stroke="var(--line-2)"
                strokeWidth={1.6}
                markerEnd="url(#lnk-arw)"
              />
            )
          }
          // 反向 / 跨行：从源行下方绕行，避免横穿下一行的方框
          const yb = (sameRow ? from.y : from.y) + BH + 26
          const tx = to.x + BW / 2
          const ty = to.y + BH
          return (
            <g key={`e${k}`}>
              <path
                d={`M ${x1} ${y1} C ${x1 + 26} ${yb}, ${tx + 26} ${yb}, ${tx} ${ty + 2}`}
                stroke="var(--accent)"
                strokeWidth={1.7}
                fill="none"
                strokeDasharray="4 3"
              />
              <path
                d={`M ${tx - 4} ${ty + 8} L ${tx} ${ty + 1} L ${tx + 4} ${ty + 8}`}
                stroke="var(--accent)"
                strokeWidth={1.7}
                fill="none"
              />
            </g>
          )
        })}

        {/* prev 反向箭头（双向链表）：虚线画在方框上方，避免与 next 混淆 */}
        {keys.map((k) => {
          const n = s.nodes[k]
          if (n.prev === null || n.prev === undefined) return null
          const from = pos.get(k)
          const to = pos.get(String(n.prev))
          if (!from || !to) return null
          const y = from.y + BH / 2 - 13
          const x1 = from.x + 4
          const x2 = to.x + BW - 4
          const sameRow = from.row === to.row
          return (
            <g key={`p${k}`}>
              <line
                x1={x1}
                y1={y}
                x2={x2}
                y2={sameRow ? y : to.y + BH / 2 - 13}
                stroke="var(--pivot)"
                strokeWidth={1.4}
                strokeDasharray="3 3"
                markerEnd="url(#prev-arw)"
              />
            </g>
          )
        })}

        {/* 节点 */}
        {keys.map((k, i) => {
          const n = s.nodes[k]
          const p = pos.get(k)!
          const st = s.hi[k]
          const ptrs = ptrById.get(k)
          const isTail = n.next === null || n.next === undefined
          return (
            <g key={k}>
              {ptrs && (
                <text x={p.x + BW / 2} y={p.y - 8} textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--accent)" fontFamily="ui-monospace, monospace">
                  {ptrs.join(',')}
                </text>
              )}
              <rect
                x={p.x}
                y={p.y}
                width={BW}
                height={BH}
                rx={7}
                fill={fillOf(st)}
                stroke={strokeOf(st)}
                strokeWidth={st ? 2.2 : 1.4}
              />
              <text x={p.x + BW / 2} y={p.y + BH / 2 + 4.5} textAnchor="middle" fontSize={12.5} fontWeight={600} fill="var(--fg)" fontFamily="ui-monospace, monospace">
                {n.val}
              </text>
              <text x={p.x + BW / 2} y={p.y + BH + 13} textAnchor="middle" fontSize={9} fill="var(--fg-dim)" fontFamily="ui-monospace, monospace">
                #{i}
              </text>
              {isTail && (
                <text x={p.x + BW + 9} y={p.y + BH / 2 + 4} fontSize={10} fill="var(--fg-dim)" fontFamily="ui-monospace, monospace">
                  ∅
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
