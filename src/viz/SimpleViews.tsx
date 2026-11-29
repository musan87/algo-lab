import type { HiState, MatrixState, SqState } from '../core/types'
import { cellKey } from '../core/types'
import { fillOf, strokeOf } from './colors'

/* --------------------------------- 矩阵 --------------------------------- */

export function MatrixViz({ s }: { s: MatrixState }) {
  const cols = s.cells[0]?.length ?? 0
  if (!cols) return <div className="empty">空表</div>
  const cellW = Math.max(30, Math.min(50, Math.floor(680 / Math.max(cols, 1))))

  return (
    <div style={{ overflow: 'auto' }}>
      {s.title && (
        <div style={{ fontSize: 11.5, color: 'var(--fg-dim)', marginBottom: 6 }}>{s.title}</div>
      )}
      <table style={{ borderCollapse: 'separate', borderSpacing: 2, fontFamily: 'ui-monospace, monospace' }}>
        <thead>
          <tr>
            <th style={{ width: 34 }} />
            {s.colLabels.map((c, i) => (
              <th key={i} style={thStyle}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {s.cells.map((row, r) => (
            <tr key={r}>
              <th style={{ ...thStyle, width: 34 }}>{s.rowLabels[r] ?? r}</th>
              {row.map((v, c) => {
                const st = (s.hi[cellKey(r, c)] ?? s.hi[`r${r}`]) as HiState | undefined
                return (
                  <td
                    key={c}
                    style={{
                      width: cellW,
                      height: 26,
                      textAlign: 'center',
                      fontSize: 11.5,
                      borderRadius: 5,
                      border: `1px solid ${strokeOf(st)}`,
                      background: fillOf(st),
                      color: v === null || v === '' ? 'var(--fg-dim)' : 'var(--fg)',
                      // dim 用来表示「被划掉」，在矩阵里必须加删除线才看得出来
                      textDecoration: st === 'dim' ? 'line-through' : 'none',
                      opacity: st === 'dim' ? 0.5 : 1,
                      transition: 'background .12s, border-color .12s, opacity .12s',
                    }}
                  >
                    {v === null ? '' : v}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const thStyle: React.CSSProperties = {
  fontSize: 10.5,
  color: 'var(--fg-dim)',
  fontWeight: 500,
  textAlign: 'center',
  padding: '2px 4px',
}

/* -------------------------------- 栈/队列 ------------------------------- */

export function SqViz({ s }: { s: SqState }) {
  if (s.type === 'stack') {
    // 栈是 column-reverse 渲染的（栈顶在上），标签必须 flex-start 才不会跑到栈底
    return (
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 90 }}>
        <div style={{ fontSize: 10.5, color: 'var(--fg-dim)', writingMode: 'vertical-rl', paddingBottom: 6 }}>
          <span style={{ paddingTop: 2 }}>{s.title ?? '栈顶 →'}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: 3 }}>
          {s.items.length === 0 && <div className="empty">空栈</div>}
          {s.items.map((v, i) => {
            const st = s.hi[String(i)]
            return (
              <div
                key={i}
                style={{
                  minWidth: 52,
                  padding: '4px 12px',
                  textAlign: 'center',
                  borderRadius: 6,
                  fontFamily: 'ui-monospace, monospace',
                  fontSize: 12.5,
                  border: `1px solid ${strokeOf(st)}`,
                  background: fillOf(st),
                  color: 'var(--fg)',
                }}
              >
                {v}
              </div>
            )
          })}
        </div>
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', gap: 3, alignItems: 'center', minHeight: 54, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 10.5, color: 'var(--fg-dim)', marginRight: 4 }}>队首→</span>
      {s.items.length === 0 && <span className="empty">空队列</span>}
      {s.items.map((v, i) => {
        const st = s.hi[String(i)]
        return (
          <div
            key={i}
            style={{
              minWidth: 38,
              padding: '4px 10px',
              textAlign: 'center',
              borderRadius: 6,
              fontFamily: 'ui-monospace, monospace',
              fontSize: 12.5,
              border: `1px solid ${strokeOf(st)}`,
              background: fillOf(st),
              color: 'var(--fg)',
            }}
          >
            {v}
          </div>
        )
      })}
      <span style={{ fontSize: 10.5, color: 'var(--fg-dim)', marginLeft: 4 }}>←队尾</span>
    </div>
  )
}
