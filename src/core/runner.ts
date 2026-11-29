import { Tracer, type ViewSpec } from './tracer'
import { Timeline } from './timeline'
import type { Event } from './types'
import { buildArray, type InputMode } from '../algos/input'
import type { AlgoDef } from '../algos/types'
import { JavaError } from '../java/parse'

export interface RunAlgoParams {
  def: AlgoDef
  mode: InputMode
  n: number
  seed: number
  customApplied: string
  targetText?: string
  specText?: string
}

export interface TraceStats {
  lineHits: Record<number, number>
  hist: number[]
  histKey: string
  input: { n: number; dup: number; inv: number }
}

export interface AlgoTraceResult {
  tl: Timeline
  specs: ViewSpec[]
  events: Event[]
  finalCounts: Record<string, number>
  truncated: boolean
  n: number
  arr: number[]
  rawArr: number[]
  err: string | null
  inputErr: string | null
  lineFirst: Record<number, number>
  stats: TraceStats
}

/** 计算统计面板所需的扩展指标：代码热度、操作分布直方图、输入摘要 */
export function computeTraceStats(
  events: Event[],
  finalCounts: Record<string, number>,
  arr: number[],
): TraceStats {
  const lineHits: Record<number, number> = {}
  const cntByStep: { step: number; name: string }[] = []
  events.forEach((ev, i) => {
    if (ev.k === 'line') {
      const k = ev.n
      lineHits[k] = (lineHits[k] ?? 0) + 1
    } else if (ev.k === 'cnt') {
      cntByStep.push({ step: i, name: ev.name })
    }
  })
  // 主操作维度：优先「比较」，否则取全量最大维度
  let histKey =
    finalCounts['比较'] !== undefined && finalCounts['比较'] > 0
      ? '比较'
      : Object.keys(finalCounts).sort((a, b) => (finalCounts[b] ?? 0) - (finalCounts[a] ?? 0))[0]
  if (!histKey) histKey = ''
  const hist = new Array(12).fill(0)
  const evTotal = Math.max(1, events.length)
  for (const c of cntByStep) {
    if (c.name === histKey) hist[Math.min(11, Math.floor((c.step / evTotal) * 12))]++
  }
  const dup = arr.length - new Set(arr).size
  let inv = 0
  for (let i = 1; i < arr.length; i++) if (Number(arr[i]) < Number(arr[i - 1])) inv++
  return { lineHits, hist, histKey, input: { n: arr.length, dup, inv } }
}

/** 无头运行单个算法并产出时间轴、事件流、异常状态与统计摘要 */
export function runAlgoTrace({
  def,
  mode,
  n,
  seed,
  customApplied,
  targetText = '',
  specText = '',
}: RunAlgoParams): AlgoTraceResult {
  const maxN = def.maxN ?? Number.POSITIVE_INFINITY
  const rawArr = buildArray(mode, n, seed, customApplied) // 未截断：并排对比用完整输入
  const arr = rawArr.slice(0, maxN)
  const t = new Tracer()

  // 专属输入区解析结果（inputSpec.parse 的 payload）。
  // inputErr 与运行时 err 分离：解析失败只在输入面板温和提示，不弹主画布红卡
  let custom: Record<string, unknown> | undefined
  let inputErr: string | null = null
  if (def.inputSpec) {
    const r = def.inputSpec.parse(specText)
    if (r.ok && Object.keys(r.payload).length) custom = r.payload
    else if (!r.ok) inputErr = r.err
  } else if (def.id === 'custom' && specText.trim()) {
    custom = { stdin: specText }
  }

  let err: string | null = null
  try {
    const tg = targetText.trim() === '' ? undefined : Number(targetText)
    def.run(t, {
      arr,
      target: Number.isFinite(tg as number) ? tg : undefined,
      custom,
    })
  } catch (e) {
    err =
      e instanceof JavaError
        ? `第 ${e.line} 行：${e.message}`
        : e instanceof Error
          ? e.message
          : String(e)
  }

  const lineFirst: Record<number, number> = {}
  t.events.forEach((ev, i) => {
    if (ev.k === 'line' && lineFirst[ev.n] === undefined) lineFirst[ev.n] = i + 1
  })

  return {
    tl: new Timeline(t.specs, t.events),
    specs: t.specs,
    events: t.events,
    finalCounts: t.counts,
    truncated: t.truncated,
    n: arr.length,
    arr,
    rawArr,
    err,
    inputErr,
    lineFirst,
    stats: computeTraceStats(t.events, t.counts, arr),
  }
}
