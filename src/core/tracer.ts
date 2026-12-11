import type { Event, Id, Quiz, Value, HiState, GEdge, GNode, PlanePoint, FsmNode, FsmEdge } from './types'

/** 事件预算：超出后停止录制（统计仍为全量），避免 1e5 数据把内存打爆 */
export const MAX_EVENTS = 150_000

export type ViewSpec =
  | { id: string; kind: 'array'; label: string; values: Value[]; showIndex?: boolean; max?: number }
  | { id: string; kind: 'tree'; label: string }
  | { id: string; kind: 'graph'; label: string; nodes: GNode[]; edges: GEdge[] }
  | { id: string; kind: 'linked'; label: string }
  | {
      id: string
      kind: 'matrix'
      label: string
      rows: number
      cols: number
      rowLabels?: string[]
      colLabels?: string[]
      fill?: Value
      /** 一次性初始化整个表，避免 n×m 个 cell 事件把动画拖慢 */
      values?: Value[][]
      title?: string
    }
  | { id: string; kind: 'sq'; label: string; type: 'stack' | 'queue'; title?: string }
  | { id: string; kind: 'str'; label: string; rows: { label: string; cells: Value[] }[] }
  | { id: string; kind: 'plane'; label: string; points: PlanePoint[]; unit?: number }
  | { id: string; kind: 'fsm'; label: string; nodes: FsmNode[]; edges: FsmEdge[] }
  | {
      id: string
      kind: 'gantt'
      label: string
      rows: { id: string; label: string }[]
      /** 横轴总刻度，可先给初值，后续用 gticks 扩展 */
      ticks?: number
      title?: string
    }
  | { id: string; kind: 'seek'; label: string; maxTrack: number; count?: number; title?: string }

/* ------------------------------- 数组句柄 ------------------------------- */

export class ArrayH {
  constructor(
    private t: Tracer,
    readonly id: string,
    readonly a: Value[],
  ) {
    this.max = Math.max(1, ...a.map((x) => (typeof x === 'number' ? x : 0)))
  }
  readonly max: number

  get length() {
    return this.a.length
  }

  /** 交换两个位置（同步更新本地数组 a，作者可直接读 a[i]） */
  swap(i: number, j: number) {
    if (i === j) return
    const tmp = this.a[i]
    this.a[i] = this.a[j]
    this.a[j] = tmp
    this.t.cnt('交换')
    this.t.emit({ k: 'swap', v: this.id, i, j })
  }

  /** 写入一个值 */
  set(i: number, val: Value) {
    this.a[i] = val
    this.t.cnt('写入')
    this.t.emit({ k: 'setv', v: this.id, i, val })
  }

  hi(ids: Id | Id[], st: HiState = 'cmp') {
    this.t.emit({ k: 'hi', v: this.id, ids: Array.isArray(ids) ? ids : [ids], st })
  }

  unhi(ids?: Id | Id[]) {
    this.t.emit({
      k: 'unhi',
      v: this.id,
      ids: ids === undefined ? undefined : Array.isArray(ids) ? ids : [ids],
    })
  }

  ptr(name: string, at: Id | null) {
    this.t.emit({ k: 'ptr', v: this.id, name, at })
  }

  range(r: [number, number] | null) {
    this.t.emit({ k: 'range', v: this.id, r })
  }

  /** 比较 a[i] 与 a[j]，自动计数 + 高亮 */
  cmp(i: number, j: number): number {
    this.t.cnt('比较')
    this.hi([i, j], 'cmp')
    return Number(this.a[i]) - Number(this.a[j])
  }
}

/* -------------------------------- 树句柄 -------------------------------- */

export class TreeH {
  private nid = 0
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  node(val: Value, o: { tag?: string; left?: Id | null; right?: Id | null } = {}): Id {
    const id = ++this.nid
    this.t.emit({
      k: 'node',
      v: this.id,
      id,
      val,
      left: o.left ?? null,
      right: o.right ?? null,
      tag: o.tag,
    })
    return id
  }

  root(id: Id | null) {
    this.t.emit({ k: 'root', v: this.id, id })
  }

  /** 线索边（虚线弧）：把空指针改造成的前驱/后继指针 */
  thread(from: Id, to: Id) {
    this.t.emit({ k: 'thedge', v: this.id, from, to })
  }

  setLeft(p: Id, c: Id | null) {
    this.t.emit({ k: 'node', v: this.id, id: p, left: c })
  }

  setRight(p: Id, c: Id | null) {
    this.t.emit({ k: 'node', v: this.id, id: p, right: c })
  }

  setVal(id: Id, val: Value) {
    this.t.emit({ k: 'node', v: this.id, id, val })
  }

  /** 删除结点（自动断开父结点的指向） */
  del(id: Id) {
    this.t.emit({ k: 'del', v: this.id, id })
  }

  tag(id: Id, tag: string) {
    this.t.emit({ k: 'node', v: this.id, id, tag })
  }

  hi(ids: Id | Id[], st: HiState = 'active') {
    this.t.emit({ k: 'hi', v: this.id, ids: Array.isArray(ids) ? ids : [ids], st })
  }

  unhi(ids?: Id | Id[]) {
    this.t.emit({
      k: 'unhi',
      v: this.id,
      ids: ids === undefined ? undefined : Array.isArray(ids) ? ids : [ids],
    })
  }

  ptr(name: string, at: Id | null) {
    this.t.emit({ k: 'ptr', v: this.id, name, at })
  }
}

/* -------------------------------- 链表句柄 ------------------------------- */

export class LinkedH {
  private nid = 0
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  node(val: Value): Id {
    const id = ++this.nid
    this.t.emit({ k: 'node', v: this.id, id, val, next: null })
    return id
  }

  head(id: Id | null) {
    this.t.emit({ k: 'head', v: this.id, id })
  }

  setNext(a: Id, b: Id | null) {
    this.t.emit({ k: 'node', v: this.id, id: a, next: b })
  }

  /** 设置前驱指针（双向链表） */
  setPrev(a: Id, b: Id | null) {
    this.t.emit({ k: 'node', v: this.id, id: a, prev: b })
  }

  setVal(id: Id, val: Value) {
    this.t.emit({ k: 'node', v: this.id, id, val })
  }

  del(id: Id) {
    this.t.emit({ k: 'del', v: this.id, id })
  }

  hi(ids: Id | Id[], st: HiState = 'active') {
    this.t.emit({ k: 'hi', v: this.id, ids: Array.isArray(ids) ? ids : [ids], st })
  }

  unhi(ids?: Id | Id[]) {
    this.t.emit({
      k: 'unhi',
      v: this.id,
      ids: ids === undefined ? undefined : Array.isArray(ids) ? ids : [ids],
    })
  }

  ptr(name: string, at: Id | null) {
    this.t.emit({ k: 'ptr', v: this.id, name, at })
  }
}

/* --------------------------------- 图句柄 -------------------------------- */

export class GraphH {
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  /** 清空全部节点状态（新一轮 BFS 前清残留）；edges=true 只清边状态、保留结点状态（SCC 配色等） */
  unhi(opts: { edges?: boolean } = {}) {
    this.t.emit(opts.edges ? { k: 'unhi', v: this.id, edges: true } : { k: 'unhi', v: this.id })
  }

  nst(ids: Id | Id[], st: HiState) {
    this.t.emit({ k: 'nst', v: this.id, ids: Array.isArray(ids) ? ids : [ids], st })
  }

  est(from: Id, to: Id, st: HiState) {
    this.t.emit({ k: 'est', v: this.id, from, to, st })
  }

  nlab(id: Id, text: string) {
    this.t.emit({ k: 'nlab', v: this.id, id, text })
  }

  /** 更新边的显示标签（如 "f/c"），会覆盖权重文字 */
  elab(from: Id, to: Id, text: string) {
    this.t.emit({ k: 'elab', v: this.id, from, to, text })
  }

  ptr(name: string, at: Id | null) {
    this.t.emit({ k: 'ptr', v: this.id, name, at })
  }

  /** 动态更新图结点与边集（用于自定义 Java 边集逐条增长成像） */
  setGraph(nodes: GNode[], edges: GEdge[]) {
    this.t.emit({ k: 'gset', v: this.id, nodes, edges })
  }
}

/* -------------------------------- 矩阵句柄 ------------------------------- */

export class MatrixH {
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  cell(r: number, c: number, val?: Value, st?: HiState) {
    this.t.emit({ k: 'cell', v: this.id, r, c, val, st })
  }

  hi(r: number, c: number, st: HiState = 'active') {
    this.t.emit({ k: 'cell', v: this.id, r, c, st })
  }

  row(r: number, st: HiState) {
    this.t.emit({ k: 'hi', v: this.id, ids: [`r${r}`], st })
  }

  /** 清空整张表的单元格高亮（逐格 unhi 太啰嗦；缺这个 API 时表格会「全橙」到终帧） */
  unhi() {
    this.t.emit({ k: 'unhi', v: this.id })
  }
}

/* ------------------------------ 状态转移图句柄 ----------------------------- */

export class FsmH {
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  /** 移动「当前状态」标记 */
  cur(id: Id | null) {
    this.t.emit({ k: 'cur', v: this.id, id })
  }

  mark(ids: Id | Id[], st: HiState) {
    this.t.emit({ k: 'hi', v: this.id, ids: Array.isArray(ids) ? ids : [ids], st })
  }

  unmark(ids?: Id | Id[]) {
    this.t.emit({
      k: 'unhi',
      v: this.id,
      ids: ids === undefined ? undefined : Array.isArray(ids) ? ids : [ids],
    })
  }

  edge(from: Id, to: Id, st: HiState) {
    this.t.emit({ k: 'est', v: this.id, from, to, st })
  }

  /** 追加一条转移记录到底部历史条带 */
  note(text: string) {
    this.t.emit({ k: 'hist', v: this.id, text })
  }
}

/* -------------------------------- 坐标系句柄 ------------------------------ */

export class PlaneH {
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  /** 连接两点（已存在则更新状态） */
  seg(a: Id, b: Id, st?: HiState) {
    this.t.emit({ k: 'seg', v: this.id, a, b, st })
  }

  /** 设置闭合多边形轮廓（凸包结果） */
  poly(ids: Id[]) {
    this.t.emit({ k: 'poly', v: this.id, ids })
  }

  lbl(id: Id, text: string) {
    this.t.emit({ k: 'plbl', v: this.id, id, text })
  }

  hi(ids: Id | Id[], st: HiState) {
    this.t.emit({ k: 'hi', v: this.id, ids: Array.isArray(ids) ? ids : [ids], st })
  }

  unhi(ids?: Id | Id[]) {
    this.t.emit({
      k: 'unhi',
      v: this.id,
      ids: ids === undefined ? undefined : Array.isArray(ids) ? ids : [ids],
    })
  }

  ptr(name: string, at: Id | null) {
    this.t.emit({ k: 'ptr', v: this.id, name, at })
  }
}

/* ------------------------------- 字符序列句柄 ----------------------------- */

export class StrH {
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  /** 设置某一行的水平偏移（模式串滑动） */
  off(row: number, off: number) {
    this.t.emit({ k: 'soff', v: this.id, row, off })
  }

  /** 写入某一格（如 KMP 的 next 值） */
  set(row: number, col: number, val: Value) {
    this.t.emit({ k: 'scell', v: this.id, row, col, val })
  }

  hi(row: number, col: number, st: HiState = 'cmp') {
    this.t.emit({ k: 'hi', v: this.id, ids: [`${row}:${col}`], st })
  }

  unhi(row?: number, col?: number) {
    if (row === undefined || col === undefined) {
      this.t.emit({ k: 'unhi', v: this.id })
      return
    }
    this.t.emit({ k: 'unhi', v: this.id, ids: [`${row}:${col}`] })
  }

  ptr(name: string, at: { row: number; col: number } | null) {
    this.t.emit({ k: 'ptr', v: this.id, name, at: at ? `${at.row}:${at.col}` : null })
  }
}

/* ------------------------------- 栈/队列句柄 ------------------------------ */

export class SqH {
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  get items(): Value[] {
    return this.list
  }
  private list: Value[] = []

  push(val: Value) {
    this.list.push(val)
    this.t.emit({ k: 'push', v: this.id, val })
  }

  /** 弹栈（末尾） */
  pop(): Value | undefined {
    const v = this.list.pop()
    this.t.emit({ k: 'pop', v: this.id, end: true })
    return v
  }

  /** 出队（首部） */
  shift(): Value | undefined {
    const v = this.list.shift()
    this.t.emit({ k: 'pop', v: this.id, end: false })
    return v
  }

  peek(): Value | undefined {
    return this.list[0]
  }

  get size() {
    return this.list.length
  }

  hi(ids: Id | Id[], st: HiState = 'active') {
    this.t.emit({ k: 'hi', v: this.id, ids: Array.isArray(ids) ? ids : [ids], st })
  }

  unhi(ids?: Id | Id[]) {
    this.t.emit({
      k: 'unhi',
      v: this.id,
      ids: ids === undefined ? undefined : Array.isArray(ids) ? ids : [ids],
    })
  }
}

/* ------------------------------ 甘特图句柄 ------------------------------ */

export class GanttH {
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  /** 在 row 行画一段 [from, to) 的占用块 */
  span(row: string, from: number, to: number, label?: string) {
    if (to <= from) return
    this.t.emit({ k: 'gspan', v: this.id, row, from, to, label })
  }

  /** 移动「当前时刻」游标 */
  cur(t: number) {
    this.t.emit({ k: 'gcur', v: this.id, t })
  }

  /** 扩展横轴总刻度（模拟前往往不知道总时长） */
  ticks(n: number) {
    this.t.emit({ k: 'gticks', v: this.id, n })
  }

  /** 整行高亮：正在运行 / 已完成 / 已排除 */
  row(id: string, st: HiState = 'active') {
    this.t.emit({ k: 'hi', v: this.id, ids: [id], st })
  }

  unhi(ids?: string | string[]) {
    this.t.emit({
      k: 'unhi',
      v: this.id,
      ids: ids === undefined ? undefined : Array.isArray(ids) ? ids : [ids],
    })
  }
}

/* ---------------------------- 寻道轨迹句柄 ---------------------------- */

export class SeekH {
  constructor(
    private t: Tracer,
    readonly id: string,
  ) {}

  /** 追加一个轨迹顶点（起点 / 服务到的磁道 / 折返点 / 回跳点） */
  vert(track: number, opts: { label?: string; turn?: boolean; jump?: boolean } = {}) {
    this.t.emit({
      k: 'svert',
      v: this.id,
      track,
      label: opts.label,
      turn: opts.turn,
      jump: opts.jump,
    })
  }

  /** 当前磁头走到第几个顶点 */
  cur(i: number) {
    this.t.emit({ k: 'scur', v: this.id, i })
  }
}

/* --------------------------------- Tracer -------------------------------- */

export class Tracer {
  readonly specs: ViewSpec[] = []
  readonly events: Event[] = []
  readonly counts: Record<string, number> = {}
  truncated = false

  private handleMap = new Map<string, unknown>()
  /** 上一次 vars 快照的签名（含当前行号）：同值同行才跳过，跨行必发——否则悬挂子行会消失 */
  private lastVarsSig: string | null = null
  /** 最近一次 line() 的行号：vars 签名的组成部分（调用方保证 line 先于 vars） */
  private lastLine = 0
  private callFrames: string[] = []

  /** 内核内部接口：句柄用，算法作者一般不需要直接调 */
  emit(ev: Event) {
    if (this.events.length >= MAX_EVENTS) {
      this.truncated = true
      return
    }
    // 连续完全相同的高亮事件没有视觉增量，直接丢弃（自定义代码读数组时会大量产生）
    if (ev.k === 'hi' || ev.k === 'unhi' || ev.k === 'nst') {
      const last = this.events[this.events.length - 1]
      if (last && last.k === ev.k && 'v' in last && 'v' in ev && last.v === ev.v) {
        if (ev.k === 'hi' && 'st' in last && 'st' in ev && last.st === ev.st && last.ids.join() === ev.ids.join()) return
        if (
          ev.k === 'unhi' &&
          'ids' in last &&
          'ids' in ev &&
          String(last.ids) === String(ev.ids) &&
          // edges 决定清「边」还是清「节点」：两者语义不同，不能互相去重
          (last as { edges?: boolean }).edges === (ev as { edges?: boolean }).edges
        )
          return
        if (ev.k === 'nst' && 'st' in last && 'st' in ev && last.st === ev.st && last.ids.join() === ev.ids.join()) return
      }
    }
    this.events.push(ev)
  }

  /* ---------- 视图注册 ---------- */

  array(
    id: string,
    values: Value[],
    opts: { label?: string; showIndex?: boolean; max?: number } = {},
  ) {
    const h = new ArrayH(this, id, values.slice())
    this.specs.push({
      id,
      kind: 'array',
      label: opts.label ?? '数组',
      values: values.slice(),
      showIndex: opts.showIndex ?? true,
      max: opts.max,
    })
    this.handleMap.set(id, h)
    return h
  }

  tree(id: string, opts: { label?: string } = {}) {
    const h = new TreeH(this, id)
    this.specs.push({ id, kind: 'tree', label: opts.label ?? '二叉树' })
    this.handleMap.set(id, h)
    return h
  }

  linked(id: string, opts: { label?: string } = {}) {
    const h = new LinkedH(this, id)
    this.specs.push({ id, kind: 'linked', label: opts.label ?? '链表' })
    this.handleMap.set(id, h)
    return h
  }

  graph(id: string, nodes: GNode[], edges: GEdge[], opts: { label?: string } = {}) {
    const h = new GraphH(this, id)
    this.specs.push({ id, kind: 'graph', label: opts.label ?? '图', nodes, edges })
    this.handleMap.set(id, h)
    return h
  }

  matrix(
    id: string,
    rows: number,
    cols: number,
    opts: {
      label?: string
      rowLabels?: string[]
      colLabels?: string[]
      fill?: Value
      /** 一次性初始化整个表，避免 n×m 个 cell 事件把动画拖慢 */
      values?: Value[][]
      title?: string
    } = {},
  ) {
    const h = new MatrixH(this, id)
    this.specs.push({
      id,
      kind: 'matrix',
      label: opts.label ?? 'DP 表',
      rows,
      cols,
      rowLabels: opts.rowLabels,
      colLabels: opts.colLabels,
      fill: opts.fill ?? null,
      values: opts.values,
      title: opts.title,
    })
    this.handleMap.set(id, h)
    return h
  }

  str(id: string, rows: { label: string; cells: Value[] }[], opts: { label?: string } = {}) {
    const h = new StrH(this, id)
    this.specs.push({ id, kind: 'str', label: opts.label ?? '字符串', rows })
    this.handleMap.set(id, h)
    return h
  }

  fsm(id: string, nodes: FsmNode[], edges: FsmEdge[], opts: { label?: string } = {}) {
    const h = new FsmH(this, id)
    this.specs.push({
      id,
      kind: 'fsm',
      label: opts.label ?? '状态转移图',
      nodes: nodes.map((n) => ({ ...n })),
      edges: edges.map((e) => ({ ...e })),
    })
    this.handleMap.set(id, h)
    return h
  }

  plane(id: string, points: PlanePoint[], opts: { label?: string; unit?: number } = {}) {
    const h = new PlaneH(this, id)
    this.specs.push({
      id,
      kind: 'plane',
      label: opts.label ?? '坐标系',
      points: points.map((p) => ({ ...p })),
      unit: opts.unit,
    })
    this.handleMap.set(id, h)
    return h
  }

  sq(id: string, type: 'stack' | 'queue', opts: { label?: string; title?: string } = {}) {
    const h = new SqH(this, id)
    this.specs.push({
      id,
      kind: 'sq',
      label: opts.label ?? (type === 'stack' ? '栈' : '队列'),
      type,
      title: opts.title,
    })
    this.handleMap.set(id, h)
    return h
  }

  /** 甘特图：进程调度时间轴（每行一个进程，横轴为时刻） */
  gantt(
    id: string,
    rows: { id: string; label: string }[],
    opts: { label?: string; ticks?: number; title?: string } = {},
  ) {
    const h = new GanttH(this, id)
    this.specs.push({
      id,
      kind: 'gantt',
      label: opts.label ?? '调度甘特图',
      rows,
      ticks: opts.ticks,
      title: opts.title,
    })
    this.handleMap.set(id, h)
    return h
  }

  /** 寻道轨迹：磁盘调度（纵轴磁道、横轴服务顺序） */
  seek(
    id: string,
    maxTrack: number,
    opts: { label?: string; title?: string; count?: number } = {},
  ) {
    const h = new SeekH(this, id)
    this.specs.push({
      id,
      kind: 'seek',
      label: opts.label ?? '寻道轨迹',
      maxTrack,
      count: opts.count,
      title: opts.title,
    })
    this.handleMap.set(id, h)
    return h
  }

  /* ---------- 元信息 ---------- */

  line(n: number) {
    this.lastLine = n
    this.emit({ k: 'line', n })
  }

  /**
   * 变量快照（代码面板悬挂子行显示）。
   * 内置算法埋点可直接传原始值（number/boolean/null），解释器路径传已格式化的字符串
   * （fmtBrief 产物带长度后缀，这里**不再二次截断**）；签名含行号——
   * 同值同行跳过（循环反复埋不撑预算），跨行必发（否则新行的悬挂子行会消失）。
   */
  vars(m: Record<string, string | number | boolean | null | undefined>) {
    const out: Record<string, string> = {}
    for (const k of Object.keys(m)) {
      const v = m[k]
      if (v === undefined) continue
      if (typeof v === 'string') {
        // 宽松安全上限（远高于 fmtBrief 正常输出）：防用户自定义复杂嵌套对象把悬挂子行撑爆
        out[k] = v.length > 64 ? v.slice(0, 64) + '…' : v
      } else if (typeof v === 'object') {
        out[k] = JSON.stringify(v)
      } else {
        out[k] = String(v)
      }
    }
    const sig = `${this.lastLine}:${JSON.stringify(out)}`
    if (sig === this.lastVarsSig) return
    this.lastVarsSig = sig
    this.emit({ k: 'vars', m: out })
  }

  cnt(name: string, d = 1) {
    this.counts[name] = (this.counts[name] ?? 0) + d
    this.emit({ k: 'cnt', name, d })
  }

  out(text: string) {
    this.emit({ k: 'out', text })
  }

  quiz(q: Quiz) {
    this.emit({ k: 'quiz', q })
  }

  /** 压入调用栈帧（供调用栈轨迹条展示） */
  pushFrame(frame: string) {
    this.callFrames.push(frame)
    this.emit({ k: 'call', stack: this.callFrames.slice() })
  }

  /** 弹出调用栈帧 */
  popFrame() {
    if (!this.callFrames.length) return
    this.callFrames.pop()
    this.emit({ k: 'call', stack: this.callFrames.slice() })
  }
}
