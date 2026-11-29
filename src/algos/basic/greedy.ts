import type { AlgoDef } from '../types'
import { coinsSpec, intervalsSpec } from '../inputSpecs'

/* ------------------------------- 区间调度 ------------------------------- */

const IS_CODE = [
  'int maxActivities(int[][] a) {   // a[i] = {start, end}',
  '    sortByEnd(a);                // 关键：按【结束时间】升序',
  '    int cnt = 0, lastEnd = -INF;',
  '    for (int[] it : a) {',
  '        if (it.start >= lastEnd) {   // 与已选区间不冲突',
  '            pick(it);',
  '            lastEnd = it.end;        // 更新占用到的时刻',
  '            cnt++;',
  '        }',
  '    }',
  '    return cnt;',
  '}',
]

export const intervalSchedule: AlgoDef = {
  id: 'intervalSched',
  name: '区间调度（贪心）',
  cat: 'basic',
  blurb: '按结束时间排序，能选就选。结束越早，给后面留的余地越大——这是贪心的正确性来源。',
  code: IS_CODE,
  complexity: { time: 'O(n log n)', space: 'O(1)' },
  theory: (n) => n * Math.log2(Math.max(2, n)),
  input: 'scale',
  inputSpec: intervalsSpec,
  notes: [
    {
      title: '为什么按结束时间而不是开始时间',
      body: '按开始时间贪心会出错：[1,10] 先被选中后，后面 9 个短区间全被挤掉；而按结束时间排序，会先选 [2,3] 这类早结束的，最大化剩余空间。这是贪心「交换论证」的经典例子。',
      exam: 'ICPC 与笔试高频。要求「最多数量的不重叠区间」用结束时间排序；要求「最少区间覆盖整段」则按开始排序并向最远延伸。',
    },
    {
      title: '和区间 DP 的区别',
      body: '区间调度是「选最多的互不重叠区间」，贪心可解；若每个区间有权重求最大权独立集，贪心失效，要转成区间 DP 或按右端点排序后二分 + DP。',
    },
  ],
  run(t, input) {
    const customIv = input?.custom?.intervals as [number, number][] | undefined
    const raw: [number, number][] =
      customIv && customIv.length
        ? customIv.map(([s, e]) => [s, e] as [number, number])
        : [
            [1, 4],
            [3, 5],
            [0, 6],
            [5, 7],
            [3, 9],
            [5, 9],
            [6, 10],
            [8, 11],
            [8, 12],
            [2, 14],
          ]
    const m = t.matrix('its', raw.length, 2, {
      label: '活动区间表（按输入顺序展示；处理顺序按结束时间升序，行号 a1..an 即原输入序号）',
      rowLabels: raw.length
        ? Array.from({ length: raw.length }, (_, i) => `a${i + 1}`)
        : [],
      colLabels: ['开始', '结束'],
      values: raw.map(([s, e]) => [s, e]),
    })

    t.out(`区间调度 · ${raw.length} 个活动，选尽量多互不重叠的`)
    t.line(2)
    // 排序时必须带上原始行号：表格按输入顺序建，高亮若用排序后的下标 i 会打到别的行上
    // 结束时间相同再按开始时间升序：否则 [5,5] 会排到 [2,5] 前面被优先选中，丢掉一解
    const sorted = raw.map((v, i) => ({ v, i })).sort((a, b) => a.v[1] - b.v[1] || a.v[0] - b.v[0])
    t.out(
      `按结束时间排序：${sorted.map(({ v, i }) => `[${v[0]},${v[1]}](a${i + 1})`).join(' ')}`,
    )

    let cnt = 0
    let lastEnd = -Infinity
    const picked: string[] = []
    for (let k = 0; k < sorted.length; k++) {
      const { v: cur, i } = sorted[k]
      const [s, e] = cur
      t.line(4)
      t.vars({ i, s, e, cnt, lastEnd: lastEnd === -Infinity ? null : lastEnd })
      if (s >= lastEnd) {
        t.line(6)
        cnt++
        picked.push(`[${s},${e}]`)
        t.vars({ i, s, e, cnt })
        m.hi(i, 0, 'ok')
        m.hi(i, 1, 'ok')
        t.out(`选中 [${s},${e}]（开始 ${s} ≥ 上一个结束 ${lastEnd === -Infinity ? '−∞' : lastEnd}）`)
        t.line(7)
        lastEnd = e
        t.vars({ cnt, lastEnd })
      } else {
        t.vars({ i, s, lastEnd })
        m.hi(i, 0, 'dim')
        m.hi(i, 1, 'dim')
        t.out(`跳过 [${s},${e}]（开始 ${s} < 上一个结束 ${lastEnd}，会重叠）`)
      }
    }
    t.line(11)
    t.vars({ cnt })
    t.out(`最多可选 ${cnt} 个：${picked.join(' ')}`)
    t.out(
      `注意：表里按输入原顺序展示（行号 a1..an 是原输入序号），处理顺序按结束时间——先被考虑的是 a${sorted[0].i + 1}：[${sorted[0].v[0]},${sorted[0].v[1]}]`,
    )
  },
}

/* --------------------------------- 找零 --------------------------------- */

const CC_CODE = [
  'int coinGreedy(int[] c, int W) {   // c 已按面值降序',
  '    int cnt = 0;',
  '    for (int v : c) {',
  '        cnt += W / v;         // 尽量用大面值',
  '        W %= v;               // 剩下的用更小面值',
  '    }',
  '    return W == 0 ? cnt : -1;',
  '}',
]

export const coinChange: AlgoDef = {
  id: 'coinChange',
  name: '找零（贪心 vs DP）',
  cat: 'basic',
  blurb: '贪心「尽量用大面值」在部分面值组合下会给出非最优解——这里用一个反例说明为什么必须用 DP。',
  code: CC_CODE,
  complexity: { time: 'O(k) 贪心 / O(Wk) DP', space: 'O(W)' },
  theory: (n) => n * 2,
  input: 'scale',
  inputSpec: coinsSpec,
  notes: [
    {
      title: '贪心什么时候会错',
      body: '面值 {1, 5, 11} 找 15 元：贪心先拿 11，剩下 4 个 1，共 5 枚；而最优是 3 枚 5 元。原因是「大面值用得尽」这个直觉在这里失效了。人民币面值系统（1,2,5,10…）恰好满足贪心性质，所以日常找零可行。',
      exam: '高频判断题：「任意面值组合下贪心都能求最优找零吗」——不能。要最优必须用完全背包式的 DP。',
    },
    {
      title: 'DP 的转移',
      body: 'dp[0]=0，dp[i] = min(dp[i−v] + 1) 对所有面值 v ≤ i。这就是「完全背包求最小物品数」，与面值顺序无关、永远最优。',
    },
  ],
  run(t, input) {
    const customCoins = input?.custom?.coins as number[] | undefined
    const customAmount = input?.custom?.amount as number | undefined
    // 贪心要求面值降序（coinsSpec 不保证顺序），DP 与顺序无关
    const coins = [...(customCoins && customCoins.length ? customCoins : [11, 5, 1])].sort((x, y) => y - x)
    const W = customAmount ?? 15
    const ch = t.array('c', coins.slice(), { label: '硬币面值（降序）' })
    const dh = t.array(
      'dp',
      new Array(W + 1).fill(null),
      { label: 'dp[i]：凑出 i 元的最少硬币数' },
    )
    void ch

    t.out(`找零 · 面值 [${coins.join(', ')}]，目标 ${W} 元`)

    // 贪心
    let rest = W
    let greedy = 0
    const used: string[] = []
    t.out('—— 贪心策略 ——')
    for (const v of coins) {
      t.line(4)
      const n = Math.floor(rest / v)
      t.vars({ v, rest, take: n, cnt: greedy })
      if (n > 0) {
        greedy += n
        used.push(`${v}×${n}`)
        t.out(`  用 ${n} 枚 ${v} 元，剩余 ${rest - n * v}`)
      }
      t.line(5)
      rest %= v
      t.vars({ v, rest, cnt: greedy })
    }
    t.line(7)
    t.vars({ W, cnt: greedy })
    t.out(
      `贪心结果：${greedy} 枚（${used.join(' + ') || '未取任何面值'}）` +
        (rest > 0 ? `，还剩 ${rest} 元凑不出来` : ''),
    )

    // DP
    t.out('—— DP 策略（完全背包）——')
    const dp: number[] = new Array(W + 1).fill(Infinity)
    dp[0] = 0
    dh.set(0, 0)
    dh.hi(0, 'ok') // set 会标 swap（写入橙），dp[0] 是已知边界，转成 ok
    for (let i = 1; i <= W; i++) {
      for (const v of coins) {
        if (i >= v && dp[i - v] + 1 < dp[i]) dp[i] = dp[i - v] + 1
      }
      dh.set(i, dp[i] === Infinity ? null : dp[i])
      // 不可达的 dp[i] = ∞ 不是「已就绪的答案」，标 dim 而不是 ok
      dh.hi(i, dp[i] === Infinity ? 'dim' : 'ok')
      t.cnt('转移')
    }
    const best = dp[W]
    t.out(best === Infinity ? `DP 结果：dp[${W}] = ∞（这些面额凑不出 ${W} 元）` : `DP 结果：dp[${W}] = ${best} 枚`)
    // 贪心的失败判据是「有剩余」而不是「比 DP 差」：贪心失败时往往根本凑不出，best 可能是 ∞，
    // 用 best < greedy 比较会把「贪心失败」误判成「恰好最优」
    t.out(
      best === Infinity
        ? '结论：面额组合无法凑出目标金额，贪心自然也不可行'
        : rest > 0
          ? `结论：贪心失败（还剩 ${rest} 元凑不出），必须用 DP 才能得到最优 ${best} 枚`
          : best < greedy
            ? `结论：贪心多用了 ${greedy - best} 枚，此处贪心不是最优，必须用 DP`
            : '结论：本例贪心恰好最优',
    )
  },
}
