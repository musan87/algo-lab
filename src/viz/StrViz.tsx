import type { StrState } from '../core/types'
import { fillOf, strokeOf } from './colors'

const CW = 30
const CH = 30
const GUTTER = 58

/**
 * 字符序列视图：多行字符，第二行可以带水平偏移，用于让模式串在文本下方滑动。
 * 偏移是「字符个数」而不是像素，所以对齐永远精确。
 */
export function StrViz({ s }: { s: StrState }) {
  if (!s.rows.length) return <div className="empty">空序列</div>

  const maxCols = Math.max(...s.rows.map((r) => r.offset + r.cells.length), 4)
  const W = GUTTER + maxCols * CW + 10

  const ptrByKey = new Map<string, string[]>()
  for (const [name, at] of Object.entries(s.ptr)) {
    if (at === null || at === undefined) continue
    const k = String(at)
    const a = ptrByKey.get(k) ?? []
    a.push(name)
    ptrByKey.set(k, a)
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ position: 'relative', width: W, paddingTop: 4 }}>
        {s.rows.map((row, ri) => (
          <div
            key={ri}
            style={{ position: 'relative', height: CH + 28, marginBottom: 2 }}
          >
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 14 + CH / 2 - 8, // 格子下移 14px 后，行标签要跟着对齐方框而不是指针
                width: GUTTER - 8,
                textAlign: 'right',
                fontSize: 10.5,
                color: 'var(--fg-dim)',
                fontFamily: 'ui-monospace, monospace',
              }}
            >
              {row.label}
            </div>

            {row.cells.map((c, ci) => {
              const key = `${ri}:${ci}`
              const st = s.hi[key]
              const ptrs = ptrByKey.get(key)
              const x = GUTTER + (row.offset + ci) * CW
              return (
                <div key={ci}>
                  {ptrs && (
                    <div
                      style={{
                        position: 'absolute',
                        left: x,
                        top: 0,
                        width: CW - 2,
                        textAlign: 'center',
                        fontSize: 10,
                        fontWeight: 700,
                        color: 'var(--accent)',
                        fontFamily: 'ui-monospace, monospace',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {ptrs.join(',')}▾
                    </div>
                  )}
                  <div
                    style={{
                      position: 'absolute',
                      left: x,
                      top: 14,
                      width: CW - 2,
                      height: CH,
                      display: 'grid',
                      placeItems: 'center',
                      borderRadius: 5,
                      border: `1px solid ${strokeOf(st)}`,
                      background: fillOf(st),
                      opacity: st === 'dim' ? 0.45 : 1,
                      color: 'var(--fg)',
                      fontFamily: 'ui-monospace, monospace',
                      fontSize: row.cells.length > 40 ? 10 : 13,
                      fontWeight: 600,
                    }}
                  >
                    {c === null ? '' : c}
                  </div>
                  {ri === 0 && row.cells.length <= 60 && (
                    <div
                      style={{
                        position: 'absolute',
                        left: x,
                        top: CH + 16,
                        width: CW - 2,
                        textAlign: 'center',
                        fontSize: 9,
                        color: 'var(--fg-dim)',
                        fontFamily: 'ui-monospace, monospace',
                      }}
                    >
                      {ci}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
