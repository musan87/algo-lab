import type { AlgoDef } from '../types'
import { itemsSpec } from '../inputSpecs'

/* ------------------------------- 完全背包 ------------------------------- */

const CK_CODE = [
  'int completeKnapsack(int[] w, int[] v, int W) {',
  '    int[] dp = new int[W + 1];',
  '    for (int i = 0; i < w.length; i++) {',
  '        for (int c = w[i]; c <= W; c++) {     // 正序：允许重复取',
  '            dp[c] = Math.max(dp[c], dp[c - w[i]] + v[i]);',
  '        }',
  '    }',
  '    return dp[W];',
  '}',
]

export const completeKnapsack: AlgoDef = {
  id: 'completeKnapsack',
  name: '完全背包',
  cat: 'dp',
  blurb: '每件物品可取无限次。压成一维后内层循环必须正序——这正是它与 0-1 背包的唯一差别。',
  code: CK_CODE,
  complexity: { time: 'O(nW)', space: 'O(W)' },
  theory: (n) => n * 8,
  input: 'scale',
  inputSpec: itemsSpec(
    '首行填背包容量 W，其后每行一件物品「w v」（每件可无限次取）。留空使用内置示例。',
    '12\n2 3\n3 4\n4 5\n5 6',
    { maxW: 30, maxItems: 8 },
  ),
  notes: [
    {
      title: '正序 vs 倒序，只差一个方向',
      body: 'dp[c] 依赖 dp[c-w]。正序遍历时 dp[c-w] 已经是「本行已更新」的值，相当于允许再取一次该物品 → 完全背包。倒序时 dp[c-w] 还是上一行的值 → 每件最多取一次 → 0-1 背包。',
      exam: '408 与刷题双重必考：看清内层循环方向就能判断是哪种背包。',
    },
    {
      title: '为什么可以先枚举物品再枚举容量',
      body: '完全背包的一维写法对「物品循环在外、容量循环在内」和「容量在外、物品在内」是等价的（因为是无限取），但 0-1 背包必须物品在外，否则会重复计数。',
    },
    {
      title: '求「恰好装满」时要初始化 -∞',
      body: '若题目要求容量恰好为 W，dp[0]=0、其余为 -∞，这样只有真正装满的状态才被转移。求「不超过 W」则全部初始化为 0。',
      exam: '这个初始化差别是 408 与笔试的经典陷阱，答错直接全盘皆错。',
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
      const items0 = 4
      for (let i = 0; i < items0; i++) {
        w.push(((i * 3 + 2) % 5) + 1)
        v.push(((i * 5 + 3) % 9) + 2)
      }
    }
    const items = w.length
    t.out(`完全背包 · 容量 W = ${W}`)
    t.out(`重量 w = [${w.join(', ')}]  价值 v = [${v.join(', ')}]`)

    const dp = new Array(W + 1).fill(0)
    const h = t.array('dp', dp.slice(), { label: 'dp[c]：容量 c 下的最大价值' })

    for (let i = 0; i < items; i++) {
      t.line(3)
      t.vars({ i, wi: w[i], vi: v[i] })
      t.out(`—— 考虑物品 ${i + 1}（重 ${w[i]}，值 ${v[i]}）——`)
      for (let c = w[i]; c <= W; c++) {
        t.line(4)
        t.vars({ i, c })
        h.ptr('c', c)
        h.hi(c, 'active')
        t.line(5)
        t.cnt('比较')
        const cand = dp[c - w[i]] + v[i] // 用本地 dp 读，正序时它已包含本件物品的更新
        t.vars({ i, c, take: cand, keep: dp[c] })
        if (cand > dp[c]) {
          dp[c] = cand // 同步本地缓存，否则 keep 永远是初值 0
          h.set(c, cand)
          h.hi(c, 'ok')
          t.vars({ i, c, dp: cand })
          t.out(`dp[${c}]：用物品${i + 1} 更新为 ${cand}（来自 dp[${c - w[i]}]=${dp[c - w[i]]}）`)
        }
      }
      h.unhi()
    }
    t.line(8)
    t.vars({ ans: h.a[W] })
    h.ptr('c', null)
    t.out(`最优值 dp[${W}] = ${h.a[W]}`)
    t.out('对比：若把内层循环改成倒序，就退化为 0-1 背包')
  },
}

/* --------------------------------- LIS --------------------------------- */

const LIS_CODE = [
  'int lis(int[] a) {',
  '    int[] tails = new int[a.length];   // 长度 k+1 的子序列的最小结尾',
  '    int len = 0;',
  '    for (int i = 0; i < a.length; i++) {',
  '        int lo = 0, hi = len;          // 找第一个 ≥ a[i] 的位置',
  '        while (lo < hi) {',
  '            int mid = (lo + hi) / 2;',
  '            if (tails[mid] < a[i]) lo = mid + 1;',
  '            else hi = mid;',
  '        }',
  '        tails[lo] = a[i];              // 替换掉，让结尾更小',
  '        if (lo == len) len++;          // 扩展了长度',
  '    }',
  '    return len;',
  '}',
]

export const lis: AlgoDef = {
  id: 'lis',
  name: '最长上升子序列 LIS',
  cat: 'dp',
  blurb: 'tails[k] 记录长度 k+1 的上升子序列的最小结尾，用二分维护，O(n log n)。',
  code: LIS_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  theory: (n) => n * Math.log2(Math.max(2, n)),
  input: 'array',
  maxN: 16,
  notes: [
    {
      title: 'tails 数组到底存什么',
      body: 'tails[k] = 所有长度为 k+1 的上升子序列中，最小的那个结尾值。结尾越小，后面越容易接上，所以这个贪心是安全的。注意 tails 本身不是 LIS 的解，只是「各长度下的最优结尾」。',
      exam: 'CF/ICPC 高频。若要求输出具体方案，需要额外记录前驱或改用 O(n²) 的 dp + 回溯。',
    },
    {
      title: '为什么可以用二分',
      body: 'tails 数组天然单调递增（长度越长，结尾必然越大）。所以要找「第一个 ≥ a[i] 的位置」就能二分，把每次插入从 O(n) 降到 O(log n)。',
    },
    {
      title: '严格上升 vs 不下降',
      body: '严格上升用 lower_bound（第一个 ≥ x）；不下降（允许相等）用 upper_bound（第一个 > x）。写错一个符号就会在重复元素上出错。',
    },
    {
      title: '常见变形',
      body: '最长下降子序列 = 取反后求 LIS；二维偏序（如导弹拦截、信封嵌套）= 按一维排序后对另一维求 LIS；最长公共子序列在字符集小时也可转成 LIS。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, Math.min(16, arr.length)).map(Number)
    const n = a.length
    const h = t.array('a', a.slice(), { label: '原序列 a' })
    const th = t.array(
      'tails',
      new Array(n).fill(null),
      { label: 'tails[k]：长度 k+1 的上升子序列的最小结尾' },
    )
    const tails: number[] = []
    t.out(`LIS · n = ${n}`)

    for (let i = 0; i < n; i++) {
      t.line(4)
      t.vars({ i, a: a[i] })
      h.ptr('i', i)
      h.hi(i, 'active')
      let lo = 0
      let hi = tails.length
      t.line(5)
      t.vars({ i, lo, hi })
      while (lo < hi) {
        t.line(7)
        const mid = (lo + hi) >> 1
        t.vars({ lo, hi, mid })
        t.line(8)
        t.cnt('比较')
        if (tails[mid] < a[i]) {
          lo = mid + 1
        } else {
          t.line(9)
          hi = mid
        }
      }
      t.line(11)
      const extend = lo === tails.length
      tails[lo] = a[i]
      t.vars({ i, lo, len: tails.length, ext: extend })
      th.set(lo, a[i])
      th.hi(lo, extend ? 'ok' : 'swap')
      t.out(
        extend
          ? `a[${i}]=${a[i]} 接到末尾 → 长度扩展到 ${tails.length}`
          : `a[${i}]=${a[i]} 替换 tails[${lo}]，让结尾更小`,
      )
      t.line(12)
      h.unhi()
      h.ptr('i', null)
    }
    t.line(14)
    t.vars({ len: tails.length })
    t.out(`LIS 长度 = ${tails.length}，tails = [${tails.join(', ')}]`)
    for (let k = 0; k < tails.length; k++) th.hi(k, 'ok')
  },
}

/* --------------------------------- LCS --------------------------------- */

const LCS_CODE = [
  'int lcs(String a, String b) {',
  '    int[][] dp = new int[a.length() + 1][b.length() + 1];',
  '    for (int i = 1; i <= a.length(); i++)',
  '        for (int j = 1; j <= b.length(); j++) {',
  '            if (a.charAt(i - 1) == b.charAt(j - 1))',
  '                dp[i][j] = dp[i - 1][j - 1] + 1;      // 字符相同，斜向 +1',
  '            else',
  '                dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);',
  '        }',
  '    return dp[a.length()][b.length()];',
  '}',
]

export const lcs: AlgoDef = {
  id: 'lcs',
  name: '最长公共子序列 LCS',
  cat: 'dp',
  blurb: '二维 DP：字符相同则左上角 +1，否则取上/左较大者。是编辑距离、diff 的基础。',
  code: LCS_CODE,
  complexity: { time: 'O(nm)', space: 'O(nm)' },
  theory: (n) => n * n,
  input: 'array',
  noCompare: true,
  maxN: 16,
  notes: [
    {
      title: '为什么相同字符要取左上角',
      body: 'dp[i][j] 表示 a 前 i 个与 b 前 j 个的 LCS 长度。若 a[i-1]==b[j-1]，这对字符一定能放进最优解里（不会更差），所以等于 dp[i-1][j-1]+1。',
    },
    {
      title: '子序列 ≠ 子串',
      body: '子序列不要求连续（LCS），子串要求连续（最长公共子串）。子串的转移是「不同则归零」，子序列是「不同则取 max」，别混。',
      exam: '408 与笔试都爱考这个区分，题目里「子序列」和「子串」一字之差结果完全不同。',
    },
    {
      title: '空间可以压到 O(min(n,m))',
      body: '每行只依赖上一行，可用两行滚动。若要输出具体序列，则需保留完整表回溯，或记录方向。',
    },
    {
      title: '应用',
      body: 'git diff / 文本相似度（编辑距离）、DNA 比对、版本对比。把「删除+插入+替换」加权就是编辑距离（Levenshtein）。',
    },
  ],
  run(t, { arr }) {
    const alpha = 'ABCDE'
    const a = arr
      .slice(0, 7)
      .map((x) => alpha[Math.abs(Number(x)) % alpha.length])
      .join('')
    const b = arr
      .slice(3, 10)
      .map((x) => alpha[Math.abs(Number(x) + 1) % alpha.length])
      .join('')
      .padEnd(4, 'A')
    const A = a || 'ABCBDAB'
    const B = b.slice(0, 6) || 'BDCABA'

    t.out(`LCS · a = "${A}"  b = "${B}"`)
    const dp: number[][] = Array.from({ length: A.length + 1 }, () =>
      new Array(B.length + 1).fill(0),
    )
    const m = t.matrix('dp', A.length + 1, B.length + 1, {
      label: 'dp[i][j]',
      rowLabels: ['∅', ...A.split('')],
      colLabels: ['∅', ...B.split('')],
      fill: 0,
      title: '行 = a 的前缀，列 = b 的前缀',
    })

    // 匹配格一旦写成 'ok' 就是「匹配路径」的一部分，比较格不能把它盖掉；
    // 比较高亮只保留当前一格的来源，下一格开始前撤掉，否则终帧整表全橙
    const matched = new Set<string>()
    let cmpCells: [number, number][] = []
    const clearCmp = () => {
      for (const [r, c] of cmpCells)
        m.cell(r, c, undefined, matched.has(`${r},${c}`) ? 'ok' : undefined)
      cmpCells = []
    }
    const markCmp = (r: number, c: number) => {
      if (matched.has(`${r},${c}`)) return
      m.hi(r, c, 'cmp')
      cmpCells.push([r, c])
    }

    for (let i = 1; i <= A.length; i++) {
      t.line(3)
      t.vars({ i, a: A[i - 1] })
      for (let j = 1; j <= B.length; j++) {
        clearCmp()
        t.line(4)
        t.vars({ i, j, b: B[j - 1] })
        t.cnt('比较')
        if (A[i - 1] === B[j - 1]) {
          t.line(6)
          dp[i][j] = dp[i - 1][j - 1] + 1
          t.vars({ i, j, dp: dp[i][j] })
          matched.add(`${i},${j}`)
          m.cell(i, j, dp[i][j], 'ok')
          markCmp(i - 1, j - 1)
          t.out(`a[${i - 1}]='${A[i - 1]}' == b[${j - 1}]='${B[j - 1]}' → 左上+1 = ${dp[i][j]}`)
          if (i === 1 && j === 1) {
            t.quiz({
              q: '末字符相同时，为什么可以直接取左上角 dp[i−1][j−1] + 1？',
              options: ['这两个字符配成一对公共子序列，剩下的是去掉它们后的子问题', '左上角永远是最大值', '避免数组越界'],
              answer: 0,
              hint: '配对后的答案不可能被其它转移超越——最优子结构。',
            })
          }
        } else {
          t.line(8)
          t.vars({ i, j, up: dp[i - 1][j], left: dp[i][j - 1] })
          dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1])
          m.cell(i, j, dp[i][j])
          markCmp(i - 1, j) // max 的两个来源格也要亮出来，与 match 分支对称
          markCmp(i, j - 1)
        }
      }
    }
    clearCmp()
    t.line(10)
    t.vars({ len: dp[A.length][B.length] })
    t.out(`LCS 长度 = ${dp[A.length][B.length]}`)
    m.hi(A.length, B.length, 'ok')
  },
}
