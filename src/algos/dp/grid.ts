import type { AlgoDef } from '../types'
import { matrixSpec, tupleSpec } from '../inputSpecs'

/* -------------------------------- 路径 DP ------------------------------- */

const GP_CODE = [
  'int uniquePaths(int[][] g, int m, int n) {',
  '    int[][] dp = new int[m][n];',
  '    for (int i = 0; i < m; i++) {',
  '        for (int j = 0; j < n; j++) {',
  '            if (g[i][j] == 1) {            // 障碍格：0 条路',
  '                dp[i][j] = 0;',
  '                continue;',
  '            }',
  '            if (i == 0 && j == 0) { dp[i][j] = 1; continue; }',
  '            if (i == 0) { dp[i][j] = dp[0][j-1]; continue; }',
  '            if (j == 0) { dp[i][j] = dp[i-1][0]; continue; }',
  '            dp[i][j] = dp[i-1][j] + dp[i][j-1];  // 上加左',
  '        }',
  '    }',
  '    return dp[m-1][n-1];',
  '}',
]

export const gridPath: AlgoDef = {
  id: 'gridPath',
  name: '路径 DP（网格路径数）',
  cat: 'dp',
  blurb: '每格的方案数 = 上面一格 + 左边一格。边界只有一条路，所以初始化为 1。',
  code: GP_CODE,
  complexity: { time: 'O(mn)', space: 'O(mn)' },
  theory: (n) => n * n,
  input: 'scale',
  inputSpec: matrixSpec(
    '每行一行 0/1（0=可走，1=障碍），行数 ≤8、列数 ≤10，各行等长。留空使用内置示例。',
    '0 0 0 0 0\n0 1 0 0 0\n0 0 0 1 0\n0 0 0 0 0',
    { maxR: 8, maxC: 10, min: 0, max: 1 },
  ),
  notes: [
    {
      title: '为什么是「上加左」',
      body: '只能向右或向下走，那么到达 (i,j) 的最后一步只有两种可能：从 (i−1,j) 下来，或从 (i,j−1) 过来。两条来源的方案数相加即为本格方案数——这是所有路径 DP 的骨架。',
      exam: '408 与竞赛双重常见。带障碍时把障碍格置 0 即可；求最小路径和则把加法换成 min。',
    },
    {
      title: '边界为什么是 1 而不是 0',
      body: '第一行只能一直往右走，方案数恰好 1 种（不是 0 种）。写成 0 会导致整张表全 0，是最常见的初始化错误。',
    },
    {
      title: '空间可以压成一维',
      body: 'dp[i][j] 只依赖上一行同列和本行前一列，所以用一个一维数组从左到右覆盖即可，空间 O(n)。',
    },
  ],
  run(t, input) {
    const grid = input?.custom?.matrix as number[][] | undefined
    const m = grid ? grid.length : 4
    const n = grid ? grid[0].length : 5
    const blocked = (i: number, j: number) => !!grid && grid[i][j] === 1
    const hasObstacle = !!grid && grid.some((row) => row.some((x) => x === 1))
    const dp: number[][] = Array.from({ length: m }, () => new Array(n).fill(0))
    const mat = t.matrix('dp', m, n, {
      label: 'dp[i][j]：从左上角到 (i,j) 的路径数',
      rowLabels: Array.from({ length: m }, (_, i) => `行${i}`),
      colLabels: Array.from({ length: n }, (_, j) => `列${j}`),
      fill: null,
    })

    t.out(`路径 DP · ${m} × ${n} 网格，从左上到右下，只能向右/向下`)
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        t.line(4)
        t.vars({ i, j })
        if (blocked(i, j)) {
          t.line(5)
          dp[i][j] = 0
          t.vars({ i, j, dp: 0, obs: 1 })
          mat.cell(i, j, 0, 'dim')
          t.out(`  (${i},${j}) 是障碍格，路径数 = 0`)
          continue
        }
        if (i === 0 && j === 0) {
          t.line(9)
          dp[i][j] = 1
          t.vars({ i, j, dp: 1 })
          mat.cell(i, j, 1, 'ok')
          t.out('  (0,0) 是起点，方案数 = 1')
          continue
        }
        if (i === 0 || j === 0) {
          // 边界格无条件置 1 是错的：前面一旦有障碍，后面全被截断，只能继承前驱的 0
          t.line(i === 0 ? 10 : 11)
          const sr = i === 0 ? 0 : i - 1
          const sc = i === 0 ? j - 1 : 0
          dp[i][j] = dp[sr][sc]
          t.vars({ i, j, dp: dp[i][j] })
          if (dp[i][j] > 0) {
            mat.hi(sr, sc, 'cmp')
            mat.cell(i, j, dp[i][j], 'ok')
            t.out(`  (${i},${j}) 在边界上，继承前驱 (${sr},${sc}) 的 ${dp[i][j]} 条`)
            mat.hi(sr, sc, 'ok')
          } else {
            mat.cell(i, j, 0, 'dim')
            t.out(`  (${i},${j}) 在边界上，但前驱被障碍截断，路径数 = 0`)
          }
          continue
        }
        t.line(12)
        t.vars({ i, j, up: dp[i - 1][j], left: dp[i][j - 1] })
        dp[i][j] = dp[i - 1][j] + dp[i][j - 1]
        t.vars({ i, j, dp: dp[i][j] })
        mat.cell(i, j, dp[i][j], dp[i][j] > 0 ? 'ok' : 'dim')
        // 障碍来源格保留 dim（不盖成橙色），比较完立即还原，避免终帧整表橙
        const okUp = !blocked(i - 1, j)
        const okLeft = !blocked(i, j - 1)
        if (okUp) mat.hi(i - 1, j, 'cmp')
        if (okLeft) mat.hi(i, j - 1, 'cmp')
        t.cnt('转移')
        t.out(`  (${i},${j}) = 上 ${dp[i - 1][j]} + 左 ${dp[i][j - 1]} = ${dp[i][j]}`)
        if (okUp) mat.hi(i - 1, j, dp[i - 1][j] > 0 ? 'ok' : 'dim')
        if (okLeft) mat.hi(i, j - 1, dp[i][j - 1] > 0 ? 'ok' : 'dim')
      }
    }
    t.line(15)
    t.vars({ ans: dp[m - 1][n - 1] })
    mat.hi(m - 1, n - 1, dp[m - 1][n - 1] > 0 ? 'path' : 'dim')
    t.out(`答案 dp[${m - 1}][${n - 1}] = ${dp[m - 1][n - 1]} 条路径`)
    if (!hasObstacle)
      t.out(`验证：组合数 C(${m + n - 2}, ${m - 1}) = ${(() => {
        const f = (x: number): number => (x <= 1 ? 1 : x * f(x - 1))
        return f(m + n - 2) / (f(m - 1) * f(n - 1))
      })()}`)
  },
}

/* -------------------------------- 爬楼梯 -------------------------------- */

const ST_CODE = [
  'int climbStairs(int n) {',
  '    int[] dp = new int[n + 1];',
  '    dp[0] = 1;                  // 地面：不动也是一种走法',
  '    dp[1] = 1;                  // 1 级：只有迈 1 级',
  '    for (int i = 2; i <= n; i++)',
  '        dp[i] = dp[i-1] + dp[i-2];   // 最后一步迈 1 级 或 迈 2 级',
  '    return dp[n];',
  '}',
]

export const climbStairs: AlgoDef = {
  id: 'climb',
  name: '爬楼梯（最简线性 DP）',
  cat: 'dp',
  blurb: '每次迈 1 或 2 级，方案数就是斐波那契。线性 DP 的最小样板。',
  code: ST_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  theory: (n) => n,
  input: 'scale',
  inputSpec: tupleSpec(['台阶数 n'], '10', [[1, 40]]),
  notes: [
    {
      title: '从最后一步倒着想',
      body: '要走到第 i 级，最后一步要么是从 i−1 迈 1 级上来，要么是从 i−2 迈 2 级上来。所以 f(i) = f(i−1) + f(i−2)——这就是「按最后一步分类」的 DP 思路。',
      exam: '面试与笔试的入门题。变形：每次可迈 1/2/3 级就是三项递推；不能连续迈 2 级就加一维状态。',
    },
    {
      title: '空间可以压到 O(1)',
      body: '只依赖前两项，所以两个变量滚动即可。这也是斐波那契的通用优化，配合矩阵快速幂能把 O(n) 降到 O(log n)。',
    },
  ],
  run(t, input) {
    const args = input?.custom?.args as number[] | undefined
    const n = args?.[0] ?? 10
    const dp: (number | null)[] = new Array(n + 1).fill(null)
    const h = t.array('dp', dp.slice(), { label: 'dp[i]：走到第 i 级的方案数' })

    t.out(`爬楼梯 · 共 ${n} 级，每次迈 1 或 2 级`)
    t.quiz({
      q: '为什么方法数是斐波那契？「最后一步」的分类起了什么作用？',
      options: ['最后一步只能从 n−1 迈 1 阶或从 n−2 迈 2 阶——两类不重不漏', '楼梯有 fibonacci 阶', '递归深度是 n'],
      answer: 0,
      hint: 'f(n) = f(n−1) + f(n−2)，正是按「最后一步」划分状态。',
    })
    t.line(3)
    h.set(0, 1)
    t.vars({ i: 0, dp: 1 })
    h.hi(0, 'ok') // setv 自带 swap 语义（写入），初始值补 ok 与后续格一致
    t.out('dp[0] = 1（不动也算一种）')
    t.line(4)
    h.set(1, 1)
    t.vars({ i: 1, dp: 1 })
    h.hi(1, 'ok')
    t.out('dp[1] = 1')
    for (let i = 2; i <= n; i++) {
      t.line(6)
      const v = Number(h.a[i - 1]) + Number(h.a[i - 2])
      t.vars({ i, v })
      h.set(i, v)
      h.hi(i, 'ok')
      h.ptr('i', i)
      t.cnt('转移')
      t.out(`dp[${i}] = dp[${i - 1}] + dp[${i - 2}] = ${h.a[i - 1]} + ${h.a[i - 2]} = ${v}`)
    }
    t.line(7)
    t.vars({ ans: h.a[n] })
    h.ptr('i', null)
    t.out(`答案：走到第 ${n} 级有 ${h.a[n]} 种走法`)
    t.out('提示：这就是斐波那契数列，可用两个变量把空间压到 O(1)')
  },
}
