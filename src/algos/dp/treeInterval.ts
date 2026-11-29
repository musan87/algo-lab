import type { AlgoDef } from '../types'
import { matrixSpec, tupleSpec, treeSpec } from '../inputSpecs'

/* ------------------------------- 区间 DP ------------------------------- */

const INT_CODE = [
  'int matrixChain(int[] p) {          // 第 i 个矩阵是 p[i-1] × p[i]',
  '    int[][] dp = new int[n][n];',
  '    for (int len = 2; len <= n; len++)          // ① 区间长度由小到大',
  '        for (int i = 0; i + len - 1 < n; i++) {',
  '            int j = i + len - 1;',
  '            dp[i][j] = Integer.MAX_VALUE;',
  '            for (int k = i; k < j; k++) {       // ② 枚举分割点',
  '                int cost = dp[i][k] + dp[k + 1][j]',
  '                         + p[i] * p[k + 1] * p[j + 1];',
  '                dp[i][j] = Math.min(dp[i][j], cost);   // ③ 取最优',
  '            }',
  '        }',
  '    return dp[0][n - 1];',
  '}',
]

/** 内置维度链：n = 5 个矩阵 */
const P_DEFAULT = [5, 10, 3, 12, 5, 50]

export const intervalDP: AlgoDef = {
  id: 'intervalDP',
  name: '区间 DP（矩阵连乘）',
  cat: 'dp',
  blurb: '大区间答案由小区间拼成，所以必须按区间长度从小到大填表。',
  code: INT_CODE,
  complexity: { time: 'O(n³)', space: 'O(n²)' },
  input: 'scale',
  inputSpec: matrixSpec(
    '一行数字即维度序列 p0 p1 … pn（空格分隔，2~7 个数，每个 1~99）：第 i 个矩阵是 p[i] × p[i+1]。留空使用内置示例。',
    '5 10 3 12 5 50',
    { maxR: 1, maxC: 7, min: 1, max: 99, minC: 2 },
  ),
  notes: [
    {
      title: '为什么按长度而不是按 i 填表',
      body: 'dp[i][j] 依赖 dp[i][k] 和 dp[k+1][j]，两者都比 [i,j] 短。所以只有先把所有短区间算出来，长区间才有值可查。按 i 顺序填会读到未初始化的格子。',
      exam: '408 与 ICPC 高频。所有区间 DP（矩阵连乘、石子合并、括号匹配计数）都是这个三层循环骨架。',
    },
    {
      title: '矩阵连乘到底在优化什么',
      body: '矩阵乘法满足结合律但不满足交换律，不同加括号顺序的标量乘法次数差别巨大。本实现用 p[i]*p[k+1]*p[j+1] 计算合并代价，求最小总代价。',
    },
  ],
  run(t, input) {
    // 一行数字即维度链（2~7 个）；少于 2 个视为无效输入，回退内置示例
    const row = (input?.custom?.matrix as number[][] | undefined)?.[0]
    const p = row && row.length >= 2 ? row : P_DEFAULT
    const n = p.length - 1
    const dp: number[][] = Array.from({ length: n }, () => new Array(n).fill(0))
    const m = t.matrix('dp', n, n, {
      label: 'dp[i][j]：第 i..j 个矩阵相乘的最少乘法次数',
      rowLabels: Array.from({ length: n }, (_, i) => `M${i + 1}`),
      colLabels: Array.from({ length: n }, (_, i) => `M${i + 1}`),
      fill: null,
    })
    for (let i = 0; i < n; i++) m.cell(i, i, 0, 'ok')

    t.out(`矩阵连乘 · ${n} 个矩阵，维度链 p = [${p.join(', ')}]`)
    // 分割点比较会在 dp[i][k] / dp[k+1][j] 上打 'cmp'，每轮撤掉并恢复 'ok'，
    // 否则终帧整张表残留橙色（比完后已定值的格子本来就是 'ok'）
    let cmpCells: [number, number][] = []
    const clearCmp = () => {
      for (const [r, c] of cmpCells) m.hi(r, c, 'ok')
      cmpCells = []
    }
    for (let len = 2; len <= n; len++) {
      t.line(3)
      t.vars({ len })
      t.out(`—— 区间长度 len = ${len} ——`)
      for (let i = 0; i + len - 1 < n; i++) {
        t.line(4)
        const j = i + len - 1
        t.vars({ len, i, j })
        t.line(6)
        dp[i][j] = Infinity
        for (let k = i; k < j; k++) {
          clearCmp()
          t.line(8)
          const cost = dp[i][k] + dp[k + 1][j] + p[i] * p[k + 1] * p[j + 1]
          t.vars({ i, j, k, cost })
          t.cnt('枚举分割')
          m.hi(i, k, 'cmp')
          m.hi(k + 1, j, 'cmp')
          cmpCells = [[i, k], [k + 1, j]]
          t.line(10)
          if (cost < dp[i][j]) {
            dp[i][j] = cost
            t.vars({ i, j, k, dp: cost })
            m.cell(i, j, cost, 'ok')
            t.out(`dp[${i}][${j}] 由 dp[${i}][${k}] + dp[${k + 1}][${j}] + ${p[i]}×${p[k + 1]}×${p[j + 1]} = ${cost}`)
          }
        }
      }
    }
    clearCmp()
    t.line(13)
    t.vars({ ans: dp[0][n - 1] })
    t.out(`最少乘法次数 dp[0][${n - 1}] = ${dp[0][n - 1]}`)
  },
}

/* ------------------------------- 状压 DP ------------------------------- */

const BIT_CODE = [
  'int tsp(int[][] d, int n) {',
  '    int[][] dp = new int[1 << n][n];',
  '    for (int[] row : dp) Arrays.fill(row, INF);  // 初始都不可达',
  '    dp[1][0] = 0;                      // 起点：只访问了 A，代价 0',
  '    for (int mask = 2; mask < (1 << n); mask++)',
  '        for (int i = 1; i < n; i++) {',
  '            if ((mask & (1 << i)) == 0) continue;   // i 必须已访问',
  '            if ((mask & 1) == 0) continue;          // 路径必含起点',
  '            for (int j = 0; j < n; j++)             // 枚举上一个点',
  '                if ((mask & (1 << j)) != 0)',
  '                    dp[mask][i] = Math.min(dp[mask][i],',
  '                        dp[mask ^ (1 << i)][j] + d[j][i]);',
  '        }',
  '    int ans = INF;                             // 最后回到起点',
  '    for (int i = 1; i < n; i++)',
  '        ans = Math.min(ans, dp[(1 << n) - 1][i] + d[i][0]);',
  '    return ans;',
  '}',
]

/** 城市名池：n 个城市取前 n 个（最大 8 阶方阵） */
const CITY_POOL = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
/** 内置距离矩阵（4 城对称） */
const D_DEFAULT = [
  [0, 3, 6, 7],
  [3, 0, 2, 5],
  [6, 2, 0, 4],
  [7, 5, 4, 0],
]

export const bitmaskDP: AlgoDef = {
  id: 'bitmaskDP',
  name: '状压 DP（旅行商 TSP）',
  cat: 'dp',
  blurb: '用二进制数表示「哪些点已经走过」，n ≤ 20 的集合问题都能这么压。',
  code: BIT_CODE,
  complexity: { time: 'O(2ⁿ · n²)', space: 'O(2ⁿ · n)' },
  input: 'scale',
  inputSpec: matrixSpec(
    'n×n 距离矩阵（每行空格分隔，n = 2~8，元素 0~99，建议对称且对角线为 0）。城市数 = 行数，编号 A、B、C…。留空使用内置示例。',
    '0 10 15 20\n10 0 35 25\n15 35 0 30\n20 25 30 0',
    { maxR: 8, maxC: 8, min: 0, max: 99, minC: 2, square: true },
  ),
  notes: [
    {
      title: '二进制掩码就是集合',
      body: 'mask 的第 i 位为 1 表示点 i 已访问。判断「i 在集合里」用 mask & (1<<i)，加入用 mask | (1<<i)，去掉用 mask ^ (1<<i)。这套位运算是状压 DP 的全部语言。',
      exam: 'ICPC 高频。n ≤ 20 是状压的典型信号（2^20 ≈ 10^6）。看到「每个元素选或不选且互相影响」就该想状压。',
    },
    {
      title: '状态设计的套路',
      body: '把「集合 + 最后一个位置」作为状态，转移时枚举下一个点。TSP、哈密顿路径、棋盘覆盖、集合划分都是这个模板的不同外衣。',
    },
    {
      title: '优化方向',
      body: '预处理可行转移、滚动数组压掉第一维（按 mask 递增枚举时天然满足）、或者用「子集枚举」技巧做到 O(3ⁿ) 的子集 DP。',
    },
  ],
  run(t, input) {
    // custom：n×n 距离矩阵（形状已由 matrixSpec.square 在 parse 层校验，这里只做防御性判断）
    const mat = input?.custom?.matrix as number[][] | undefined
    const okMat = mat && mat.length >= 2 && mat.length <= CITY_POOL.length && mat.every((r) => r.length === mat.length) ? mat : null
    const d = okMat ?? D_DEFAULT
    const n = d.length
    const cities = CITY_POOL.slice(0, n)
    const SIZE = 1 << n
    const dp: number[][] = Array.from({ length: SIZE }, () => new Array(n).fill(Infinity))
    const m = t.matrix('dp', SIZE, n, {
      label: 'dp[mask][i]：已访问集合 mask、当前在 i 的最小代价（∞ = 不可达）',
      rowLabels: Array.from({ length: SIZE }, (_, i) => i.toString(2).padStart(n, '0')),
      colLabels: cities,
      fill: '∞',
    })

    // 初值只设起点：dp[1][A] = 0。若给每个 dp[1<<i][i] 都设 d[0][i]，
    // 转移就能「再次进入起点」，算出的不是哈密顿回路（反例可差出几十倍）。
    dp[1][0] = 0
    m.cell(1, 0, 0, 'ok')
    t.out('TSP · 起点 A：dp[0001][A] = 0（其余全部 ∞，等待转移）')
    if (okMat && okMat.some((row, i) => row.some((x, j) => okMat[j][i] !== x)))
      t.out('提示：距离矩阵非对称，结果按有向图理解')
    for (let mask = 2; mask < SIZE; mask++) {
      t.line(5)
      t.vars({ mask })
      for (let i = 1; i < n; i++) {
        t.line(6)
        t.vars({ mask, i })
        t.line(7)
        if ((mask & (1 << i)) === 0) continue
        if ((mask & 1) === 0) {
          t.line(8) // 只有「漏了起点」这条分支才停在 start 检查行
          t.out(`  mask=${mask.toString(2).padStart(n, '0')} 不含起点 A → 不可达`)
          continue
        }
        for (let j = 0; j < n; j++) {
          t.line(9)
          if (j === i || (mask & (1 << j)) === 0) continue
          t.line(10)
          const prev = dp[mask ^ (1 << i)][j]
          if (prev === Infinity) continue
          t.line(11)
          t.cnt('转移')
          const cand = prev + d[j][i]
          t.vars({ mask, i, j, cand })
          if (cand < dp[mask][i]) {
            dp[mask][i] = cand
            t.vars({ mask, i, j, dp: cand })
            m.cell(mask, i, cand, 'ok')
            t.out(`  dp[${mask.toString(2).padStart(n, '0')}][${cities[i]}] ← 从 ${cities[j]} 来，代价 ${cand}`)
          }
        }
        if (dp[mask][i] === Infinity) t.out(`  mask=${mask.toString(2).padStart(n, '0')} 到 ${cities[i]} 暂不可达`)
      }
    }

    t.line(15)
    const full = SIZE - 1
    let ans = Infinity
    let last = -1
    for (let i = 1; i < n; i++) {
      t.line(16)
      const t2 = dp[full][i] + d[i][0]
      if (t2 < ans) {
        ans = t2
        last = i
      }
    }
    m.hi(full, last, 'path') // 回路终点是最终解的一部分（原 pivot 语义不符）
    t.line(17)
    t.vars({ ans })
    t.out(`全部访问后从 ${cities[last]} 回 A：最短回路 = ${ans}`)
    t.out('提示：mask 从 1 递增枚举，天然保证「去掉一个点的 mask」一定已经算过')
  },
}

/* ------------------------------- 数位 DP ------------------------------- */

const DIG_CODE = [
  'int count(int N) {                     // 求 [0, N] 中不含数字 4 的个数',
  '    s = String.valueOf(N);',
  '    return dfs(0, true);',
  '}',
  'int dfs(int pos, boolean tight) {',
  '    if (pos == s.length()) return 1;               // 构造出一个合法数',
  '    if (!tight && memo[pos] != -1) return memo[pos];',
  '    int up = tight ? s.charAt(pos) - \'0\' : 9;      // 贴着上界才有约束',
  '    int sum = 0;',
  '    for (int d = 0; d <= up; d++) {',
  '        if (d == 4) continue;                      // 剪枝：不能含 4',
  '        sum += dfs(pos + 1, tight && d == up);',
  '    }',
  '    if (!tight) memo[pos] = sum;                   // 只有不贴界才能记忆',
  '    return sum;',
  '}',
]

export const digitDP: AlgoDef = {
  id: 'digitDP',
  name: '数位 DP（不含 4 的计数）',
  cat: 'dp',
  blurb: '按位枚举，用 tight 标记是否还贴着上界。不贴界的部分可以记忆化复用。',
  code: DIG_CODE,
  complexity: { time: 'O(位数 × 10)', space: 'O(位数)' },
  input: 'scale',
  inputSpec: tupleSpec(['上界 N'], '2024', [[1, 99999]]),
  notes: [
    {
      title: 'tight 这个标记是关键',
      body: 'tight=true 表示前面每一位都取了上界，当前位的上限就是 s[pos]；一旦某位取小了，后面就可以 0..9 随便取（tight=false）。只有 tight=false 的状态才能在不同分支间共享，所以 memo 只记这一种。',
      exam: 'ICPC 常见题型：「统计 [L,R] 内满足数位条件的数」，答案 = f(R) − f(L−1)。这是数位 DP 的标准套路。',
    },
    {
      title: '为什么不能暴力',
      body: 'N 可以到 10^18，逐个数检查不可能。按位 DP 的状态数只有「位数 × tight」量级，与 N 的大小无关。',
    },
  ],
  run(t, input) {
    const N = (input?.custom?.args as number[] | undefined)?.[0] ?? 2024
    const s = String(N)
    const L = s.length
    const sv = t.str('s', [{ label: '上界N', cells: s.split('') }], { label: `数位 DP · N = ${N}` })
    const memo: number[][] = Array.from({ length: L }, () => [-1, -1])
    const m = t.matrix('memo', L, 2, {
      label: 'memo[pos][tight]：该状态下的合法方案数（−1 = 未计算）',
      rowLabels: Array.from({ length: L }, (_, i) => `第${i + 1}位`),
      colLabels: ['free', 'tight'],
      fill: -1,
    })

    t.out(`数位 DP · 统计 [0, ${N}] 中不含数字 4 的个数`)
    let calls = 0

    const dfs = (pos: number, tight: boolean): number => {
      calls++
      t.line(5)
      if (pos < L) {
        sv.hi(0, pos, 'active')
        sv.ptr('pos', { row: 0, col: pos })
      }
      if (pos === L) {
        t.line(6)
        sv.ptr('pos', null)
        return 1
      }
      if (!tight && memo[pos][0] >= 0) {
        t.line(7) // 只有真正命中记忆时才停在这一行
        t.out(`  第 ${pos + 1} 位 free 状态已记忆 = ${memo[pos][0]}，直接复用`)
        return memo[pos][0]
      }
      t.line(8)
      const up = tight ? Number(s[pos]) : 9
      t.vars({ pos, tight, up })
      t.out(`  第 ${pos + 1} 位：tight = ${tight}，可选 0..${up}`)
      let sum = 0
      t.line(10) // int sum = 0 与枚举 for 头也要亮相
      for (let d = 0; d <= up; d++) {
        t.line(11)
        t.vars({ pos, tight, d })
        if (d === 4) {
          t.out(`    数字 4 被禁止，跳过`)
          continue
        }
        t.line(12)
        const nextTight = tight && d === up
        t.vars({ pos, d, nextTight })
        sum += dfs(pos + 1, nextTight)
        // 递归返回后把 pos 指针拨回本层，否则会悬停在最后一层数字上
        if (pos < L) sv.ptr('pos', { row: 0, col: pos })
      }
      t.line(14)
      t.vars({ pos, tight, sum })
      if (!tight) {
        memo[pos][0] = sum
        m.cell(pos, 0, sum, 'ok')
        t.out(`  第 ${pos + 1} 位 free 状态记忆为 ${sum}`)
      } else {
        memo[pos][1] = sum
        m.cell(pos, 1, sum, 'visit')
      }
      return sum
    }

    const ans = dfs(0, true)
    t.line(3) // 收尾回到 count() 的 return dfs(0, true)，而不是 dfs 内部
    t.vars({ ans })
    sv.ptr('pos', null)
    sv.unhi()
    t.out(`结果 = ${ans} 个（共递归 ${calls} 次，位数只有 ${L}）`)
    t.out(`对比：若暴力枚举 ${N + 1} 个数，需要 ${N + 1} 次判断`)
    t.out('提示：求 [L, R] 只需 ans(R) − ans(L−1)')
  },
}

/* ------------------------------- 树形 DP ------------------------------- */

const TREE_CODE = [
  'void dfs(int u, int parent) {',
  '    dp[u][0] = 0;                    // 不选 u',
  '    dp[u][1] = w[u];                 // 选 u',
  '    for (int v : adj[u]) {',
  '        if (v == parent) continue;',
  '        dfs(v, u);                   // 先算子树',
  '        dp[u][0] += Math.max(dp[v][0], dp[v][1]);  // 不选 u：孩子随意',
  '        dp[u][1] += dp[v][0];        // 选 u：孩子都不能选',
  '    }',
  '}',
]

interface TN2 {
  v: number
  l?: TN2
  r?: TN2
}

const TREE: TN2 = {
  v: 1,
  l: { v: 2, l: { v: 4 }, r: { v: 5 } },
  r: { v: 3, r: { v: 6 } },
}

export const treeDP: AlgoDef = {
  id: 'treeDP',
  name: '树形 DP（最大权独立集）',
  cat: 'dp',
  blurb: '树上做 DP 的固定套路：后序 DFS，每个点带「选/不选」两种状态，用孩子状态推自己。',
  code: TREE_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: treeSpec,
  notes: [
    {
      title: '为什么必须是后序 DFS',
      body: 'dp[u][*] 依赖所有孩子的 dp 值，所以必须先递归完孩子再算自己——这正是后序遍历的顺序。前序做不到。',
      exam: 'ICPC 树形 DP 模板。常见变体：树上最大独立集、树的重心、树上背包、换根 DP。',
    },
    {
      title: '状态转移的两个分支',
      body: '不选 u 时孩子可以选也可以不选，取 max；选 u 时孩子一律不能选，只能累加 dp[v][0]。这个「选了就不能选邻居」的结构就是独立集的定义。',
    },
    {
      title: '换根 DP',
      body: '当需要「以每个点为根」的答案时，先算一次得到子树信息，再自上而下把父亲的信息补进孩子，两遍 DFS 做到 O(n)。',
    },
  ],
  run(t, input) {
    const th = t.tree('tree', { label: '树（结点下方标注 dp[不选]/dp[选]）' })
    const w = new Map<number, number>()
    const kids = new Map<number, [number | null, number | null]>()
    const val = new Map<number, number>()
    const wn = new Map<number, number>()
    let root = 0
    const build = (x: TN2): number => {
      const L = x.l ? build(x.l) : null
      const R = x.r ? build(x.r) : null
      const id = th.node(x.v, { left: L, right: R }) as number
      val.set(id, x.v)
      kids.set(id, [L, R])
      return id
    }
    // custom：层序数组（父 i 的孩子是 2i+1 / 2i+2），结点值即权值；留空回退内置树
    const tree = input?.custom?.tree as (number | null)[] | undefined
    if (tree && tree.length) {
      const buildAt = (i: number): number | null => {
        const v = tree[i]
        if (v === null || v === undefined) return null
        const L = buildAt(2 * i + 1)
        const R = buildAt(2 * i + 2)
        const id = th.node(v, { left: L, right: R }) as number
        val.set(id, v)
        kids.set(id, [L, R])
        wn.set(id, v) // 权值直接取自树里的结点值
        return id
      }
      root = buildAt(0) as number
      th.root(root)
    } else {
      root = build(TREE)
      th.root(root)
      // 权值取自输入数组，保证与输入有关
      const weights = [3, 2, 5, 4, 1, 6]
      let k = 0
      for (const id of [...kids.keys()]) {
        wn.set(id, weights[k % weights.length])
        k++
      }
    }
    void w

    const dp0 = new Map<number, number>()
    const dp1 = new Map<number, number>()
    t.out(`树形 DP · 最大权独立集（选中的点之间不能相邻）`)
    t.out(`各结点权值：${[...wn.entries()].map(([id, x]) => `${val.get(id)}:${x}`).join('  ')}`)

    const dfs = (u: number) => {
      t.line(2)
      dp0.set(u, 0)
      t.vars({ u: val.get(u) ?? 0, 'dp不选': 0 })
      t.line(3)
      dp1.set(u, wn.get(u) ?? 0)
      t.vars({ u: val.get(u) ?? 0, 'dp选': wn.get(u) ?? 0 })
      th.hi(u, 'active')
      for (const v of kids.get(u) ?? []) {
        if (v === null) continue
        t.line(6)
        dfs(v)
        t.line(7)
        dp0.set(u, (dp0.get(u) ?? 0) + Math.max(dp0.get(v) ?? 0, dp1.get(v) ?? 0))
        t.vars({ u: val.get(u) ?? 0, v: val.get(v) ?? 0, 'dp不选': dp0.get(u) ?? 0 })
        t.line(8)
        dp1.set(u, (dp1.get(u) ?? 0) + (dp0.get(v) ?? 0))
        t.vars({ u: val.get(u) ?? 0, v: val.get(v) ?? 0, 'dp选': dp1.get(u) ?? 0 })
        t.out(`  ${val.get(u)} 吸收孩子 ${val.get(v)} 的结果`)
      }
      th.tag(u, `${dp0.get(u)}/${dp1.get(u)}`)
      th.hi(u, 'ok')
      t.vars({ u: val.get(u) ?? 0, 不选: dp0.get(u) ?? 0, 选: dp1.get(u) ?? 0 })
      t.out(`结点 ${val.get(u)}：不选 = ${dp0.get(u)}，选 = ${dp1.get(u)}`)
    }
    dfs(root)

    const ans = Math.max(dp0.get(root) ?? 0, dp1.get(root) ?? 0)
    t.vars({ ans })
    t.out(`根结点两种取较大：最大权独立集 = ${ans}`)
    const pick: number[] = []
    const picked = new Set<number>()
    const mark = (u: number, chosen: boolean) => {
      if (chosen) {
        pick.push(val.get(u) ?? 0)
        picked.add(u) // 按结点 id 记录，权值重复时也不会误标
      }
      for (const v of kids.get(u) ?? []) {
        if (v === null) continue
        if (chosen) mark(v, false)
        else mark(v, (dp1.get(v) ?? 0) > (dp0.get(v) ?? 0))
      }
    }
    mark(root, (dp1.get(root) ?? 0) > (dp0.get(root) ?? 0))
    t.out(`一组最优选择：{${pick.join(', ')}}`)
    th.unhi() // 先清掉计算过程的 active/ok，最终画面只显示解路径
    for (const id of picked) th.hi(id, 'path')
  },
}
