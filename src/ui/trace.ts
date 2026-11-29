import type { Event } from '../core/types'

/** 日志明细档位：1 精简 / 2 标准 / 3 详细 */
export type TraceLevel = 1 | 2 | 3

export type TraceKind = 'vars' | 'in' | 'out' | 'print' | 'line' | 'data'

export interface TraceRow {
  /** 展示用连续编号（1 基） */
  n: number
  /**
   * 时间轴步数（1 基），即「该事件生效后的位置」，**不是** events 的 0 基下标。
   * 必须与 Timeline.at(step) 对齐：at(step) 应用 events[0..step-1]，
   * 故 events[i] 生效对应 step = i + 1。若误存 0 基下标会差一步，
   * 点击后看到的是前一帧（vars 悬挂子行消失、print 尚未出现）。
   */
  ev: number
  /** 源代码行号，0 表示该行不隶属具体代码行 */
  line: number
  /** 调用深度（0 基，保留真实值；缩进在渲染层封顶） */
  depth: number
  kind: TraceKind
  /** 主文本：源码片段 / 调用帧 / 输出内容 / 数据变化描述 */
  text: string
  /** 变量摘要（已格式化为 a=1 b=x） */
  vars: string
  /** 本行所属档位 */
  lvl: TraceLevel
}

/** 缩进封顶层数：超过后不再左移，避免深递归把行宽吃光 */
export const INDENT_CAP = 6
/** 固定行高：虚拟滚动依赖它做位置推算，改样式时必须同步 */
export const TRACE_ROW_H = 22

/** 高亮语义中文名（内置算法的过程信息主要来自 hi 事件） */
const HI_ZH: Record<string, string> = {
  cmp: '比较',
  swap: '写入',
  ok: '就位',
  pivot: '基准',
  active: '当前',
  visit: '已访问',
  path: '解路径',
  dim: '排除',
  err: '冲突',
}

function codeOf(src: string[] | null, line: number): string {
  if (!src || line < 1 || line > src.length) return ''
  return (src[line - 1] ?? '').trim()
}

/**
 * 把事件流投影成可读的执行日志。
 *
 * 必须顺序扫描并累积状态：`vars` 事件本身不携带栈帧，递归深度只能从最近的
 * `call` 事件推断，因此不能对事件做简单 map。
 *
 * 计数器（cnt）不生成行 —— 逐条显示「比较 +1」会把日志稀释成计数流水账，
 * 且「统计」面板已实时呈现该信息；改由调用方在工具条聚合展示。
 */
export function buildTrace(events: Event[], src: string[] | null, isCustom = false): TraceRow[] {
  const rows: TraceRow[] = []
  let curLine = 0
  let stackLen = 0
  let prevStackLen = 0
  /** 上一次的栈帧快照：出栈时被弹出的帧只能从这里取（新栈已不含它） */
  let prevStack: string[] = []
  let seq = 0

  const add = (r: Omit<TraceRow, 'n'>) => {
    seq += 1
    rows.push({ ...r, n: seq })
  }

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i]
    switch (ev.k) {
      case 'line': {
        curLine = ev.n
        // 内置算法没有源码行：这类行只会在「详细」档刷出一片空白，故不生成
        if (!src) break
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'line',
          text: codeOf(src, curLine),
          vars: '',
          lvl: 3,
        })
        break
      }
      case 'call': {
        const d = ev.stack.length
        if (d !== prevStackLen) {
          const entering = d > prevStackLen
          const frame = entering
            ? (ev.stack[d - 1] ?? '')
            : (prevStack[prevStack.length - 1] ?? '')
          add({
            ev: i + 1,
            line: curLine,
            // 入栈落到自身层，出栈回落到父层，视觉上形成闭合
            depth: entering ? Math.max(0, d - 1) : Math.max(0, d),
            kind: entering ? 'in' : 'out',
            text: frame,
            vars: `depth=${d}`,
            lvl: 2,
          })
          prevStackLen = d
        }
        prevStack = ev.stack
        stackLen = d
        break
      }
      case 'vars': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'vars',
          text: codeOf(src, curLine),
          vars: Object.keys(ev.m)
            .map((k) => `${k}=${ev.m[k]}`)
            .join('  '),
          lvl: 1,
        })
        break
      }
      case 'out': {
        add({ ev: i + 1, line: 0, depth: 0, kind: 'print', text: ev.text, vars: '', lvl: 1 })
        break
      }
      case 'hi': {
        // 自定义代码的过程由 vars / swap / setv 承载，hi 只反映「当前读的是哪个下标」，
        // 全量记录会与 vars 行重复；内置算法没有逐语句快照，hi 才是它的主要过程信息源
        if (isCustom) break
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `标记 [${ev.ids.join(', ')}] 为${HI_ZH[ev.st] ?? ev.st}`,
          vars: '',
          lvl: 2,
        })
        break
      }
      /* —— 以下为数据结构变化：仅「详细」档可见，内置算法的主要信息源 —— */
      case 'swap': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `交换 [${ev.i}] 与 [${ev.j}]`,
          vars: `${ev.v}`,
          lvl: 3,
        })
        break
      }
      case 'setv': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `写入 [${ev.i}] = ${ev.val}`,
          vars: `${ev.v}`,
          lvl: 3,
        })
        break
      }
      case 'push': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `入栈 ${ev.val}`,
          vars: `${ev.v}`,
          lvl: 3,
        })
        break
      }
      case 'pop': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: ev.end === false ? '出队' : '出栈',
          vars: `${ev.v}`,
          lvl: 3,
        })
        break
      }
      case 'cell': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `单元格 (${ev.r}, ${ev.c})${ev.val === undefined ? '' : ` = ${ev.val}`}`,
          vars: `${ev.v}`,
          lvl: 3,
        })
        break
      }
      /* —— 图：节点 / 边的高亮与标签（内置图算法的主要过程信息） —— */
      case 'nst': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `标记 [${ev.ids.join(', ')}] 为${HI_ZH[ev.st] ?? ev.st}`,
          vars: '',
          lvl: 2,
        })
        break
      }
      case 'est': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `边 ${ev.from}→${ev.to} 标记为${HI_ZH[ev.st] ?? ev.st}`,
          vars: '',
          lvl: 2,
        })
        break
      }
      case 'nlab': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `${ev.id} 标签 = ${ev.text}`,
          vars: '',
          lvl: 3,
        })
        break
      }
      case 'elab': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `边 ${ev.from}→${ev.to} 标签 = ${ev.text}`,
          vars: '',
          lvl: 3,
        })
        break
      }
      /* —— 树 / 链表 —— */
      case 'node': {
        const detail =
          ev.val !== undefined ? `值 ${ev.val}` : ev.tag !== undefined ? `标签 ${ev.tag}` : '结构更新'
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `节点 ${ev.id}：${detail}`,
          vars: '',
          lvl: 3,
        })
        break
      }
      case 'root': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `根节点 = ${ev.id ?? '空'}`,
          vars: '',
          lvl: 2,
        })
        break
      }
      case 'head': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `头指针 = ${ev.id ?? '空'}`,
          vars: '',
          lvl: 2,
        })
        break
      }
      /* —— 字符串 —— */
      case 'scell': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `第 ${ev.row} 行 [${ev.col}] = ${ev.val}`,
          vars: '',
          lvl: 3,
        })
        break
      }
      /* —— 状态机 —— */
      case 'cur': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `当前状态 → ${ev.id ?? '空'}`,
          vars: '',
          lvl: 2,
        })
        break
      }
      case 'hist': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `状态转移：${ev.text}`,
          vars: '',
          lvl: 2,
        })
        break
      }
      /* —— 几何 —— */
      case 'seg': {
        add({
          ev: i + 1,
          line: curLine,
          depth: Math.max(0, stackLen - 1),
          kind: 'data',
          text: `线段 ${ev.a}—${ev.b}${ev.st ? `（${HI_ZH[ev.st] ?? ev.st}）` : ''}`,
          vars: '',
          lvl: 3,
        })
        break
      }
      default:
        break
    }
  }

  return rows
}

/** 按档位过滤；行号保持连续（过滤后重新编号，避免编号跳跃） */
export function filterTrace(rows: TraceRow[], level: TraceLevel): TraceRow[] {
  const out: TraceRow[] = []
  for (const r of rows) {
    if (r.lvl <= level) out.push({ ...r, n: out.length + 1 })
  }
  return out
}

/** 把日志导出为纯文本（复制用），保持缩进与列对齐 */
export function traceToText(rows: TraceRow[]): string {
  return rows
    .map((r) => {
      const seq = String(r.n).padStart(4, ' ')
      const ln = (r.line ? `L${r.line}` : '').padEnd(5, ' ')
      const indent = '  '.repeat(Math.min(INDENT_CAP, r.depth))
      const head =
        r.kind === 'in'
          ? `IN  ${r.text}`
          : r.kind === 'out'
            ? `OUT ${r.text}`
            : r.kind === 'print'
              ? `>>  ${r.text}`
              : r.text
      const body = `${indent}${head}`
      return r.vars ? `${seq} ${ln} ${body.padEnd(56, ' ')} ${r.vars}` : `${seq} ${ln} ${body}`
    })
    .join('\n')
}
