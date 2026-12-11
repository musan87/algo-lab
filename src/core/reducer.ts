import type { Bundle, Event, MetaState, VizState } from './types'
import type { ViewSpec } from './tracer'
import { cellKey } from './types'

export function initBundle(specs: ViewSpec[]): Bundle {
  const views: Record<string, VizState> = {}
  for (const s of specs) {
    switch (s.kind) {
      case 'array':
        views[s.id] = {
          kind: 'array',
          values: s.values.slice(),
          hi: {},
          ptr: {},
          range: null,
          max:
            s.max ??
            Math.max(1, ...s.values.map((x) => (typeof x === 'number' ? Math.abs(x) : 0))),
          showIndex: s.showIndex ?? true,
        }
        break
      case 'tree':
        views[s.id] = { kind: 'tree', nodes: {}, root: null, hi: {}, ptr: {}, threads: [] }
        break
      case 'linked':
        views[s.id] = { kind: 'linked', nodes: {}, head: null, hi: {}, ptr: {} }
        break
      case 'graph':
        views[s.id] = {
          kind: 'graph',
          nodes: s.nodes.map((n) => ({ ...n })),
          edges: s.edges.map((e) => ({ ...e })),
          nst: {},
          est: {},
          ptr: {},
          nlab: {},
          elab: {},
        }
        break
      case 'matrix': {
        const cells: (string | number | null)[][] = []
        for (let r = 0; r < s.rows; r++) {
          const row: (string | number | null)[] = []
          for (let c = 0; c < s.cols; c++) row.push(s.values?.[r]?.[c] ?? s.fill ?? null)
          cells.push(row)
        }
        views[s.id] = {
          kind: 'matrix',
          cells,
          rowLabels: s.rowLabels ?? Array.from({ length: s.rows }, (_, i) => String(i)),
          colLabels: s.colLabels ?? Array.from({ length: s.cols }, (_, i) => String(i)),
          title: s.title,
          hi: {},
        }
        break
      }
      case 'sq':
        views[s.id] = { kind: 'sq', type: s.type, items: [], hi: {}, title: s.title }
        break
      case 'fsm':
        views[s.id] = {
          kind: 'fsm',
          nodes: s.nodes.map((n) => ({ ...n })),
          edges: s.edges.map((e) => ({ ...e })),
          cur: null,
          hi: {},
          est: {},
          hist: [],
        }
        break
      case 'plane':
        views[s.id] = {
          kind: 'plane',
          points: s.points.map((p) => ({ ...p })),
          hi: {},
          ptr: {},
          segs: [],
          poly: [],
          lbl: {},
          unit: s.unit ?? 50,
        }
        break
      case 'str':
        views[s.id] = {
          kind: 'str',
          rows: s.rows.map((r) => ({ label: r.label, cells: r.cells.slice(), offset: 0 })),
          hi: {},
          ptr: {},
        }
        break
      case 'gantt':
        views[s.id] = {
          kind: 'gantt',
          rows: s.rows.map((r) => ({ ...r })),
          ticks: Math.max(1, s.ticks ?? 1),
          cur: -1,
          bars: [],
          hi: {},
          title: s.title,
        }
        break
      case 'seek':
        views[s.id] = {
          kind: 'seek',
          maxTrack: s.maxTrack,
          verts: [],
          total: Math.max(0, s.count ?? 0),
          cur: -1,
          title: s.title,
        }
        break
    }
  }
  return {
    views,
    meta: {
      line: 0,
      counts: {},
      out: [],
      quiz: null,
      touched: [],
      vars: {},
      varsLine: 0,
      varsChanged: [],
      callStack: [],
    },
  }
}

const MAX_OUT = 400

function pushOut(meta: MetaState, text: string) {
  meta.out.push(text)
  if (meta.out.length > MAX_OUT) meta.out.splice(0, meta.out.length - MAX_OUT)
}

/** 原地推进一个事件（state 必须是自己独占的可变副本） */
export function applyEvent(b: Bundle, ev: Event): void {
  const view = 'v' in ev ? b.views[ev.v] : undefined

  switch (ev.k) {
    /* ------------------------------- 元信息 ------------------------------ */
    case 'line': {
      b.meta.line = ev.n
      if (!b.meta.touched.includes(ev.n)) b.meta.touched.push(ev.n)
      return
    }
    case 'vars': {
      // 覆盖式快照：seek/关键帧克隆天然一致。与上一次快照 diff 出变化集合供渲染加亮；
      // varsLine 记录快照所属行（调用方保证先 line 后 vars），渲染只在 varsLine === line 时显示
      const prev = b.meta.vars
      const changed: string[] = []
      for (const k of Object.keys(ev.m)) if (prev[k] !== ev.m[k]) changed.push(k)
      b.meta.vars = ev.m
      b.meta.varsLine = b.meta.line
      b.meta.varsChanged = changed
      return
    }
    case 'cnt': {
      b.meta.counts[ev.name] = (b.meta.counts[ev.name] ?? 0) + ev.d
      return
    }
    case 'out': {
      pushOut(b.meta, ev.text)
      return
    }
    case 'quiz': {
      b.meta.quiz = ev.q
      return
    }
    case 'call': {
      b.meta.callStack = ev.stack
      return
    }
  }

  if (!view) return

  switch (ev.k) {
    /* -------------------------------- 数组 ------------------------------- */
    case 'swap': {
      const s = view as Extract<VizState, { kind: 'array' }>
      const tmp = s.values[ev.i]
      s.values[ev.i] = s.values[ev.j]
      s.values[ev.j] = tmp
      s.hi[String(ev.i)] = 'swap'
      s.hi[String(ev.j)] = 'swap'
      return
    }
    case 'setv': {
      const s = view as Extract<VizState, { kind: 'array' }>
      s.values[ev.i] = ev.val
      s.hi[String(ev.i)] = 'swap'
      // 动态抬升 max：初始化为全 0/null 的视图，后续写入大值时柱高才不会溢出。
      // 负数也要按绝对值参与：全负数组 [-80,-40] 的 s.max 若为 1，柱高会爆成 8000%
      if (typeof ev.val === 'number' && Math.abs(ev.val) > s.max) s.max = Math.abs(ev.val)
      return
    }
    case 'range': {
      const s = view as Extract<VizState, { kind: 'array' }>
      s.range = ev.r
      return
    }
    /* ------------------------------ 栈 / 队列 ---------------------------- */
    case 'push': {
      const s = view as Extract<VizState, { kind: 'sq' }>
      s.items.push(ev.val)
      return
    }
    case 'pop': {
      const s = view as Extract<VizState, { kind: 'sq' }>
      if (ev.end === false) s.items.shift()
      else s.items.pop()
      // 清理越界高亮
      const n = s.items.length
      for (const k of Object.keys(s.hi)) {
        if (Number(k) >= n) delete s.hi[k]
      }
      return
    }
    /* -------------------------------- 通用 ------------------------------- */
    case 'hi': {
      if (view.kind === 'graph') {
        for (const id of ev.ids) view.nst[String(id)] = ev.st
        return
      }
      if (view.kind === 'tree' || view.kind === 'linked') {
        for (const id of ev.ids) view.hi[String(id)] = ev.st
        return
      }
      if (view.kind === 'matrix') {
        for (const id of ev.ids) view.hi[String(id)] = ev.st
        return
      }
      if (
        view.kind === 'sq' ||
        view.kind === 'array' ||
        view.kind === 'str' ||
        view.kind === 'plane' ||
        view.kind === 'fsm' ||
        view.kind === 'gantt'
      ) {
        for (const id of ev.ids) view.hi[String(id)] = ev.st
        return
      }
      return
    }
    case 'unhi': {
      if (ev.ids) {
        for (const id of ev.ids) {
          if (view.kind === 'graph') delete view.nst[String(id)]
          else delete (view as { hi: Record<string, string> }).hi[String(id)]
        }
      } else {
        if (view.kind === 'graph') {
          // edges: true = 只清边状态（dfs 死胡同清 cmp、tarjanScc 清探索边），
          // 结点配色（SCC 分量 / 割点）必须保留——之前连 nst 一起清空，终帧 SCC 全灰
          if (ev.edges) view.est = {}
          else view.nst = {}
        } else if (view.kind === 'fsm') {
          view.hi = {}
          view.est = {}
        } else (view as { hi: Record<string, string> }).hi = {}
      }
      return
    }
    case 'ptr': {
      if ('ptr' in view) view.ptr[ev.name] = ev.at
      return
    }
    /* ------------------------------ 树 / 链表 ---------------------------- */
    case 'node': {
      if (view.kind === 'tree') {
        const cur = view.nodes[String(ev.id)]
        view.nodes[String(ev.id)] = {
          id: ev.id,
          val: ev.val !== undefined ? ev.val : (cur?.val ?? null),
          left: ev.left !== undefined ? ev.left : (cur?.left ?? null),
          right: ev.right !== undefined ? ev.right : (cur?.right ?? null),
          tag: ev.tag !== undefined ? ev.tag : cur?.tag,
        }
        return
      }
      if (view.kind === 'linked') {
        const cur = view.nodes[String(ev.id)]
        view.nodes[String(ev.id)] = {
          id: ev.id,
          val: ev.val !== undefined ? ev.val : (cur?.val ?? null),
          next: ev.next !== undefined ? ev.next : (cur?.next ?? null),
          prev: ev.prev !== undefined ? ev.prev : cur?.prev,
        }
        return
      }
      return
    }
    case 'del': {
      if (view.kind === 'tree') {
        const n = view.nodes[String(ev.id)]
        delete view.nodes[String(ev.id)]
        if (n) {
          for (const k of Object.keys(view.nodes)) {
            const p = view.nodes[k]
            if (p.left === ev.id) p.left = null
            if (p.right === ev.id) p.right = null
          }
        }
        return
      }
      if (view.kind === 'linked') {
        const n = view.nodes[String(ev.id)]
        delete view.nodes[String(ev.id)]
        if (n) {
          for (const k of Object.keys(view.nodes)) {
            const p = view.nodes[k]
            if (p.next === ev.id) p.next = null
          }
          if (view.head === ev.id) view.head = n.next
        }
        return
      }
      return
    }
    case 'root': {
      if (view.kind === 'tree') view.root = ev.id
      return
    }
    case 'head': {
      if (view.kind === 'linked') view.head = ev.id
      return
    }
    /* --------------------------------- 图 -------------------------------- */
    case 'nst': {
      if (view.kind !== 'graph') return
      for (const id of ev.ids) view.nst[String(id)] = ev.st
      return
    }
    case 'est': {
      if (view.kind !== 'graph' && view.kind !== 'fsm') return
      // 无向边可能被算法按任一方向写：统一折算到 spec 边的规范方向，
      // 否则先写的正向 'dim' 会永久遮住反向的 'ok'（Dijkstra/Kruskal 终帧树边变灰）
      view.est[canonEdgeKey(view.edges, ev.from, ev.to)] = ev.st
      return
    }
    case 'nlab': {
      if (view.kind !== 'graph') return
      view.nlab[String(ev.id)] = ev.text
      return
    }
    case 'elab': {
      if (view.kind !== 'graph') return
      view.elab[canonEdgeKey(view.edges, ev.from, ev.to)] = ev.text
      return
    }
    case 'gset': {
      if (view.kind !== 'graph') return
      view.nodes = ev.nodes.map((n) => ({ ...n }))
      view.edges = ev.edges.map((e) => ({ ...e }))
      return
    }
    case 'thedge': {
      if (view.kind !== 'tree') return
      if (!view.threads) view.threads = []
      const dup = view.threads.some((t2) => t2.from === ev.from && t2.to === ev.to)
      if (!dup) view.threads.push({ from: ev.from, to: ev.to })
      return
    }
    /* ------------------------------ 状态转移图 ----------------------------- */
    case 'cur': {
      if (view.kind !== 'fsm') return
      view.cur = ev.id
      return
    }
    case 'hist': {
      if (view.kind !== 'fsm') return
      view.hist.push(ev.text)
      if (view.hist.length > 14) view.hist.shift()
      return
    }
    /* -------------------------------- 坐标系 ------------------------------ */
    case 'seg': {
      if (view.kind !== 'plane') return
      const cur = view.segs.find(
        (x) => (x.a === ev.a && x.b === ev.b) || (x.a === ev.b && x.b === ev.a),
      )
      if (cur) cur.st = ev.st
      else view.segs.push({ a: ev.a, b: ev.b, st: ev.st })
      return
    }
    case 'poly': {
      if (view.kind !== 'plane') return
      view.poly = ev.ids.slice()
      return
    }
    case 'plbl': {
      if (view.kind !== 'plane') return
      view.lbl[String(ev.id)] = ev.text
      return
    }
    /* ------------------------------ 字符序列 ----------------------------- */
    case 'soff': {
      if (view.kind !== 'str') return
      if (view.rows[ev.row]) view.rows[ev.row].offset = ev.off
      return
    }
    case 'scell': {
      if (view.kind !== 'str') return
      const row = view.rows[ev.row]
      if (row && ev.col >= 0 && ev.col < row.cells.length) row.cells[ev.col] = ev.val
      return
    }
    /* -------------------------------- 矩阵 ------------------------------- */
    case 'cell': {
      if (view.kind !== 'matrix') return
      // val 省略 = 只改样式；val: null = 明确清空；val: undefined 以前被当成 null，
      // 把 gcd 的最终答案（m.cell(..., undefined, 'dim')）擦成了空格
      if (ev.val !== undefined) view.cells[ev.r][ev.c] = ev.val ?? null
      const k = cellKey(ev.r, ev.c)
      if (ev.st === undefined) delete view.hi[k]
      else view.hi[k] = ev.st
      return
    }
    /* -------------------------------- 甘特图 ------------------------------ */
    case 'gspan': {
      if (view.kind !== 'gantt') return
      view.bars.push({ row: ev.row, from: ev.from, to: ev.to, label: ev.label })
      return
    }
    case 'gcur': {
      if (view.kind !== 'gantt') return
      view.cur = ev.t
      return
    }
    case 'gticks': {
      if (view.kind !== 'gantt') return
      if (ev.n > view.ticks) view.ticks = ev.n
      return
    }
    /* ------------------------------ 寻道轨迹 ------------------------------ */
    case 'svert': {
      if (view.kind !== 'seek') return
      view.verts.push({ track: ev.track, label: ev.label, turn: ev.turn, jump: ev.jump })
      return
    }
    case 'scur': {
      if (view.kind !== 'seek') return
      view.cur = ev.i
      return
    }
    default:
      return
  }
}

/** 边 (from,to) 在 spec 里的规范方向（无向边无论从哪一头写，都落到同一个键） */
function canonEdgeKey(
  edges: { from: unknown; to: unknown; dir?: boolean }[],
  from: unknown,
  to: unknown,
): string {
  const f = String(from)
  const t = String(to)
  for (const e of edges) {
    const a = String(e.from)
    const b = String(e.to)
    if (a === f && b === t) return `${a}->${b}`
  }
  // 只有**无向边**（dir === false）才允许反向折叠；有向图 / FSM 里写反向键
  // 必须落在自己的键上，否则会把 (v,u) 的状态误涂到 (u,v) 正向边上
  for (const e of edges) {
    const a = String(e.from)
    const b = String(e.to)
    if (a === t && b === f && e.dir === false) return `${a}->${b}`
  }
  return `${f}->${t}`
}

export function cloneBundle(b: Bundle): Bundle {
  return structuredClone(b)
}
