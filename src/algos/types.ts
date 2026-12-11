import type { Tracer } from '../core/tracer'

export type CatId =
  | 'custom'
  | 'sort'
  | 'search'
  | 'linear'
  | 'tree'
  | 'graph'
  | 'string'
  | 'ds'
  | 'basic'
  | 'geom'
  | 'dp'
  | 'backtrack'
  | 'os'

export interface Cat {
  id: CatId
  name: string
  hint: string
}

export const CATS: Cat[] = [
  { id: 'custom', name: '我的代码', hint: '粘贴 Java 代码自动生成动画' },
  { id: 'sort', name: '排序', hint: '考研必考，8 大内部排序' },
  { id: 'search', name: '查找', hint: '折半 / 分块 / 散列 / B 树' },
  { id: 'linear', name: '线性结构', hint: '顺序表 / 链表 / 栈 / 队列' },
  { id: 'tree', name: '树与堆', hint: '遍历 / BST / AVL / 哈夫曼 / 并查集' },
  { id: 'graph', name: '图', hint: '遍历 / 最短路 / 生成树 / 拓扑' },
  { id: 'string', name: '字符串', hint: 'KMP / Trie / AC 自动机' },
  { id: 'ds', name: '进阶数据结构', hint: '树状数组 / 线段树 / 单调栈' },
  { id: 'basic', name: '基础技巧', hint: '二分 / 双指针 / 前缀和 / 快速幂' },
  { id: 'geom', name: '计算几何', hint: '叉积 / 凸包 / 点线关系' },
  { id: 'dp', name: '动态规划', hint: '背包 / LIS / LCS / 区间 DP' },
  { id: 'backtrack', name: '回溯', hint: 'N 皇后 / 排列组合' },
  { id: 'os', name: '操作系统', hint: '进程调度：FCFS / SJF / RR / MLFQ；磁盘调度：SSTF / SCAN / LOOK' },
]

export interface Note {
  title: string
  body: string
  exam?: string
}

export interface AlgoInput {
  /** 主数组（排序/查找等直接用） */
  arr: number[]
  /** 目标值等附加参数 */
  target?: number
  /** 专属输入区（inputSpec）解析出的附加数据，键由各 InputSpec 约定（graph/text/str/words/points/maze） */
  custom?: Record<string, unknown>
}

/** 专属输入区：声明后输入面板显示该算法的定制数据输入框 */
export interface InputSpec {
  /** 输入类别（日志/文档用，同 kind 的多个算法可共享同一份 spec） */
  kind: 'graph' | 'text' | 'str' | 'words' | 'points' | 'maze' | 'tuple' | 'table' | 'ops' | 'tree'
  /** 格式说明（显示在输入框上方） */
  hint: string
  /** 输入框占位文本 */
  placeholder: string
  /** 解析用户文本 → run payload 的附加字段；空文本 = 使用内置示例数据 */
  parse: (text: string) => { ok: true; payload: Record<string, unknown> } | { ok: false; err: string }
}

export interface AlgoDef {
  id: string
  name: string
  cat: CatId
  /** 一句话定位 */
  blurb: string
  /** 伪代码，下标 0 = 第 1 行 */
  code: string[]
  complexity: { time: string; space: string; best?: string; worst?: string }
  /** 理论步数估计，用于复杂度面板的对照曲线 */
  theory?: (n: number) => number
  /** 该算法需要什么样的输入 */
  input: 'array' | 'scale'
  /** 演示规模上限：注入前截断，保证统计面板的 n 与算法实际处理规模一致 */
  maxN?: number
  /** 不参与「并排对比」候选（无数组视图的算法） */
  noCompare?: boolean
  /** 408 考点 */
  notes?: Note[]
  run: (t: Tracer, input: AlgoInput) => void
  /** 专属输入区声明（有此字段的算法在输入面板显示定制数据输入框） */
  inputSpec?: InputSpec
}
