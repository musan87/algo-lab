import type { GEdge, GNode } from '../core/types'
import type { InputSpec } from './types'

/**
 * 专属输入区共享 spec：每个 scale/字符串类算法引用对应实例，
 * parse 把用户文本转成 run payload 的附加字段（通过 input.custom 传入）。
 * 约定：**留空 = 使用内置示例数据**（payload 返回空对象）。
 */

/* ---------------------------------- 图 ---------------------------------- */

/** 结点数上限：超过会让 O(n³) 类算法（Floyd）与 SVG 渲染卡死 */
const MAX_NODES = 30
const MAX_EDGES = 120

/** 结点布局：环形（无向图）/ 二部双列（L 左 R 右）/ DAG 分层（Kahn 最长入链） */
type GLayout = 'circle' | 'bipartite' | 'dag'

function layoutGraph(
  names: string[],
  raw: { from: string; to: string; dir: boolean }[],
  layout: GLayout,
): GNode[] {
  const circle = (): GNode[] => {
    const cx = 200
    const cy = 170
    const R = 135
    return names.map((nm, i) => {
      const ang = (i / names.length) * Math.PI * 2 - Math.PI / 2
      return { id: nm, label: nm, x: Math.round(cx + R * Math.cos(ang)), y: Math.round(cy + R * Math.sin(ang)) }
    })
  }

  // 二部图：左部（L*）一列、右部（R*）一列——恢复教材式的「左右两部」视觉
  if (layout === 'bipartite') {
    const lefts = names.filter((nm) => /^L/.test(nm))
    const rights = names.filter((nm) => /^R/.test(nm))
    if (!lefts.length || !rights.length || lefts.length + rights.length !== names.length) return circle()
    const col = (arr: string[], x: number): GNode[] =>
      arr.map((nm, i) => ({ id: nm, label: nm, x, y: 46 + i * 62 }))
    return [...col(lefts, 90), ...col(rights, 300)]
  }

  // 有向图：Kahn 拓扑分层，从左到右按 layer 分列；有环则分层无意义，退回环形
  if (layout === 'dag') {
    const indeg = new Map<string, number>(names.map((nm) => [nm, 0]))
    const adj = new Map<string, string[]>(names.map((nm) => [nm, []]))
    for (const e of raw) {
      if (!e.dir) continue
      adj.get(e.from)?.push(e.to)
      indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1)
    }
    const layer = new Map<string, number>(names.map((nm) => [nm, 0]))
    const q = names.filter((nm) => (indeg.get(nm) ?? 0) === 0)
    let seen = 0
    for (let h = 0; h < q.length; h++) {
      const u = q[h]
      seen++
      for (const v of adj.get(u) ?? []) {
        layer.set(v, Math.max(layer.get(v) ?? 0, (layer.get(u) ?? 0) + 1))
        const d = (indeg.get(v) ?? 1) - 1
        indeg.set(v, d)
        if (d === 0) q.push(v)
      }
    }
    if (seen !== names.length) return circle()
    const byLayer = new Map<number, string[]>()
    for (const nm of names) {
      const L = layer.get(nm) ?? 0
      byLayer.set(L, [...(byLayer.get(L) ?? []), nm])
    }
    const maxCnt = Math.max(...[...byLayer.values()].map((a) => a.length))
    const out: GNode[] = []
    for (const [L, arr] of [...byLayer.entries()].sort((a, b) => a[0] - b[0])) {
      const y0 = 42 + ((maxCnt - arr.length) * 62) / 2 // 同层竖直居中，避免上重下轻
      arr.forEach((nm, i) =>
        out.push({ id: nm, label: nm, x: 70 + L * 130, y: Math.round(y0 + i * 62) }),
      )
    }
    return out
  }

  return circle()
}

/** 边表 → 布局好的图（结点自动从边收集并按出现序排列） */
function parseGraph(
  text: string,
  dir: boolean,
  weighted: boolean,
  layout: GLayout = 'circle',
): { ok: true; payload: Record<string, unknown> } | { ok: false; err: string } {
  const lines = text.trim().split('\n').filter((l) => l.trim())
  if (!lines.length) return { ok: true, payload: {} } // 留空 = 内置示例
  if (lines.length > MAX_EDGES) return { ok: false, err: `边数超过上限 ${MAX_EDGES} 条，请精简输入` }
  const names: string[] = []
  const raw: { from: string; to: string; w?: number; dir: boolean }[] = []
  for (let i = 0; i < lines.length; i++) {
    const tok = lines[i].trim().split(/[\s,]+/).filter(Boolean)
    if (tok.length < 2)
      return { ok: false, err: `第 ${i + 1} 行「${lines[i]}」格式错误：应为 u v w${weighted ? '（w 必填）' : ''}` }
    const [u, v] = tok
    if (!u || !v) return { ok: false, err: `第 ${i + 1} 行缺少结点名` }
    let w: number | undefined
    if (weighted) {
      if (tok.length < 3) return { ok: false, err: `第 ${i + 1} 行缺权重：带权图每行应为 u v w` }
      w = Number(tok[2])
      if (!Number.isFinite(w)) return { ok: false, err: `第 ${i + 1} 行权重「${tok[2]}」不是数字` }
    } else if (tok.length >= 3) {
      w = Number(tok[2])
      if (!Number.isFinite(w)) return { ok: false, err: `第 ${i + 1} 行权重「${tok[2]}」不是数字` }
    }
    for (const nm of [u, v]) if (!names.includes(nm)) names.push(nm)
    raw.push({ from: u, to: v, w, dir })
  }
  if (names.length > MAX_NODES)
    return { ok: false, err: `结点数 ${names.length} 超过上限 ${MAX_NODES}，请精简输入` }
  const nodes: GNode[] = layoutGraph(names, raw, layout)
  const edges: GEdge[] = raw.map((e) => ({ from: e.from, to: e.to, w: e.w, dir }))
  return { ok: true, payload: { graph: { nodes, edges } } }
}

/** 无向带权图（Dijkstra / Prim / Kruskal / Floyd） */
export const UWDigraphSpec: InputSpec = {
  kind: 'graph',
  hint: '每行一条边「u v w」，w 为权重（必填），无向自动双向连接。留空使用内置示例图。',
  placeholder: 'A B 4\nB C 1\nA C 2\nC D 5\nB D 5',
  parse: (text) => parseGraph(text, false, true),
}

/** 有向带权图（Dijkstra）：允许输入负权，用于演示「贪心提前定型导致算错」的反例 */
export const DijkstraGraphSpec: InputSpec = {
  kind: 'graph',
  hint: '每行一条有向边「u v w」（w 必填）。Dijkstra 要求边权非负；这里允许输入负权，用来观察它为何算错。留空使用内置示例。',
  placeholder: 'A B 1\nA C 2\nC B -5\nB D 1\nC D 4',
  parse: (text) => parseGraph(text, true, true, 'dag'),
}

/** 有向带权图（Bellman-Ford / 关键路径 AOE——请保证无环且只有一个汇点） */
export const DWDigraphSpec: InputSpec = {
  kind: 'graph',
  hint: '每行一条有向边「u v w」（w 必填）。关键路径要求无环；Bellman-Ford 允许负权但要求每行都带权重。无环时自动按拓扑分层从左到右排布。留空使用内置示例。',
  placeholder: 'v1 v2 3\nv1 v3 2\nv2 v4 2\nv3 v4 4\nv4 v5 3\nv4 v6 2\nv5 v6 1',
  parse: (text) => parseGraph(text, true, true, 'dag'),
}

/** 有向无权图（拓扑排序 / Tarjan SCC） */
export const DUDigraphSpec: InputSpec = {
  kind: 'graph',
  hint: '每行一条有向边「u v」。无环时自动按拓扑分层从左到右排布（有环则退回环形布局）。留空使用内置示例。',
  placeholder: 'A B\nB C\nC A\nC D\nD E\nE D\nE F',
  parse: (text) => parseGraph(text, true, false, 'dag'),
}

/** 无向无权图（BFS / DFS / 割点） */
export const UWGraphSpec: InputSpec = {
  kind: 'graph',
  hint: '每行一条边「u v」，无向自动双向连接。留空使用内置示例。',
  placeholder: '1 2\n2 3\n3 4\n3 5\n5 6',
  parse: (text) => parseGraph(text, false, false),
}

/** 无向无权二部图（匈牙利算法：左部 L 开头、右部 R 开头——大小写敏感，与算法侧口径一致） */
export const BipartiteSpec: InputSpec = {
  kind: 'graph',
  hint: '每行一条边「L名 R名」（无向）。左部必须以大写 L 开头（L1…），右部必须以大写 R 开头（R1…），小写 l1/r1 无效。留空使用内置示例。',
  placeholder: 'L1 R1\nL1 R2\nL2 R2\nL3 R3\nL4 R1',
  parse: (text) => {
    const r = parseGraph(text, false, false, 'bipartite')
    if (!r.ok) return r
    if (!r.payload.graph) return r
    // 校验每条边两端分别落在 L*/R*（大小写敏感），且同一侧的点不相连
    const edges = (r.payload.graph as { edges: { from: string; to: string }[] }).edges
    const isL = (nm: string) => /^L/.test(nm)
    for (let i = 0; i < edges.length; i++) {
      const { from, to } = edges[i]
      if (!(isL(from) && !isL(to)) && !(isL(to) && !isL(from)))
        return { ok: false, err: `第 ${i + 1} 行「${from} ${to}」两端必须分属左部（大写 L 开头）与右部（大写 R 开头）` }
    }
    const names = (r.payload.graph as { nodes: { id: string }[] }).nodes.map((n) => n.id)
    const bad = names.find((nm) => !/^[LR]/.test(nm))
    if (bad) return { ok: false, err: `结点「${bad}」命名必须以大写 L（左部）或 R（右部）开头` }
    return r
  },
}

/* ------------------------------- 字符串 ------------------------------- */

/** KMP：双框（文本串 / 模式串） */
export const kmpSpec: InputSpec = {
  kind: 'text',
  hint: '第一行文本串，第二行模式串（只作演示展示，任意字符皆可）。留空使用内置示例。',
  placeholder: 'ababcabcacbab\nabcac',
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    const s = lines[0].trim()
    const p = lines[1]?.trim() ?? ''
    if (!s) return { ok: false, err: '第一行文本串不能为空' }
    if (!p) return { ok: false, err: '第二行模式串不能为空（如要恢复内置示例，清空全部输入）' }
    return { ok: true, payload: { text: s, pat: p } }
  },
}

/** 单字符串（Z 函数 / 字符串哈希 / 括号匹配 / 中缀转后缀） */
export const strSpec = (label: string, placeholder: string): InputSpec => ({
  kind: 'str',
  hint: `${label}。留空使用内置示例。`,
  placeholder,
  parse: (text) => {
    const s = text.trim()
    if (!s) return { ok: true, payload: {} }
    return { ok: true, payload: { str: s } }
  },
})

/** 字符串哈希专属：查询写死 s[2..5]，串长必须 ≥6，超 10 截断 */
export const hashSpec: InputSpec = {
  kind: 'str',
  hint: '输入字符串（长度 6~10，小写字母最佳）。留空使用内置示例。',
  placeholder: 'abcdefgh',
  parse: (text) => {
    const s = text.trim()
    if (!s) return { ok: true, payload: {} }
    if (s.length < 6)
      return { ok: false, err: `串长 ${s.length} < 6：本演示的查询区间写死 s[2..5]，请输入至少 6 个字符` }
    return { ok: true, payload: { str: s.slice(0, 10) } }
  },
}

/* --------------------------------- 词表 --------------------------------- */

export const wordsSpec: InputSpec = {
  kind: 'words',
  hint: '空格或换行分隔的单词（仅小写字母 a-z）。留空使用内置示例。',
  placeholder: 'apple app ape banana band',
  parse: (text) => {
    const words = text.trim().split(/[\s,]+/).filter(Boolean)
    if (!words.length) return { ok: true, payload: {} }
    if (words.some((w) => !/^[a-z]+$/.test(w)))
      return { ok: false, err: '单词只能含小写字母 a-z：' + words.find((w) => !/^[a-z]+$/.test(w)) }
    return { ok: true, payload: { words } }
  },
}

/* --------------------------------- 点集 --------------------------------- */

/** 坐标安全范围：超过会让 PlaneViz 画出海量网格线卡死浏览器 */
const MAX_COORD = 5000
/** 点行 → 指定 payload 键名的点集：numeric=true 编号 P1/P2…，否则 A/B/C…（超 26 个退化 A1/A2…） */
function parsePoints(text: string, minN: number, maxN: number, key: string, idPrefix: string, numeric: boolean) {
  const lines = text.trim().split('\n').filter((l) => l.trim())
  if (!lines.length) return { ok: true, payload: {} } as const
  if (lines.length > maxN) return { ok: false, err: `点数超过上限 ${maxN} 个，请精简输入` } as const
  const pts: { id: string; x: number; y: number }[] = []
  for (let i = 0; i < lines.length; i++) {
    const tok = lines[i].trim().split(/[\s,]+/).filter(Boolean).map(Number)
    if (tok.length < 2 || !Number.isFinite(tok[0]) || !Number.isFinite(tok[1]))
      return { ok: false, err: `第 ${i + 1} 行格式错误：应为 x y` } as const
    if (Math.abs(tok[0]) > MAX_COORD || Math.abs(tok[1]) > MAX_COORD)
      return { ok: false, err: `第 ${i + 1} 行坐标超出 ±${MAX_COORD} 范围` } as const
    const id = numeric
      ? `${idPrefix}${i + 1}`
      : idPrefix + (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26) + 1}`)
    pts.push({ id, x: tok[0], y: tok[1] })
  }
  if (pts.length < minN) return { ok: false, err: `至少需要 ${minN} 个点` } as const
  return { ok: true, payload: { [key]: pts } } as const
}

export const pointsSpec: InputSpec = {
  kind: 'points',
  hint: '每行一个点「x y」（整数，3~30 个，坐标 ±5000 内），结点自动编号 A、B、C…。留空使用内置示例。',
  placeholder: '60 70\n130 190\n190 50\n250 160\n320 80\n380 200\n100 120',
  parse: (text) => parsePoints(text, 3, 30, 'points', '', false),
}

/** 叉积的探测点（线段 AB 固定，探测点判断左右侧与距离） */
export const probesSpec: InputSpec = {
  kind: 'points',
  hint: '每行一个探测点「x y」（2~5 个），自动编号 P1、P2…。线段 AB 固定。留空使用内置示例。',
  placeholder: '150 90\n260 220\n210 145',
  parse: (text) => parsePoints(text, 2, 5, 'probes', 'P', true),
}

/* --------------------------------- 迷宫 --------------------------------- */

export const mazeSpec: InputSpec = {
  kind: 'maze',
  hint: '每行一个 0/1 串（1=墙，0=可走），行数与行长 ≤15 且一致，左上角必须可走，只允许 0/1 字符。留空使用内置示例。',
  placeholder: '001\n011\n000',
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    if (lines.length > 15 || lines[0].trim().length > 15)
      return { ok: false, err: '网格行数与行长不能超过 15' }
    const bad = lines.findIndex((l) => /[^01]/.test(l.trim()))
    if (bad >= 0) return { ok: false, err: `第 ${bad + 1} 行含 0/1 以外的字符` }
    const maze = lines.map((l) => l.trim().split('').map((ch) => (ch === '1' ? 1 : 0)))
    const w = maze[0].length
    if (maze.some((r) => r.length !== w)) return { ok: false, err: '各行长度必须一致' }
    if (maze[0][0] === 1) return { ok: false, err: '左上角起点必须是 0（可走）' }
    return { ok: true, payload: { maze } }
  },
}

/* --------------------- 标量参数元组（单行若干整数） --------------------- */

/**
 * 一行 n 个有界整数（如 GCD 的 `1071 462`、快速幂的 `3 13 10007`）。
 * parse → `{ args: number[] }`，顺序与 labels 一致。
 */
export const tupleSpec = (
  labels: string[],
  placeholder: string,
  each?: [number, number][],
): InputSpec => ({
  kind: 'tuple',
  hint:
    `一行输入 ${labels.length} 个整数，依次是 ${labels.join(' / ')}` +
    (each ? `（取值 ${labels.map((l, i) => `${l}∈[${each[i][0]},${each[i][1]}]`).join('，')}）` : '') +
    '。留空使用内置示例。',
  placeholder,
  parse: (text) => {
    const s = text.trim()
    if (!s) return { ok: true, payload: {} }
    const nums = s.split(/[\s,]+/).filter(Boolean).map(Number)
    if (nums.length !== labels.length)
      return { ok: false, err: `需要 ${labels.length} 个数（${labels.join(' ')}），当前给了 ${nums.length} 个` }
    if (nums.some((x) => !Number.isInteger(x))) return { ok: false, err: '只接受整数' }
    if (each) {
      for (let i = 0; i < nums.length; i++) {
        const [lo, hi] = each[i]
        if (nums[i] < lo || nums[i] > hi)
          return { ok: false, err: `${labels[i]} = ${nums[i]} 超出范围 [${lo}, ${hi}]` }
      }
    }
    return { ok: true, payload: { args: nums } }
  },
})

/* --------------------------- 物品表（背包类） --------------------------- */

/** 首行容量 W，其后每行「w v」→ `{ cap, items: {w,v}[] }` */
export const itemsSpec = (
  hint: string,
  placeholder: string,
  opts: { maxW: number; maxItems: number },
): InputSpec => ({
  kind: 'table',
  hint,
  placeholder,
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    const head = lines[0].trim().split(/[\s,]+/).filter(Boolean)
    if (head.length > 1)
      return { ok: false, err: '首行只能填背包容量 W 一个数（物品请从第二行开始，每行「w v」）' }
    const cap = Number(head[0])
    if (!Number.isInteger(cap) || cap < 1 || cap > opts.maxW)
      return { ok: false, err: `首行容量必须是 1~${opts.maxW} 的整数` }
    const items: { w: number; v: number }[] = []
    for (let i = 1; i < lines.length; i++) {
      const tok = lines[i].trim().split(/[\s,]+/).filter(Boolean).map(Number)
      if (tok.length !== 2 || tok.some((x) => !Number.isInteger(x)))
        return { ok: false, err: `第 ${i + 1} 行应为「w v」两个整数` }
      if (tok[0] < 1 || tok[1] < 0) return { ok: false, err: `第 ${i + 1} 行：重量需 ≥1、价值需 ≥0` }
      items.push({ w: tok[0], v: tok[1] })
    }
    if (!items.length) return { ok: false, err: '至少要有 1 件物品' }
    if (items.length > opts.maxItems) return { ok: false, err: `物品数上限 ${opts.maxItems} 件` }
    return { ok: true, payload: { cap, items } }
  },
})

/** 找零：首行面额、次行金额 → `{ coins: number[]; amount: number }` */
export const coinsSpec: InputSpec = {
  kind: 'table',
  hint: '第一行填若干面额（空格分隔，正整数），第二行填要凑的金额。留空使用内置示例。',
  placeholder: '11 5 1\n15',
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    const coins = lines[0].trim().split(/[\s,]+/).filter(Boolean).map(Number)
    if (!coins.length) return { ok: false, err: '第一行至少要有 1 个面额（纯逗号/空白无效）' }
    if (coins.length > 6) return { ok: false, err: '面额最多 6 种（金额表列宽有限）' }
    if (coins.some((c) => !Number.isInteger(c) || c < 1 || c > 50))
      return { ok: false, err: '面额必须是 1~50 的整数' }
    const amtTok = (lines[1] ?? '').trim().split(/[\s,]+/).filter(Boolean)
    if (amtTok.length > 1)
      return { ok: false, err: '第二行只填一个金额（面额请写在第一行）' }
    const amount = Number(amtTok[0])
    if (!Number.isInteger(amount) || amount < 1 || amount > 60)
      return { ok: false, err: '第二行金额必须是 1~60 的整数' }
    return { ok: true, payload: { coins, amount } }
  },
}

/** 区间表：每行「l r」→ `{ intervals: [l,r][] }` */
export const intervalsSpec: InputSpec = {
  kind: 'table',
  hint: '每行一个闭区间「l r」（l ≤ r，整数），按开始时间排不排序都行。留空使用内置示例。',
  placeholder: '1 4\n3 5\n0 6\n5 7\n3 9\n5 9\n6 10\n8 11\n8 12\n2 14\n12 16',
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    if (lines.length > 12) return { ok: false, err: '区间数上限 12 个' }
    const intervals: [number, number][] = []
    for (let i = 0; i < lines.length; i++) {
      const tok = lines[i].trim().split(/[\s,]+/).filter(Boolean).map(Number)
      if (tok.length !== 2 || tok.some((x) => !Number.isInteger(x)))
        return { ok: false, err: `第 ${i + 1} 行应为「l r」两个整数` }
      if (tok[0] > tok[1]) return { ok: false, err: `第 ${i + 1} 行 l > r，区间不合法` }
      intervals.push([tok[0], tok[1]])
    }
    return { ok: true, payload: { intervals } }
  },
}

/* ------------------------- 进程表（操作系统调度） ------------------------- */
export interface ProcInput {
  id: string
  arrive: number
  burst: number
  prio: number
}

/**
 * 进程表：每行「到达 运行 [优先级]」，可选首行「q 2」指定时间片。
 * parse → `{ procs, quantum }`（quantum = 0 表示用算法默认时间片）。
 */
export const processSpec: InputSpec = {
  kind: 'table',
  hint: '每行一个进程「到达 运行 [优先级]」，可在首行写「q 2」指定时间片。最多 8 个进程：到达 0~20、运行 1~9、优先级 1~9（数字越小越优先）。留空使用内置示例。',
  placeholder: 'q 2\n0 5 3\n1 3 1\n2 1 2\n4 4 4',
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    let quantum = 0
    let start = 0
    const qm = lines[0].trim().match(/^q\s*=?\s*(\d+)$/i)
    if (qm) {
      quantum = Number(qm[1])
      start = 1
      if (quantum < 1 || quantum > 8) return { ok: false, err: '时间片需在 1~8 之间' }
    }
    const procs: ProcInput[] = []
    for (let i = start; i < lines.length; i++) {
      const tok = lines[i].trim().split(/[\s,]+/).filter(Boolean).map(Number)
      if (tok.length < 2 || tok.length > 3 || tok.some((x) => !Number.isInteger(x)))
        return { ok: false, err: `第 ${i + 1} 行应为「到达 运行 [优先级]」两到三个整数` }
      const [arrive, burst, prio = 5] = tok
      if (arrive < 0 || arrive > 20) return { ok: false, err: `第 ${i + 1} 行到达时间需在 0~20` }
      if (burst < 1 || burst > 9) return { ok: false, err: `第 ${i + 1} 行运行时间需在 1~9` }
      if (prio < 1 || prio > 9) return { ok: false, err: `第 ${i + 1} 行优先级需在 1~9` }
      procs.push({ id: `P${procs.length + 1}`, arrive, burst, prio })
      // 上限在循环内短路，超大粘贴文本不必先收完再报错
      if (procs.length > 8) return { ok: false, err: '进程数上限 8 个（已超出）' }
    }
    if (!procs.length) return { ok: false, err: '至少要有 1 个进程' }
    return { ok: true, payload: { procs, quantum } }
  },
}

/* ------------------------- 磁盘请求（寻道调度） ------------------------- */

export interface DiskInput {
  head: number
  dir: 'L' | 'R'
  tracks: number[]
}

/**
 * 磁盘调度输入：首行「起始磁道 [方向 L/R]」，磁道号可接在首行后面，也可从第二行起填。
 * parse → `{ head, dir, tracks }`。
 */
export const diskSpec: InputSpec = {
  kind: 'table',
  hint: '首行写「起始磁道 [方向 L/R]」，磁道号可接在首行后面或从第二行起填（换行 / 空格分隔）。方向只影响 SCAN / C-SCAN / LOOK / C-LOOK，缺省 R。磁道 0~199，请求最多 12 个。留空使用内置示例。',
  placeholder: '53 R\n98 183 37 122 14 124 65 67',
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    const headTok = lines[0].trim().split(/[\s,]+/).filter(Boolean)
    const head = Number(headTok[0])
    if (!Number.isInteger(head) || head < 0 || head > 199)
      return { ok: false, err: '首行第 1 个数是起始磁道，必须是 0~199 的整数' }
    const rawDir = (headTok[1] ?? 'R').toUpperCase()
    if (rawDir !== 'L' && rawDir !== 'R')
      return { ok: false, err: `首行方向只能写 L 或 R（当前「${headTok[1]}」）` }
    const tracks: number[] = []
    // 上限在循环内短路：粘贴超大文本时不必先收完所有 token 再报错
    const push = (tok: string, lineNo: number): string | null => {
      const v = Number(tok)
      if (!Number.isInteger(v) || v < 0 || v > 199)
        return `第 ${lineNo} 行的「${tok}」不是 0~199 的磁道号`
      tracks.push(v)
      if (tracks.length > 12) return `请求数上限 12 个（已超出）`
      return null
    }
    // 首行方向之后的 token 也当作磁道号（不能静默丢弃）
    for (const tok of headTok.slice(2)) {
      const err = push(tok, 1)
      if (err) return { ok: false, err }
    }
    for (let i = 1; i < lines.length; i++) {
      for (const tok of lines[i].trim().split(/[\s,]+/).filter(Boolean)) {
        const err = push(tok, i + 1)
        if (err) return { ok: false, err }
      }
    }
    if (!tracks.length)
      return { ok: false, err: '至少要有 1 个磁道请求（接在首行方向后，或从第二行起填）' }
    return { ok: true, payload: { head, dir: rawDir, tracks } }
  },
}

/** 数字矩阵：每行空格分隔 → `{ matrix: number[][] }` */
export const matrixSpec = (
  hint: string,
  placeholder: string,
  opts: { maxR: number; maxC: number; min?: number; max?: number; minC?: number; square?: boolean },
): InputSpec => ({
  kind: 'table',
  hint,
  placeholder,
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    if (lines.length > opts.maxR) return { ok: false, err: `行数上限 ${opts.maxR}` }
    const matrix: number[][] = []
    for (let i = 0; i < lines.length; i++) {
      const row = lines[i].trim().split(/[\s,]+/).filter(Boolean).map(Number)
      // 纯逗号/空白行过滤后是空数组：继续走下去 dp[0][-1] 会读到 undefined（gridPath 反例 ",,"）
      if (!row.length) return { ok: false, err: `第 ${i + 1} 行是空行（只有逗号或空白）` }
      if (row.length > opts.maxC) return { ok: false, err: `第 ${i + 1} 行列数超过上限 ${opts.maxC}` }
      if (row.some((x) => !Number.isInteger(x)))
        return { ok: false, err: `第 ${i + 1} 行含非整数` }
      if (opts.min !== undefined && row.some((x) => x < opts.min!))
        return { ok: false, err: `第 ${i + 1} 行有小于 ${opts.min} 的数` }
      if (opts.max !== undefined && row.some((x) => x > opts.max!))
        return { ok: false, err: `第 ${i + 1} 行有大于 ${opts.max} 的数` }
      matrix.push(row)
    }
    const w = matrix[0].length
    if (matrix.some((r) => r.length !== w)) return { ok: false, err: '各行长度必须一致' }
    // 形状校验必须在 parse 层：放到 run 里回退内置示例会让面板亮绿勾、日志却偷偷换数据（自相矛盾）
    if (opts.minC !== undefined && w < opts.minC)
      return { ok: false, err: `每行至少要 ${opts.minC} 个数（当前 ${w} 个）` }
    if (opts.square && matrix.length !== w)
      return { ok: false, err: `必须是方阵：当前 ${matrix.length} 行 × ${w} 列` }
    return { ok: true, payload: { matrix } }
  },
})

/* ------------------------- 二叉树（层序 + # 空位） ------------------------- */

/** 层序输入二叉树 → `{ tree: (number|null)[] }`（按完全二叉树的下标顺序，`#` = 空位） */
export const treeSpec: InputSpec = {
  kind: 'tree',
  hint: '层序输入二叉树：空格或逗号分隔的整数，`#` 表示空位（如 `50 30 70 20 40 60 80`）。最多 5 层 31 个位置。留空使用内置示例。',
  placeholder: '50 30 70 20 40 60 80 # # 35 # 65',
  parse: (text) => {
    const tok = text.trim().split(/[\s,]+/).filter(Boolean)
    if (!tok.length) return { ok: true, payload: {} }
    if (tok.length > 31) return { ok: false, err: '结点位置数上限 31（5 层满二叉树）' }
    const tree: (number | null)[] = []
    for (let i = 0; i < tok.length; i++) {
      if (tok[i] === '#') {
        tree.push(null)
        continue
      }
      const v = Number(tok[i])
      if (!Number.isInteger(v)) return { ok: false, err: `第 ${i + 1} 个值「${tok[i]}」不是整数（空位请写 #）` }
      if (Math.abs(v) > 999) return { ok: false, err: `结点值 ${v} 超出 ±999` }
      tree.push(v)
    }
    if (tree[0] === null || tree[0] === undefined) return { ok: false, err: '根结点不能是空位 #' }
    // 非空结点的父必须存在（否则该结点根本挂不上去）
    for (let i = 1; i < tree.length; i++) {
      if (tree[i] === null) continue
      const p = Math.floor((i - 1) / 2)
      if (tree[p] === null) return { ok: false, err: `第 ${i + 1} 个值的父结点是空位，它挂不上树` }
    }
    return { ok: true, payload: { tree } }
  },
}

/* ------------------------- 操作指令流（逐行一指令） ------------------------- */

/** 每行一条指令（token 由算法自己解释）→ `{ ops: string[][] }` */
export const opsSpec = (hint: string, placeholder: string, maxLines = 60): InputSpec => ({
  kind: 'ops',
  hint,
  placeholder,
  parse: (text) => {
    const lines = text.trim().split('\n').filter((l) => l.trim())
    if (!lines.length) return { ok: true, payload: {} }
    if (lines.length > maxLines) return { ok: false, err: `指令行数上限 ${maxLines} 条` }
    return { ok: true, payload: { ops: lines.map((l) => l.trim().split(/[\s,]+/).filter(Boolean)) } }
  },
})
