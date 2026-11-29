import { useEffect, useMemo, useRef, useState } from 'react'
import type { Event } from '../core/types'
import {
  INDENT_CAP,
  TRACE_ROW_H,
  buildTrace,
  filterTrace,
  traceToText,
  type TraceLevel,
  type TraceRow,
} from './trace'

const LEVELS: { id: TraceLevel; label: string }[] = [
  { id: 1, label: '精简' },
  { id: 2, label: '标准' },
  { id: 3, label: '详细' },
]

interface TracePanelProps {
  events: Event[]
  /** 代码行：自定义代码为 Java 源码，内置算法为伪代码 def.code */
  src: string[] | null
  /** 是否自定义 Java 代码：决定 hi 事件是否作为过程信息源 */
  isCustom?: boolean
  /** 当前播放位置（事件索引） */
  step: number
  /** 当前步的累计计数器 */
  counts: Record<string, number>
  playing: boolean
  onGoto: (step: number) => void
}

export function TracePanel({ events, src, isCustom = false, step, counts, playing, onGoto }: TracePanelProps) {
  const [level, setLevel] = useState<TraceLevel>(2)
  const [follow, setFollow] = useState(false)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewH, setViewH] = useState(360)
  const [copied, setCopied] = useState(false)
  const boxRef = useRef<HTMLDivElement | null>(null)

  // 生成只依赖事件流：切档位时只重新过滤，不重扫事件
  const all = useMemo(() => buildTrace(events, src, isCustom), [events, src, isCustom])
  const rows = useMemo(() => filterTrace(all, level), [all, level])

  // 当前播放位置对应的日志行（ev <= step 的最后一行）
  const curIdx = useMemo(() => {
    let lo = 0
    let hi = rows.length - 1
    let hit = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (rows[mid].ev <= step) {
        hit = mid
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    return hit
  }, [rows, step])

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setViewH(el.clientHeight))
    ro.observe(el)
    setViewH(el.clientHeight)
    return () => ro.disconnect()
  }, [])

  // 跟随播放：仅在播放中生效，且只在目标行离开视口时才滚动，避免抢走手动滚动
  useEffect(() => {
    if (!follow || !playing || curIdx < 0) return
    const el = boxRef.current
    if (!el) return
    const top = curIdx * TRACE_ROW_H
    if (top < el.scrollTop || top + TRACE_ROW_H > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, top - el.clientHeight / 2)
    }
  }, [curIdx, follow, playing])

  // 切档位后行数变化，若当前滚动位置超出范围则回顶
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    if (el.scrollTop > rows.length * TRACE_ROW_H) el.scrollTop = 0
  }, [rows.length])

  const start = Math.max(0, Math.floor(scrollTop / TRACE_ROW_H) - 8)
  const end = Math.min(rows.length, Math.ceil((scrollTop + viewH) / TRACE_ROW_H) + 8)
  const visible = rows.slice(start, end)

  const copyAll = async () => {
    const text = traceToText(rows)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    } catch {
      setCopied(false)
    }
  }

  const countText = Object.keys(counts)
    .filter((k) => counts[k] > 0)
    .map((k) => `${k} ${counts[k]}`)
    .join(' · ')

  if (all.length === 0) {
    return (
      <div className="trace-wrap">
        <div className="empty">该次执行没有可记录的事件</div>
      </div>
    )
  }

  return (
    <div className="trace-wrap">
      <div className="trace-bar">
        <div className="trace-seg">
          {LEVELS.map((lv) => (
            <button
              key={lv.id}
              className={'trace-seg-btn' + (level === lv.id ? ' on' : '')}
              onClick={() => setLevel(lv.id)}
            >
              {lv.label}
            </button>
          ))}
        </div>
        <span className="trace-meta">
          {rows.length} 条 · 事件流共 {events.length} 条
        </span>
        {countText && <span className="trace-counts">{countText}</span>}
        <span className="trace-actions">
          <button
            className={'trace-btn' + (follow ? ' on' : '')}
            onClick={() => setFollow((v) => !v)}
            title="播放时自动滚动到当前步骤"
          >
            跟随
          </button>
          <button className="trace-btn" onClick={copyAll}>
            {copied ? '已复制' : '复制'}
          </button>
        </span>
      </div>

      <div
        className="trace-body"
        ref={boxRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      >
        {rows.length === 0 ? (
          <div className="trace-empty">
            当前档位下没有可显示的记录（本次执行既无变量快照，也无 System.out 输出），
            切到「详细」可看到更多事件
          </div>
        ) : (
          <div className="trace-inner" style={{ height: rows.length * TRACE_ROW_H }}>
          {visible.map((r, i) => {
            const idx = start + i
            return (
              <div
                key={r.ev}
                className={
                  'trace-row' +
                  (r.kind === 'in' || r.kind === 'out' ? ' io' : '') +
                  (idx === curIdx ? ' cur' : '')
                }
                style={{ top: idx * TRACE_ROW_H, height: TRACE_ROW_H }}
                onClick={() => onGoto(r.ev)}
                title={r.text}
              >
                <span className="trace-n">{r.n}</span>
                <span className="trace-l">{r.line ? `L${r.line}` : ''}</span>
                <span
                  className="trace-indent"
                  style={{ width: Math.min(INDENT_CAP, r.depth) * 12 }}
                />
                <span className={cellClass(r)}>
                  {r.kind === 'in' ? `IN  ${r.text}` : r.kind === 'out' ? `OUT ${r.text}` : r.kind === 'print' ? `▸ ${r.text}` : r.text}
                </span>
                {r.vars && <span className="trace-v">{r.vars}</span>}
              </div>
            )
          })}
          </div>
        )}
      </div>
    </div>
  )
}

function cellClass(r: TraceRow): string {
  if (r.kind === 'in' || r.kind === 'out') return 'trace-c io'
  if (r.kind === 'print') return 'trace-c print'
  if (r.kind === 'line') return 'trace-c line'
  if (r.kind === 'data') return 'trace-c data'
  return 'trace-c'
}
