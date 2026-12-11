/**
 * 内核类型协议
 * ------------------------------------------------------------
 * 设计要点：算法本体不碰 DOM，只 emit 结构化事件；
 * 所有视图状态都由 (初始视图 + 事件日志前缀) 纯函数推导得出。
 * 因此 单步 / 回退 / 任意 seek 天然成立。
 */

export type Id = number | string
export type Value = number | string | null

/** 元素/节点/边的高亮语义 */
export type HiState =
  | 'cmp' // 正在比较
  | 'swap' // 正在交换 / 写入
  | 'ok' // 已就位 / 正确
  | 'pivot' // 基准
  | 'active' // 当前处理中
  | 'visit' // 已访问
  | 'path' // 在最终解路径上
  | 'dim' // 淡化（已排除区间）
  | 'err' // 冲突 / 失败

export type ViewKind =
  | 'array'
  | 'tree'
  | 'graph'
  | 'linked'
  | 'matrix'
  | 'sq'
  | 'str'
  | 'plane'
  | 'fsm'
  | 'gantt'
  | 'seek'

/* ---------------------------------- 视图状态 --------------------------------- */

export interface ArrayState {
  kind: 'array'
  values: Value[]
  hi: Record<string, HiState>
  ptr: Record<string, Id | null>
  /** 当前活动区间 [lo, hi] */
  range: [number, number] | null
  /** 值域上界，用于柱高归一化 */
  max: number
  showIndex: boolean
}

export interface TNode {
  id: Id
  val: Value
  left: Id | null
  right: Id | null
  /** 附加标签：高度、平衡因子、颜色等 */
  tag?: string
}

export interface TreeState {
  kind: 'tree'
  nodes: Record<string, TNode>
  root: Id | null
  hi: Record<string, HiState>
  ptr: Record<string, Id | null>
  /** 线索边（虚线弧）：线索二叉树的前驱/后继指针 */
  threads?: { from: Id; to: Id }[]
}

export interface GNode {
  id: Id
  label: string
  x: number
  y: number
}

export interface GEdge {
  from: Id
  to: Id
  w?: number
  dir?: boolean
  /** 虚线边：用于「非树结构」的附加指针（如 AC 自动机的 fail 边），与实线树边区分 */
  dashed?: boolean
}

export interface GraphState {
  kind: 'graph'
  nodes: GNode[]
  edges: GEdge[]
  nst: Record<string, HiState>
  est: Record<string, HiState>
  ptr: Record<string, Id | null>
  /** 节点附带数值标签（dist / in-degree …） */
  nlab: Record<string, string>
  /** 边附带文本标签（流量 / 匹配状态 …），优先于权重显示 */
  elab: Record<string, string>
}

export interface LNode {
  id: Id
  val: Value
  next: Id | null
  prev?: Id | null
}

export interface LinkedState {
  kind: 'linked'
  nodes: Record<string, LNode>
  head: Id | null
  hi: Record<string, HiState>
  ptr: Record<string, Id | null>
}

export interface MatrixState {
  kind: 'matrix'
  cells: Value[][]
  rowLabels: string[]
  colLabels: string[]
  title?: string
  hi: Record<string, HiState>
}

export interface SqState {
  kind: 'sq'
  type: 'stack' | 'queue'
  items: Value[]
  hi: Record<string, HiState>
  title?: string
}

export interface StrRow {
  label: string
  cells: Value[]
  /** 相对左边缘的字符偏移，用于让模式串在文本下方滑动 */
  offset: number
}

export interface PlanePoint {
  id: Id
  x: number
  y: number
  label?: string
}

export interface PlaneSeg {
  a: Id
  b: Id
  st?: HiState
}

export interface PlaneState {
  kind: 'plane'
  points: PlanePoint[]
  hi: Record<string, HiState>
  ptr: Record<string, Id | null>
  segs: PlaneSeg[]
  /** 闭合多边形轮廓（凸包结果） */
  poly: Id[]
  lbl: Record<string, string>
  unit: number
}

export interface FsmNode {
  id: Id
  label: string
  /** 省略坐标时由渲染器自动环形布局 */
  x?: number
  y?: number
}

export interface FsmEdge {
  from: Id
  to: Id
  label?: string
}

export interface FsmState {
  kind: 'fsm'
  nodes: FsmNode[]
  edges: FsmEdge[]
  /** 当前所在状态 */
  cur: Id | null
  hi: Record<string, HiState>
  est: Record<string, HiState>
  /** 已走过的转移历史（底部条带） */
  hist: string[]
}

/* ---------------------------------- 甘特图 --------------------------------- */

export interface GanttRow {
  id: string
  label: string
}

export interface GanttBar {
  row: string
  /** 起始时刻（含） */
  from: number
  /** 结束时刻（不含） */
  to: number
  /** 条内文字，缺省显示进程名 */
  label?: string
}

/** 进程调度时间轴：每行一个进程，横轴为时刻，色块表示「这一段在占用 CPU」 */
export interface GanttState {
  kind: 'gantt'
  rows: GanttRow[]
  ticks: number
  /** 当前时刻游标；-1 表示还没开始 */
  cur: number
  bars: GanttBar[]
  hi: Record<string, HiState>
  title?: string
}

/* --------------------------------- 寻道轨迹 -------------------------------- */

export interface SeekVert {
  /** 磁道号 */
  track: number
  /** 顶点说明（起点 / 折返 / 回跳） */
  label?: string
  /** 折返或回跳点：不是请求服务，但磁头确实走过去了 */
  turn?: boolean
  /** 回跳：箭头直接跳回另一端（虚线），与真实寻道区分 */
  jump?: boolean
}

/** 磁盘调度：单变量（磁头位置）随服务步骤移动的折线 */
export interface SeekState {
  kind: 'seek'
  /** 最大磁道号（纵轴上界） */
  maxTrack: number
  /** 第 0 个是起始磁头位置 */
  verts: SeekVert[]
  /** 顶点总数（预先声明，横轴比例固定，避免边播放边压缩） */
  total: number
  /** 已画到第几个顶点（-1 = 尚未出发） */
  cur: number
  title?: string
}

export interface StrState {
  kind: 'str'
  rows: StrRow[]
  /** key 形如 "0:3"，表示第 0 行第 3 列 */
  hi: Record<string, HiState>
  ptr: Record<string, Id | null>
}

export type VizState =
  | ArrayState
  | TreeState
  | GraphState
  | LinkedState
  | MatrixState
  | SqState
  | StrState
  | PlaneState
  | FsmState
  | GanttState
  | SeekState

/* ---------------------------------- 元状态 ---------------------------------- */

export interface Quiz {
  q: string
  options: string[]
  answer: number
  hint?: string
}

export interface MetaState {
  /** 当前执行的代码行（1 基） */
  line: number
  /** 计数器：比较次数 / 交换次数 … */
  counts: Record<string, number>
  /** 输出 / 讲解日志 */
  out: string[]
  /** 当前挂起的互动提问 */
  quiz: Quiz | null
  /** 已执行过的行集合，用于代码面板标记 */
  touched: number[]
  /** 当前行的变量快照（自定义代码解释器每语句前发出；内置算法为空对象） */
  vars: Record<string, string>
  /** 快照所属的代码行（vars 事件发出时 meta.line 的值）；渲染只在 varsLine === line 时显示 */
  varsLine: number
  /** 与上一次快照相比发生变化的变量名，渲染时加亮提示 */
  varsChanged: string[]
  /** 当前活跃调用栈帧（由递归算法或 Java 解释器发出） */
  callStack: string[]
}

export interface Bundle {
  views: Record<string, VizState>
  meta: MetaState
}

/* ----------------------------------- 事件 ----------------------------------- */

export type Event =
  /* —— 数组 —— */
  | { k: 'swap'; v: string; i: number; j: number }
  | { k: 'setv'; v: string; i: number; val: Value }
  | { k: 'range'; v: string; r: [number, number] | null }
  /* —— 栈 / 队列 —— */
  | { k: 'push'; v: string; val: Value }
  | { k: 'pop'; v: string; end?: boolean }
  /* —— 通用高亮 —— */
  | { k: 'hi'; v: string; ids: Id[]; st: HiState }
  | { k: 'unhi'; v: string; ids?: Id[]; edges?: boolean }
  | { k: 'ptr'; v: string; name: string; at: Id | null }
  /* —— 树 / 链表结构 —— */
  | {
      k: 'node'
      v: string
      id: Id
      val?: Value
      left?: Id | null
      right?: Id | null
      next?: Id | null
      prev?: Id | null
      tag?: string
    }
  | { k: 'del'; v: string; id: Id }
  | { k: 'root'; v: string; id: Id | null }
  | { k: 'head'; v: string; id: Id | null }
  /* —— 图 —— */
  | { k: 'nst'; v: string; ids: Id[]; st: HiState }
  | { k: 'est'; v: string; from: Id; to: Id; st: HiState }
  | { k: 'nlab'; v: string; id: Id; text: string }
  | { k: 'elab'; v: string; from: Id; to: Id; text: string }
  | { k: 'gset'; v: string; nodes: GNode[]; edges: GEdge[] }
  | { k: 'thedge'; v: string; from: Id; to: Id }
  /* —— 矩阵 / DP 表 —— */
  | { k: 'cell'; v: string; r: number; c: number; val?: Value; st?: HiState }
  /* —— 字符序列 —— */
  | { k: 'soff'; v: string; row: number; off: number }
  | { k: 'scell'; v: string; row: number; col: number; val: Value }
  /* —— 坐标系 —— */
  | { k: 'seg'; v: string; a: Id; b: Id; st?: HiState }
  | { k: 'poly'; v: string; ids: Id[] }
  | { k: 'plbl'; v: string; id: Id; text: string }
  /* —— 状态转移图 —— */
  | { k: 'cur'; v: string; id: Id | null }
  | { k: 'hist'; v: string; text: string }
  /* —— 甘特图（进程调度时间轴） —— */
  | { k: 'gspan'; v: string; row: string; from: number; to: number; label?: string }
  | { k: 'gcur'; v: string; t: number }
  | { k: 'gticks'; v: string; n: number }
  /* —— 寻道轨迹（磁盘调度） —— */
  | { k: 'svert'; v: string; track: number; label?: string; turn?: boolean; jump?: boolean }
  | { k: 'scur'; v: string; i: number }
  /* —— 元信息 —— */
  | { k: 'line'; n: number }
  | { k: 'cnt'; name: string; d: number }
  | { k: 'vars'; m: Record<string, string> }
  | { k: 'out'; text: string }
  | { k: 'quiz'; q: Quiz }
  | { k: 'call'; stack: string[] }

export const VIEW_LABEL: Record<ViewKind, string> = {
  array: '数组',
  tree: '树',
  graph: '图',
  linked: '链表',
  matrix: '表格',
  sq: '栈/队列',
  str: '字符串',
  plane: '坐标系',
  fsm: '状态机',
  gantt: '甘特图',
  seek: '寻道轨迹',
}

/* --------------------------------- 工具函数 --------------------------------- */

export const key2 = (a: Id, b: Id) => `${a}->${b}`
export const cellKey = (r: number, c: number) => `${r},${c}`

export function edgeKeyOf(e: { from: Id; to: Id }): string {
  return key2(e.from, e.to)
}
