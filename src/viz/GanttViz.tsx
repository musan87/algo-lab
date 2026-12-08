import type { GanttState } from '../core/types'
import { fillOf, HI_CSS } from './colors'

const W = 720
const PAD = 12
const LABEL_W = 58
const ROW_H = 26
const ROW_GAP = 8
const AXIS_H = 22

/**
 * 甘特图：每行一个进程，横轴为时刻，色块 = 该进程占用 CPU 的区间。
 * 用 SVG 画（不用 DOM 表格），导出 PNG 时可直接被 exportView 序列化。
 */
export function GanttViz({ s }: { s: GanttState }) {
  if (!s.rows.length) return <div className="empty">空甘特图</div>

  const ticks = Math.max(1, s.ticks)
  const hasTitle = !!s.title
  const rowsTop = PAD + (hasTitle ? 16 : 0)
  const plotX = LABEL_W + PAD
  const plotW = W - plotX - PAD
  const unit = plotW / ticks
  const rowsH = s.rows.length * (ROW_H + ROW_GAP) - ROW_GAP
  const H = rowsTop + rowsH + AXIS_H + PAD

  const x = (t: number) => plotX + t * unit
  const y = (i: number) => rowsTop + i * (ROW_H + ROW_GAP)
  const rowIndex = new Map(s.rows.map((r, i) => [r.id, i]))

  // 刻度太密时隔几个标一次，避免数字叠在一起
  const step = ticks <= 12 ? 1 : ticks <= 24 ? 2 : 5
  const axisTicks: number[] = []
  for (let t = 0; t <= ticks; t += step) axisTicks.push(t)
  if (axisTicks[axisTicks.length - 1] !== ticks) axisTicks.push(ticks)

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      height="auto"
      preserveAspectRatio="xMidYMid meet"
      style={{ display: 'block' }}
      role="img"
      aria-label={s.title ?? '进程调度甘特图'}
    >
      {hasTitle && (
        <text x={PAD} y={PAD + 2} fontSize={10.5} fill="var(--fg-dim)">
          {s.title}
        </text>
      )}

      {/* 竖向刻度网格 */}
      {Array.from({ length: ticks + 1 }, (_, t) => (
        <line
          key={`g${t}`}
          x1={x(t)}
          y1={rowsTop}
          x2={x(t)}
          y2={rowsTop + rowsH}
          stroke="var(--line)"
          strokeWidth={1}
          strokeDasharray={t % step === 0 ? undefined : '2 4'}
          opacity={t % step === 0 ? 1 : 0.5}
        />
      ))}

      {/* 行底色与行名 */}
      {s.rows.map((r, i) => {
        const st = s.hi[r.id]
        return (
          <g key={r.id}>
            <rect
              x={plotX}
              y={y(i)}
              width={plotW}
              height={ROW_H}
              rx={5}
              /* 行底色沿用全站的高亮填充约定（fillOf 的不透明混色），不用额外 alpha */
              fill={st ? fillOf(st) : 'var(--bg-2)'}
            />
            <text x={PAD} y={y(i) + ROW_H / 2 + 3.5} fontSize={10.5} fill="var(--fg-2)">
              {r.label}
            </text>
          </g>
        )
      })}

      {/* 占用块 */}
      {s.bars.map((b, k) => {
        const i = rowIndex.get(b.row)
        if (i === undefined) return null
        const bx = x(b.from)
        const bw = Math.max(2, (b.to - b.from) * unit)
        const st = s.hi[b.row]
        return (
          <g key={`b${k}`}>
            <rect
              x={bx}
              y={y(i) + 3}
              width={bw}
              height={ROW_H - 6}
              rx={4}
              fill={st ? HI_CSS[st] : 'var(--bar)'}
              stroke={st ? HI_CSS[st] : 'var(--line-2)'}
              strokeWidth={1}
            />
            {bw >= 17 && (
              <text
                x={bx + bw / 2}
                y={y(i) + ROW_H / 2 + 3.5}
                fontSize={10}
                textAnchor="middle"
                /* 高亮块用饱和色打底，文字统一压深（与按钮主色的做法一致），浅深主题都可读 */
                fill={st ? '#04141d' : 'var(--fg)'}
              >
                {b.label ?? b.row}
              </text>
            )}
          </g>
        )
      })}

      {/* 当前时刻游标 */}
      {s.cur >= 0 && (
        <g>
          <line
            x1={x(Math.min(s.cur, ticks))}
            y1={rowsTop - 4}
            x2={x(Math.min(s.cur, ticks))}
            y2={rowsTop + rowsH + 4}
            stroke="var(--accent)"
            strokeWidth={1.6}
          />
          <text
            x={x(Math.min(s.cur, ticks))}
            y={rowsTop - 7}
            fontSize={9.5}
            textAnchor="middle"
            fill="var(--accent)"
          >
            t={s.cur}
          </text>
        </g>
      )}

      {/* 横轴数字 */}
      {axisTicks.map((t) => (
        <text
          key={`a${t}`}
          x={x(t)}
          y={H - PAD + 5}
          fontSize={9.5}
          textAnchor={t === 0 ? 'start' : t === ticks ? 'end' : 'middle'}
          fill="var(--fg-dim)"
        >
          {t}
        </text>
      ))}
    </svg>
  )
}
