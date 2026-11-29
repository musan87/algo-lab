import type { AlgoDef } from './types'

export interface AlgoPreset {
  label: string
  hint: string
  arr?: string
  target?: string
  spec?: string
}

const SPECIFIC_PRESETS: Record<string, AlgoPreset[]> = {
  quick: [
    {
      label: '全相等退化 O(n²)',
      hint: '所有元素相等时，Lomuto 划分每次只能缩小 1 个元素，触发最坏 O(n²)',
      arr: '7 7 7 7 7 7 7 7 7 7 7 7',
    },
    {
      label: '严格升序退化',
      hint: '末元素作基准时，严格升序让左区吃满、右区为空，递归深度退化为 n',
      arr: '5 12 19 26 33 41 48 55 62 70 78 85',
    },
    {
      label: '荷兰国旗三色',
      hint: '仅含 3 种值的重复序列，直观对比单基准划分表现',
      arr: '30 10 20 30 10 20 10 30 20 10 30 20',
    },
  ],
  insertion: [
    {
      label: '几乎有序（最优 O(n)）',
      hint: '仅末尾一处局部逆序，直接插入几乎不移动元素',
      arr: '10 20 30 40 50 60 70 65 80 90',
    },
    {
      label: '严格逆序（最坏 O(n²)）',
      hint: '每个新元素都要一路挪到最前面，移动次数达到极限',
      arr: '95 85 75 65 55 45 35 25 15 5',
    },
  ],
  binarySearch: [
    {
      label: '命中边界（重复元素）',
      hint: '含大量重复元素时，普通折半只返回任意一个命中下标，而非左右边界',
      arr: '10 20 20 20 20 20 30 40 50',
      target: '20',
    },
    {
      label: '查找失败（插缝位置）',
      hint: '查找不存在的值 25，观察 lo 与 hi 最终交错退出循环',
      arr: '10 20 30 40 50 60 70 80',
      target: '25',
    },
  ],
  lowerBound: [
    {
      label: '重复段左边界',
      hint: '多个 20 连在一起，lower_bound 精准停在第一个 20 的下标 1',
      arr: '10 20 20 20 20 30 40',
      target: '20',
    },
    {
      label: '全小于目标（越界返回 n）',
      hint: '所有元素都小于 99，指针最终收敛到区间右端 n',
      arr: '10 20 30 40 50',
      target: '99',
    },
  ],
  dijkstra: [
    {
      label: '负权边反例（算错！）',
      hint: 'A→B=1, A→C=2, C→B=-5：Dijkstra 先定死 B=1，遇到负边无法回改，实际 A→C→B=-3',
      spec: 'A B 1\nA C 2\nC B -5\nB D 1\nC D 4',
    },
    {
      label: '菱形等权多路径',
      hint: '多条路径到达终点权重相同，观察优先队列出队顺序',
      spec: 'S A 2\nS B 2\nA T 3\nB T 3\nA B 1',
    },
  ],
  bellmanFord: [
    {
      label: '负权环触发报警',
      hint: 'B→C=2, C→D=-5, D→B=1 构成总权 -2 的负环，第 n 轮松弛必检出',
      spec: 'A B 2\nB C 2\nC D -5\nD B 1',
    },
  ],
  spfa: [
    {
      label: '负权可回改（正例）',
      hint: 'C→B=-5 更新了 B 的 dist 后，B 重新入队修正 D，弥补 Dijkstra 盲区',
      spec: 'A B 1\nA C 2\nC B -5\nB D 1\nC D 4',
    },
    {
      label: '负环拦截（cnt ≥ n）',
      hint: '沿着负环绕圈使入队松弛边数 cnt[v] ≥ n，触发负环终止',
      spec: 'A B 2\nB C 2\nC D -5\nD B 1',
    },
  ],
  kruskal: [
    {
      label: '含平行重边选最小',
      hint: 'A-B 存在权 1 与权 8 两条边，观察选走 1 后较重平行边被并查集跳过',
      spec: 'A B 1\nA B 8\nB C 3\nC D 2\nA D 6',
    },
  ],
  kmp: [
    {
      label: '周期串 next 回跳',
      hint: '在文本 aaaaab 里匹配 aaab，观察前缀函数如何连续不回退主串指针',
      spec: 'aaaaab\naaab',
    },
    {
      label: '经典 abababc',
      hint: '部分匹配后利用 next[j] 精准对齐重叠前后缀',
      spec: 'ababcabcabababd\nababd',
    },
  ],
  hashOpen: [
    {
      label: '二次探测死锁（表长 14 非质数）',
      hint: '表长非 4k+3 质数时，探测序列只覆盖约一半槽位便开始循环空转',
      spec: '14\n1 15 29 43 57 71 85',
    },
  ],
  coinChange: [
    {
      label: '贪心失效经典反例',
      hint: '面额 1,3,4 凑 6 元：贪心选 4+1+1 要 3 枚，DP 选 3+3 只需 2 枚',
      spec: '1 3 4\n6',
    },
    {
      label: '无解情况（凑不齐）',
      hint: '偶面额 2,4 无法凑出奇数金额 5，DP 表停留在 ∞',
      spec: '2 4\n5',
    },
  ],
  exgcd: [
    {
      label: '互质求逆元（35, 18）',
      hint: 'gcd(35, 18) = 1，回代得到模 18 下的逆元 17',
      spec: '35 18',
    },
    {
      label: '不互质无逆元（24, 18）',
      hint: 'gcd(24, 18) = 6 ≠ 1，可求出 24x+18y=6，但 mod 18 无逆元',
      spec: '24 18',
    },
  ],
}

const GENERIC_ARRAY_PRESETS: AlgoPreset[] = [
  {
    label: '全相等序列',
    hint: '检验相等元素下的比较开销与稳定性',
    arr: '25 25 25 25 25 25 25 25',
  },
  {
    label: '严格逆序',
    hint: '常用于触发排序/数据结构的最坏或满载路径',
    arr: '90 80 70 60 50 40 30 20 10',
  },
  {
    label: '锯齿振荡',
    hint: '大小交替波动，适合观察单调栈、双指针与堆调整',
    arr: '15 85 20 80 25 75 30 70',
  },
]

/** 获取指定算法的经典反例与边界快捷预设 */
export function getPresetsForAlgo(def: AlgoDef): AlgoPreset[] {
  const list = SPECIFIC_PRESETS[def.id]
  if (list) return list
  if (def.input === 'array' && !def.inputSpec && def.cat !== 'custom') {
    if (!def.maxN) return GENERIC_ARRAY_PRESETS
    // 通用预设固定 8~9 个元素，落到 maxN 更小的算法（permute=4 / huffman=6 /
    // avl=7 / binaryAnswer=8）上会被 runAlgoTrace *静默截断*，导致舞台顶栏的 n
    // 与输入面板「当前有效」的数字自相矛盾。此处按 maxN 预裁剪，序列形态特征不变。
    const cap = def.maxN
    return GENERIC_ARRAY_PRESETS.map((p) => ({
      ...p,
      arr: p.arr ? p.arr.split(/\s+/).slice(0, cap).join(' ') : p.arr,
    }))
  }
  return []
}
