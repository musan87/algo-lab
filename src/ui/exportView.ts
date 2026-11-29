/**
 * 导出当前可视化舞台的高清 PNG 快照（2x DPR）
 * 支持 SVG 视图（树/图/链表/字符串/坐标系/状态机）与 DOM 视图（数组/矩阵/栈队列）
 */

const HI_VAR_MAP: Record<string, string> = {
  'h-cmp': '--warn',
  'h-swap': '--swap',
  'h-ok': '--ok',
  'h-pivot': '--pivot',
  'h-active': '--accent',
  'h-visit': '--visit',
  'h-path': '--path',
  'h-dim': '--line-2',
  'h-err': '--danger',
}

function resolveCssVars(text: string, styles: CSSStyleDeclaration): string {
  return text.replace(/var\((--[a-zA-Z0-9-]+)(?:\s*,\s*([^)]+))?\)/g, (_m, name, fb) => {
    const val = styles.getPropertyValue(name).trim()
    return val || (fb ? fb.trim() : '#888')
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = (e) => reject(e)
    img.src = src
  })
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
}

function isOpaqueColor(c: string | null | undefined): boolean {
  if (!c) return false
  const s = c.trim()
  return s !== '' && s !== 'transparent' && s !== 'rgba(0, 0, 0, 0)'
}

export async function exportStageSnapshot(
  algoName: string,
  step: number,
  total: number,
  caption: string,
): Promise<string> {
  const vizArea = document.querySelector('.viz-area') as HTMLElement | null
  if (!vizArea) throw new Error('未找到可视化画布')

  const rootStyle = getComputedStyle(document.documentElement)
  const cssVar = (name: string, fb: string) => rootStyle.getPropertyValue(name).trim() || fb

  const bg = cssVar('--bg', '#0a0e13')
  const bg1 = cssVar('--bg-1', '#10171f')
  const bg2 = cssVar('--bg-2', '#161f2a')
  const line = cssVar('--line', '#253241')
  const fg = cssVar('--fg', '#e7eef5')
  const fg2 = cssVar('--fg-2', '#b6c4d3')
  const fgDim = cssVar('--fg-dim', '#7d8fa3')
  const accent = cssVar('--accent', '#38bdf8')
  const barCol = cssVar('--bar', '#37506b')
  const barTop = cssVar('--bar-top', '#4b6b8c')

  const cards = Array.from(vizArea.querySelectorAll('.view-card')) as HTMLElement[]
  const pad = 20
  const headerH = caption ? 64 : 40
  const width = Math.max(760, Math.min(1280, vizArea.clientWidth || 880))

  interface RenderedBlock {
    title: string
    tag: string
    img?: HTMLImageElement
    w: number
    h: number
    textLines?: string[]
  }
  const renderedBlocks: RenderedBlock[] = []

  for (const card of cards) {
    const headEl = card.querySelector('.view-card-head')
    const tagEl = headEl?.querySelector('.tag')
    const tag = tagEl?.textContent?.trim() ?? ''
    let title = ''
    if (headEl) {
      for (const node of Array.from(headEl.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE) title += node.textContent ?? ''
      }
    }
    title = title.trim() || '视图'

    // 1. SVG 视图（树 / 图 / 链表 / 字符串 / 坐标系 / 状态机）
    const svg = card.querySelector('svg') as SVGSVGElement | null
    if (svg) {
      const rect = svg.getBoundingClientRect()
      const vb = svg.viewBox?.baseVal
      const sw = Math.max(320, rect.width || vb?.width || 560)
      const sh = Math.max(180, rect.height || vb?.height || 300)
      const clone = svg.cloneNode(true) as SVGSVGElement
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      clone.setAttribute('width', String(sw))
      clone.setAttribute('height', String(sh))

      const rawXml = new XMLSerializer().serializeToString(clone)
      const resolvedXml = resolveCssVars(rawXml, rootStyle)
      const blob = new Blob([resolvedXml], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      try {
        const img = await loadImage(url)
        renderedBlocks.push({ title, tag, img, w: sw, h: sh })
      } finally {
        URL.revokeObjectURL(url)
      }
      continue
    }

    // 2. Canvas 柱状图（大规模数组 n > 64）
    const domCanvas = card.querySelector('canvas') as HTMLCanvasElement | null
    if (domCanvas) {
      const img = await loadImage(domCanvas.toDataURL('image/png'))
      renderedBlocks.push({
        title,
        tag,
        img,
        w: domCanvas.clientWidth || img.width,
        h: domCanvas.clientHeight || img.height,
      })
      continue
    }

    // 3. DOM 柱状图（数组视图 n <= 64）
    const barsWrap = card.querySelector('.arr-bars') as HTMLElement | null
    const cols = Array.from(card.querySelectorAll('.arr-col')) as HTMLElement[]
    if (barsWrap && cols.length) {
      const cw = width - pad * 4
      const ch = 260
      const c = document.createElement('canvas')
      c.width = cw * 2
      c.height = ch * 2
      const cctx = c.getContext('2d')!
      cctx.scale(2, 2)

      const topReserve = 42 // 预留给指针名 + 柱顶数字
      const botReserve = 20 // 预留给底部下标
      const maxBarH = ch - topReserve - botReserve
      const gap = 3
      const colW = Math.max(2, (cw - gap * Math.max(0, cols.length - 1)) / cols.length)
      const wrapH = Math.max(1, barsWrap.clientHeight - 34)

      cols.forEach((col, i) => {
        const stackEl = col.querySelector('.arr-stack') as HTMLElement | null
        const barEl = col.querySelector('.arr-bar') as HTMLElement | null
        const valEl = col.querySelector('.arr-val') as HTMLElement | null
        const idxEl = col.querySelector('.arr-idx') as HTMLElement | null
        const ptrEl = col.querySelector('.arr-ptr') as HTMLElement | null
        if (!barEl) return

        // 读取百分比柱高，避免按屏幕像素高度硬截断
        let pct = 0.5
        if (stackEl?.style.height && stackEl.style.height.endsWith('%')) {
          pct = Math.max(0.015, Math.min(1, parseFloat(stackEl.style.height) / 100))
        } else {
          pct = Math.max(0.02, Math.min(1, barEl.getBoundingClientRect().height / wrapH))
        }
        const bh = Math.max(3, pct * maxBarH)
        const x = i * (colW + gap)
        const y = topReserve + (maxBarH - bh)

        // 解析高亮颜色
        let hiVar: string | null = null
        for (const cls of Array.from(col.classList)) {
          if (HI_VAR_MAP[cls]) {
            hiVar = HI_VAR_MAP[cls]
            break
          }
        }
        const dimmed = col.classList.contains('dimmed')
        cctx.save()
        if (dimmed) cctx.globalAlpha = 0.25

        if (hiVar) {
          cctx.fillStyle = cssVar(hiVar, accent)
        } else {
          const grad = cctx.createLinearGradient(0, y, 0, y + bh)
          grad.addColorStop(0, barTop)
          grad.addColorStop(1, barCol)
          cctx.fillStyle = grad
        }
        drawRoundedRect(cctx, x, y, colW, bh, 3)
        cctx.fill()

        // 负数柱斜线标识
        if (col.classList.contains('neg') && colW >= 6) {
          cctx.strokeStyle = 'rgba(255,255,255,0.45)'
          cctx.lineWidth = 1
          cctx.beginPath()
          cctx.moveTo(x + 1, y + bh - 1)
          cctx.lineTo(x + colW - 1, y + 1)
          cctx.stroke()
        }

        // 指针标记（如 i, j, 基准）
        if (ptrEl?.textContent) {
          const ptrColor = hiVar ? cssVar(hiVar, accent) : accent
          cctx.fillStyle = ptrColor
          cctx.font = '700 10.5px monospace'
          cctx.textAlign = 'center'
          cctx.fillText(ptrEl.textContent, x + colW / 2, 11)
        }

        // 柱顶数值
        if (valEl?.textContent) {
          cctx.fillStyle = hiVar ? cssVar(hiVar, fg) : fg2
          cctx.font = '11px monospace'
          cctx.textAlign = 'center'
          cctx.fillText(valEl.textContent, x + colW / 2, Math.max(24, y - 5))
        }

        // 底部下标
        if (idxEl?.textContent) {
          cctx.fillStyle = fgDim
          cctx.font = '10px monospace'
          cctx.textAlign = 'center'
          cctx.fillText(idxEl.textContent, x + colW / 2, ch - 5)
        }
        cctx.restore()
      })

      const img = await loadImage(c.toDataURL('image/png'))
      renderedBlocks.push({ title, tag, img, w: cw, h: ch })
      continue
    }

    // 4. 矩阵表格（<table>）：按单元格真实背景与边框绘制网格
    const table = card.querySelector('table') as HTMLTableElement | null
    if (table) {
      const trs = Array.from(table.querySelectorAll('tr'))
      const rowCnt = trs.length
      const colCnt = Math.max(1, ...trs.map((tr) => tr.children.length))
      const cw = width - pad * 4
      const cellW = Math.min(54, Math.max(28, Math.floor((cw - 16) / colCnt)))
      const cellH = 26
      const gap = 3
      const tw = colCnt * (cellW + gap)
      const th = rowCnt * (cellH + gap) + 10
      const c = document.createElement('canvas')
      c.width = Math.max(cw, tw) * 2
      c.height = th * 2
      const cctx = c.getContext('2d')!
      cctx.scale(2, 2)
      const offsetX = Math.max(0, (Math.max(cw, tw) - tw) / 2)

      trs.forEach((tr, r) => {
        Array.from(tr.children).forEach((cell, colIdx) => {
          const el = cell as HTMLElement
          const cs = getComputedStyle(el)
          const x = offsetX + colIdx * (cellW + gap)
          const y = 4 + r * (cellH + gap)
          const isHeader = el.tagName === 'TH'

          if (!isHeader) {
            cctx.fillStyle = isOpaqueColor(cs.backgroundColor) ? cs.backgroundColor : bg2
            drawRoundedRect(cctx, x, y, cellW, cellH, 5)
            cctx.fill()
            cctx.strokeStyle = isOpaqueColor(cs.borderColor) ? cs.borderColor : line
            cctx.lineWidth = 1
            cctx.stroke()
          }

          const txt = el.textContent?.trim() ?? ''
          if (txt) {
            cctx.fillStyle = isHeader ? fgDim : isOpaqueColor(cs.color) ? cs.color : fg
            cctx.font = isHeader ? '10.5px monospace' : '11.5px monospace'
            cctx.textAlign = 'center'
            cctx.textBaseline = 'middle'
            cctx.fillText(txt.slice(0, 7), x + cellW / 2, y + cellH / 2)
          }
        })
      })

      const img = await loadImage(c.toDataURL('image/png'))
      renderedBlocks.push({ title, tag, img, w: Math.max(cw, tw), h: th })
      continue
    }

    // 5. 其它文本/栈队列兜底
    const text = card.textContent?.replace(/\s+/g, ' ').trim().slice(0, 140) ?? ''
    renderedBlocks.push({
      title,
      tag,
      w: width - pad * 4,
      h: 72,
      textLines: [text],
    })
  }

  const totalH =
    pad +
    headerH +
    renderedBlocks.reduce((acc, b) => acc + b.h + 52, 0) +
    pad

  const canvas = document.createElement('canvas')
  const dpr = 2
  canvas.width = width * dpr
  canvas.height = totalH * dpr
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)

  // 背景与页眉
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, totalH)

  ctx.fillStyle = fg
  ctx.font = '600 15px sans-serif'
  ctx.fillText(`AlgoLab · ${algoName}`, pad, pad + 16)

  ctx.fillStyle = fgDim
  ctx.font = '12px monospace'
  ctx.textAlign = 'right'
  ctx.fillText(`step ${step} / ${total}`, width - pad, pad + 16)
  ctx.textAlign = 'left'

  if (caption) {
    ctx.fillStyle = accent
    ctx.font = '12px monospace'
    ctx.fillText(caption.slice(0, 96), pad, pad + 40)
  }

  let curY = pad + headerH
  for (const b of renderedBlocks) {
    const cardW = width - pad * 2
    const cardH = b.h + 40
    ctx.fillStyle = bg1
    ctx.strokeStyle = line
    ctx.lineWidth = 1
    drawRoundedRect(ctx, pad, curY, cardW, cardH, 10)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = fgDim
    ctx.font = '600 11.5px sans-serif'
    ctx.fillText(b.title, pad + 14, curY + 20)

    if (b.tag) {
      ctx.font = '10.5px monospace'
      const tw = ctx.measureText(b.tag).width + 12
      const tx = pad + cardW - 14 - tw
      ctx.fillStyle = bg2
      drawRoundedRect(ctx, tx, curY + 8, tw, 18, 5)
      ctx.fill()
      ctx.fillStyle = fg2
      ctx.textAlign = 'center'
      ctx.fillText(b.tag, tx + tw / 2, curY + 20)
      ctx.textAlign = 'left'
    }

    if (b.img) {
      const maxW = cardW - 24
      const scale = Math.min(1, maxW / b.w)
      const dw = b.w * scale
      const dh = b.h * scale
      ctx.drawImage(b.img, pad + (cardW - dw) / 2, curY + 32, dw, dh)
    } else if (b.textLines) {
      ctx.fillStyle = fg
      ctx.font = '12px monospace'
      b.textLines.slice(0, 14).forEach((ln, i) => {
        ctx.fillText(ln.slice(0, 92), pad + 16, curY + 50 + i * 20)
      })
    }
    curY += cardH + 12
  }

  const fileName = `algolab-${algoName.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}-step${step}.png`
  const link = document.createElement('a')
  link.download = fileName
  link.href = canvas.toDataURL('image/png')
  link.click()
  return fileName
}
