import type { AlgoDef } from '../types'
import { itemsSpec } from '../inputSpecs'

const CODE = [
  'int knapsack(int[] w, int[] v, int W) {',
  '    int n = w.length;',
  '    int[][] dp = new int[n + 1][W + 1];   // 前 i 件 / 容量 c 的最大价值',
  '    for (int i = 1; i <= n; i++) {',
  '        for (int c = 1; c <= W; c++) {',
  '            dp[i][c] = dp[i-1][c];           // 不选第 i 件',
  '            if (c >= w[i-1])                 // 容量够才考虑选',
  '                dp[i][c] = Math.max(dp[i][c],',
  '                          dp[i-1][c - w[i-1]] + v[i-1]);',
  '        }',
  '    }',
  '    return dp[n][W];',
  '}',
]

export const knapsack: AlgoDef = {
  id: 'knapsack',
  name: '0-1 背包',
  cat: 'dp',
  blurb: '每件物品选或不选，容量受限下最大化价值。二维 DP 表逐行填，可滚动成一维。',
  code: CODE,
  complexity: { time: 'O(nW)', space: 'O(nW)' },
  theory: (n) => n * 8,
  maxN: 8,
  input: 'scale',
  inputSpec: itemsSpec(
    '首行填背包容量 W，其后每行一件物品「w v」。留空使用内置示例。',
    '12\n2 3\n3 4\n4 5\n5 6',
    { maxW: 30, maxItems: 8 },
  ),
  notes: [
    {
      title: '状态与转移',
      body: 'dp[i][c] = max(dp[i-1][c], dp[i-1][c-w[i]] + v[i])。含义：前 i 件物品、容量不超过 c 时的最大价值。',
      exam: '408 数据结构题常以「背包」考动态规划填表过程，注意问的是「容量恰好为 c」还是「不超过 c」，两者边界不同。',
    },
    {
      title: '为什么内层循环必须倒序（一维写法）',
      body: '用 dp[c] = max(dp[c], dp[c-w]+v) 时，c 必须从 W 递减到 w。倒序保证 dp[c-w] 还是「上一行」的值；正序会变成完全背包（一件可拿多次）。',
      exam: '这是 408 和刷题的双重高频坑：倒序 = 0-1 背包，正序 = 完全背包。',
    },
    {
      title: '空间优化到 O(W)',
      body: '每行只依赖上一行，可压缩成一维数组，空间从 O(nW) 降到 O(W)。代价是无法回溯具体选了哪些物品（要记录需另存决策）。',
    },
    {
      title: '变体辨析',
      body: '完全背包（无限件）内层正序；多重背包（有限件）用二进制拆分或单调队列；分组背包外循环组、内循环容量倒序。',
    },
  ],
  run(t, input) {
    const customItems = input?.custom?.items as { w: number; v: number }[] | undefined
    const W = (input?.custom?.cap as number | undefined) ?? 12
    const w: number[] = []
    const v: number[] = []
    if (customItems?.length) {
      for (const it of customItems) {
        w.push(it.w)
        v.push(it.v)
      }
    } else {
      const n0 = Math.max(3, Math.min(8, input.arr.length))
      for (let i = 0; i < n0; i++) {
        w.push(((i * 5 + 3) % 6) + 1)
        v.push(((i * 7 + 4) % 11) + 2)
      }
    }
    const n = w.length
    t.out(`0-1 背包 · ${n} 件物品 · 容量 W = ${W}`)
    t.out(`重量 w = [${w.join(', ')}]`)
    t.out(`价值 v = [${v.join(', ')}]`)

    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(W + 1).fill(0))
    const m = t.matrix('dp', n + 1, W + 1, {
      label: 'DP 表 dp[i][c]',
      rowLabels: Array.from({ length: n + 1 }, (_, i) => (i === 0 ? '0' : `i${i}`)),
      colLabels: Array.from({ length: W + 1 }, (_, c) => String(c)),
      fill: 0,
      title: '行 = 前 i 件物品，列 = 容量 c',
    })

    // 比较来源格用 'cmp' 临时提亮，下一个格子开始时撤掉并恢复 'ok'：
    // 不清就会在终帧留下满屏橙色（旧代码还混用了语义不符的 'pivot'）
    let cmpCells: [number, number][] = []
    const clearCmp = () => {
      for (const [r, c] of cmpCells) m.hi(r, c, 'ok')
      cmpCells = []
    }
    const markCmp = (r: number, c: number) => {
      m.hi(r, c, 'cmp')
      cmpCells.push([r, c])
    }

    for (let i = 1; i <= n; i++) {
      for (let c = 1; c <= W; c++) {
        clearCmp()
        t.line(5)
        t.vars({ i, c })
        m.hi(i, c, 'active')
        t.line(6)
        dp[i][c] = dp[i - 1][c]
        t.vars({ i, c, keep: dp[i][c] })
        m.cell(i, c, dp[i][c])
        t.line(7)
        if (c >= w[i - 1]) {
          t.line(8)
          markCmp(i - 1, c)
          markCmp(i - 1, c - w[i - 1])
          t.cnt('比较')
          const cand = dp[i - 1][c - w[i - 1]] + v[i - 1]
          t.vars({ i, c, take: cand, keep: dp[i][c] })
          if (cand > dp[i][c]) {
            dp[i][c] = cand
            t.vars({ i, c, dp: cand })
            m.cell(i, c, dp[i][c], 'ok')
            t.out(`dp[${i}][${c}] 选第 ${i} 件更优 → ${cand}`)
          }
        }
        m.hi(i, c, 'ok')
      }
    }
    clearCmp()
    t.line(12)
    t.vars({ ans: dp[n][W] })
    m.hi(n, W, 'ok')
    t.out(`最优解 dp[${n}][${W}] = ${dp[n][W]}`)
  },
}
