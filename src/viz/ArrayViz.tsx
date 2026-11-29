import { useEffect, useRef, useState } from 'react'
import type { ArrayState, HiState } from '../core/types'

const HI_CLASS: Record<HiState, string> = {
  cmp: 'h-cmp',
  swap: 'h-swap',
  ok: 'h-ok',
  pivot: 'h-pivot',
  active: 'h-active',
  visit: 'h-visit',
  path: 'h-path',
  dim: 'h-dim',
  err: 'h-err',
}

const HI_VAR: Record<HiState, string> = {
  cmp: '--warn',
  swap: '--swap',
  ok: '--ok',
  pivot: '--pivot',
  active: '--accent',
  visit: '--visit',
  path: '--path',
  dim: '--line-2',
  err: '--danger',
}

const DOM_LIMIT = 64

export function ArrayViz({ s }: { s: ArrayState }) {
  const n = s.values.length
  if (n === 0) return <div className="empty">空数组</div>
  if (n <= DOM_LIMIT) return <DomBars s={s} />
  return <CanvasBars s={s} />
}

/* --------------------------- DOM 渲染（小规模，可读性优先） -------------------------- */

function DomBars({ s }: { s: ArrayState }) {
  const n = s.values.length
  const max = Math.max(1, s.max || 1)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const [wrapW, setWrapW] = useState(0)
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setWrapW(el.clientWidth))
    ro.observe(el)
    setWrapW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  // 每根柱子不足 16px 时隐藏数值，避免标签互相压字
  const showText = n <= 40 && (wrapW === 0 || wrapW / n >= 16)
  const ptrAt = new Map<number, string[]>()
  for (const [name, at] of Object.entries(s.ptr)) {
    if (at === null || at === undefined) continue
    const i = Number(at)
    if (!Number.isFinite(i)) continue
    const arr = ptrAt.get(i) ?? []
    arr.push(name)
    ptrAt.set(i, arr)
  }
  const inRange = (i: number) => !s.range || (i >= s.range[0] && i <= s.range[1])

  return (
    <div className="arr-bars" ref={wrapRef}>
      {s.values.map((v, i) => {
        const st = s.hi[String(i)]
        const num = Number(v)
        // 负数和 '∞' 都要有可读的高度：以前负数被钳到 1.5px、'∞' 算出 NaN%，柱高全废
        const h = Number.isFinite(num) ? (Math.abs(num) / max) * 100 : 100
        const ptrs = ptrAt.get(i)
        return (
          <div
            key={i}
            className={[
              'arr-col',
              st ? 'hi' : '',
              st ? HI_CLASS[st] : '',
              inRange(i) ? '' : 'dimmed',
              Number.isFinite(num) && num < 0 ? 'neg' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {ptrs && <div className="arr-ptr">{ptrs.join(',')}</div>}
            <div className="arr-stack" style={{ height: `${Math.max(1.5, h)}%` }}>
              {showText && <div className="arr-val">{v}</div>}
              <div className="arr-bar" />
            </div>
            {s.showIndex && showText && <div className="arr-idx">{i}</div>}
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------- Canvas 渲染（大规模，性能优先） ------------------------- */

function CanvasBars({ s }: { s: ArrayState }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const [, bump] = useState(0)

  useEffect(() => {
    const on = () => bump((x) => x + 1)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const wrap = cv.parentElement
    if (!wrap) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const W = wrap.clientWidth
    const card = cv.closest('.view-card') as HTMLElement | null
    const H = Math.max(220, (card?.clientHeight ?? 340) - 46)
    cv.width = W * dpr
    cv.height = H * dpr
    cv.style.width = `${W}px`
    cv.style.height = `${H}px`
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    const cs = getComputedStyle(document.documentElement)
    const col = (v: string) => {
      const raw = v.startsWith('--') ? cs.getPropertyValue(v).trim() : v
      return raw || '#888'
    }

    const n = s.values.length
    const max = Math.max(1, s.max || 1)
    const pad = 4
    const bw = (W - pad * 2) / n
    const base = H - 6

    for (let i = 0; i < n; i++) {
      const st = s.hi[String(i)]
      const num = Number(s.values[i])
      // 与 DomBars 同口径：负数按绝对值画、'∞' 取满高（以前负数与 ∞ 都塌成 1px）
      const h = Number.isFinite(num) ? Math.max(1, (Math.abs(num) / max) * (H - 20)) : H - 20
      const neg = Number.isFinite(num) && num < 0
      const x = pad + i * bw
      let color = col('--bar')
      if (st) color = col(HI_VAR[st])
      if (s.range && (i < s.range[0] || i > s.range[1])) {
        ctx.globalAlpha = 0.28
      } else {
        ctx.globalAlpha = 1
      }
      ctx.fillStyle = color
      ctx.fillRect(x, base - h, Math.max(1, bw - (bw > 3 ? 1 : 0)), h)
      if (neg && bw > 5) {
        // 画布模式没有 ::after，用一条对角斜线提示「这是负数」
        ctx.strokeStyle = 'rgb(255 255 255 / 55%)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x + 1, base - 1)
        ctx.lineTo(x + bw - 2, base - h + 1)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }

    // 指针标记
    let slot = 0
    for (const [name, at] of Object.entries(s.ptr)) {
      if (at === null || at === undefined) continue
      const i = Number(at)
      const label = `${name}=${i}`
      const x = pad + i * bw + bw / 2
      const y = 12 + slot * 13
      ctx.fillStyle = col('--accent')
      ctx.font = '600 10.5px ui-monospace, monospace'
      ctx.textAlign = 'center'
      ctx.fillText(label, x, y)
      ctx.beginPath()
      ctx.moveTo(x, y + 2)
      ctx.lineTo(x - 3, y + 7)
      ctx.lineTo(x + 3, y + 7)
      ctx.closePath()
      ctx.fill()
      slot++
    }

    ctx.fillStyle = col('--fg-dim')
    ctx.font = '10px ui-monospace, monospace'
    ctx.textAlign = 'left'
    ctx.fillText(`n=${n}`, pad, H - 1)
  })

  return (
    <div className="arr-wrap">
      <canvas ref={ref} />
    </div>
  )
}
