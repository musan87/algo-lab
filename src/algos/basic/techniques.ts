import type { AlgoDef } from '../types'
import { tupleSpec } from '../inputSpecs'

/** 大整数模幂（BigInt），用于交叉验证快速幂结果——Math.pow 在 e 较大时会溢出成 Infinity */
function modPow(b: number, e: number, mod: number): bigint {
  const m = BigInt(mod)
  let r = 1n
  let base = BigInt(b) % m
  let exp = e
  while (exp > 0) {
    if (exp & 1) r = (r * base) % m
    base = (base * base) % m
    exp >>= 1
  }
  return r
}

/* ---------------------------- 二分：边界查找 ---------------------------- */

const LB_CODE = [
  'int lowerBound(int[] a, int x) {',
  '    int lo = 0, hi = a.length;        // 左闭右开 [lo, hi)',
  '    while (lo < hi) {',
  '        int mid = (lo + hi) >>> 1;',
  '        if (a[mid] < x) lo = mid + 1; // mid 不满足，答案在其右侧',
  '        else hi = mid;                // mid 可能满足，保留它',
  '    }',
  '    return lo;                        // 第一个 ≥ x 的位置',
  '}',
]

export const lowerBound: AlgoDef = {
  id: 'lowerBound',
  name: '二分边界查找',
  cat: 'basic',
  blurb: '找第一个 ≥ x 的位置。左闭右开 + 不改答案区间，是竞赛里最不容易写错的二分模板。',
  code: LB_CODE,
  complexity: { time: 'O(log n)', space: 'O(1)' },
  theory: (n) => Math.log2(Math.max(2, n)),
  input: 'array',
  notes: [
    {
      title: 'lower_bound 与 upper_bound 只差一个符号',
      body: 'lower_bound 找第一个 ≥ x（条件 a[mid] < x 时 lo=mid+1）；upper_bound 找第一个 > x（条件改成 a[mid] <= x）。前者可用于「第一个等于 x」，后者减一得到「最后一个等于 x」。',
      exam: 'CF 里 90% 的二分题都是这两种的变形，写错符号会 WA 在边界上。',
    },
    {
      title: '左闭右开的好处',
      body: 'hi = n（而不是 n-1），循环条件 lo < hi，hi = mid（而不是 mid-1）。这样不需要处理「答案可能等于 n」的特判，也不会死循环。',
    },
    {
      title: '答案落在哪',
      body: '循环结束时 lo == hi，就是第一个满足「a[i] ≥ x」的下标；若所有元素都 < x，则返回 n（越界表示不存在）。',
    },
  ],
  run(t, { arr, target }) {
    const a = arr.slice().sort((x, y) => x - y)
    const h = t.array('a', a, { label: '有序数组（已排序）' })
    const n = a.length
    const x = target ?? Number(a[Math.floor(n / 2)] ?? 0)
    t.out(`lowerBound · n = ${n} · 找第一个 ≥ ${x} 的位置`)

    let lo = 0
    let hi = n
    // 活动区间要跟着 lo/hi 收缩，否则整段从头亮到尾，看不出二分在缩
    const syncRange = () => h.range(lo <= hi - 1 ? [lo, hi - 1] : null)
    syncRange()
    h.ptr('lo', lo)
    h.ptr('hi', hi)
    while (lo < hi) {
      t.line(3)
      const mid = (lo + hi) >>> 1
      t.vars({ lo, hi, mid })
      t.line(4)
      h.ptr('mid', mid)
      h.hi(mid, 'cmp')
      t.cnt('比较')
      t.vars({ mid, 'a[mid]': a[mid], x })
      t.out(`区间 [${lo}, ${hi})，mid = ${mid}，a[mid] = ${a[mid]}`)
      t.line(5)
      if (Number(a[mid]) < x) {
        lo = mid + 1
        h.ptr('lo', lo)
        t.vars({ lo, hi })
        t.out(`  a[mid] < ${x} → 答案在右侧，lo = ${lo}`)
      } else {
        t.line(6)
        hi = mid
        h.ptr('hi', hi)
        t.vars({ lo, hi })
        t.out(`  a[mid] ≥ ${x} → mid 可能就是答案，hi = ${hi}`)
      }
      syncRange()
      h.unhi()
    }
    t.line(8)
    t.vars({ lo, x })
    h.ptr('lo', null)
    h.ptr('hi', null)
    h.ptr('mid', null)
    h.range(null)
    if (lo < n) {
      h.hi(lo, 'ok')
      t.out(`答案：下标 ${lo}，a[${lo}] = ${a[lo]}（第一个 ≥ ${x} 的元素）`)
    } else {
      t.out(`答案：${n}（越界，说明所有元素都 < ${x}）`)
    }
  },
}

/* ------------------------------ 前缀和 / 差分 ----------------------------- */

const PF_CODE = [
  'void buildPrefix(int[] a) {',
  '    for (int i = 1; i <= n; i++)',
  '        s[i] = s[i - 1] + a[i - 1];        // s[i] = a[0..i-1] 之和',
  '}',
  'int rangeSum(int l, int r) {',
  '    return s[r + 1] - s[l];                // 区间和降到 O(1)',
  '}',
  'void rangeAdd(int l, int r, int v) {       // 差分的真正用途：O(1) 区间加',
  '    d[l] += v;',
  '    if (r + 1 <= n) d[r + 1] -= v;          // r+1 注意别越界',
  '}',
  'int pointQuery(int i) {                     // 还原：d 的前缀和 = 原数组值',
  '    int s = 0;',
  '    for (int j = 1; j <= i; j++) s += d[j];',
  '    return s;',
  '}',
]

export const prefixSum: AlgoDef = {
  id: 'prefixSum',
  name: '前缀和与差分',
  cat: 'basic',
  blurb: '前缀和把区间求和降到 O(1)；差分把区间加法降到 O(1)。两者互为逆运算。',
  code: PF_CODE,
  complexity: { time: 'O(n) 预处理 / O(1) 查询', space: 'O(n)' },
  theory: (n) => n * 2,
  input: 'array',
  maxN: 12,
  notes: [
    {
      title: '两个方向，一个套路',
      body: '前缀和：s[i] = s[i-1] + a[i]，则 sum(l..r) = s[r] - s[l-1]，用于「多次区间查询」。差分：d[i] = a[i] - a[i-1]，对 d[l] += x、d[r+1] -= x 后做前缀和即可，用于「多次区间修改」。',
      exam: '408 与竞赛双重高频。看到「多次区间求和」想前缀和，看到「多次区间加」想差分。',
    },
    {
      title: '二维前缀和',
      body: 's[i][j] = s[i-1][j] + s[i][j-1] - s[i-1][j-1] + a[i][j]，查询子矩形时要容斥加减四个角。注意别漏掉被减两次的那块。',
    },
    {
      title: '取模下的前缀和不能直接相减',
      body: '若题目要求和对 MOD 取模，s[r]-s[l-1] 可能为负，要写成 (s[r] - s[l-1] + MOD) % MOD。这是 WA 高发点。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, Math.min(12, arr.length)).map(Number)
    const n = a.length
    const h = t.array('a', a.slice(), { label: '原数组 a' })
    const sArr: (number | null)[] = [0, ...new Array(n).fill(null)]
    const sh = t.array('s', sArr, { label: '前缀和 s（s[i] = a[0..i-1] 之和）' })

    t.out(`前缀和 · n = ${n}`)
    for (let i = 1; i <= n; i++) {
      t.line(2)
      t.vars({ i, n })
      t.line(3)
      sh.set(i, Number(sh.a[i - 1]) + Number(a[i - 1]))
      t.vars({ i, 's[i-1]': sh.a[i - 1], 'a[i-1]': a[i - 1], 's[i]': sh.a[i] })
      sh.hi(i, 'ok')
      h.hi(i - 1, 'cmp')
      t.out(`s[${i}] = s[${i - 1}] + a[${i - 1}] = ${sh.a[i - 1]} + ${a[i - 1]} = ${sh.a[i]}`)
      h.unhi(i - 1)
    }
    sh.unhi()

    const l = Math.min(2, n - 1)
    const r = Math.min(6, n - 1)
    t.line(5)
    t.vars({ l, r })
    t.line(6)
    for (let i = l; i <= r; i++) h.hi(i, 'active')
    sh.hi(r + 1, 'ok')
    sh.hi(l, 'cmp')
    // 区间 [l,r] 的高亮就是本步结论本体，保留到终帧；之前这里紧跟 h.unhi() 把刚标好的区间立刻清空
    t.vars({ 's[r+1]': sh.a[r + 1], 's[l]': sh.a[l] })
    t.out(
      `区间和 [${l}, ${r}] = s[${r + 1}] - s[${l}] = ${sh.a[r + 1]} - ${sh.a[l]} = ${Number(sh.a[r + 1]) - Number(sh.a[l])}`,
    )
    t.out(`验证：直接相加 = ${a.slice(l, r + 1).reduce((x, y) => x + y, 0)}`)
    t.out('提示：差分是它的逆运算——区间加 x 只需 d[l]+=x、d[r+1]-=x')
  },
}

/* -------------------------------- 快速幂 -------------------------------- */

const PW_CODE = [
  'long fastPow(long b, long e, long mod) {',
  '    long r = 1;',
  '    while (e > 0) {',
  '        if ((e & 1) == 1) r = r * b % mod;   // 当前最低位为 1，乘进答案',
  '        b = b * b % mod;                     // 底数平方，对应下一位',
  '        e >>= 1;                             // 指数右移一位',
  '    }',
  '    return r;',
  '}',
]

export const fastPow: AlgoDef = {
  id: 'fastPow',
  name: '快速幂',
  cat: 'basic',
  blurb: '把指数按二进制拆分，底数不断平方。O(log e) 算出 b^e mod m。',
  code: PW_CODE,
  complexity: { time: 'O(log e)', space: 'O(1)' },
  theory: (n) => Math.log2(Math.max(2, n)),
  input: 'scale',
  inputSpec: tupleSpec(['base', 'exp', 'mod'], '3 13 10007', [
    [1, 999],
    [0, 63],
    [2, 99999],
  ]),
  notes: [
    {
      title: '为什么是 log 级',
      body: '指数 e 的二进制最多 log₂e 位，每一位做一次乘法和一次平方，所以总操作数 O(log e)。e = 10^18 时也只要 60 次循环。',
      exam: 'CF 里几乎所有涉及大指数的题都要先写快速幂；蓝桥杯也常考。',
    },
    {
      title: '取模要在每一步做',
      body: '每步乘法后立刻 % mod，否则中间结果会溢出。用 long（int64）时也要注意：两个 10^9 量级相乘再取模是安全的，但三个就溢出。',
    },
    {
      title: '矩阵快速幂 = 把乘法换成矩阵乘',
      body: '求斐波那契第 n 项、线性递推第 n 项都用它：把递推写成矩阵，再用快速幂。这是竞赛里构造题的核心技巧。',
    },
  ],
  run(t, input) {
    const args = input?.custom?.args as number[] | undefined
    const b = args?.[0] ?? 3
    const e = args?.[1] ?? 13
    const mod = args?.[2] ?? 1000000007
    const bits = e.toString(2)
    const sv = t.str('bits', [{ label: '指数e', cells: bits.split('') }], {
      label: `快速幂 · 计算 ${b}^${e} mod ${mod}（指数二进制 ${bits}）`,
    })

    t.out(`快速幂 · ${b}^${e} mod ${mod}`)
    let r = 1
    let base = b
    let exp = e
    let step = 0
    while (exp > 0) {
      t.line(3)
      const bit = exp & 1
      t.vars({ e: exp, bit, r, b: base })
      t.line(4)
      // 高亮当前正在处理的二进制位（从右往左）
      const bitIndex = bits.length - 1 - step
      if (bitIndex >= 0) {
        sv.hi(0, bitIndex, bit === 1 ? 'ok' : 'dim')
        sv.ptr('当前位', { row: 0, col: bitIndex })
      }
      if (bit === 1) {
        r = (r * base) % mod
        t.vars({ r, b: base, step })
        t.out(`第 ${step} 位 = 1 → 答案乘上 ${base}，r = ${r}`)
      } else {
        t.out(`第 ${step} 位 = 0 → 跳过`)
      }
      t.line(5)
      base = (base * base) % mod
      t.vars({ b: base, e: exp })
      t.out(`  底数平方 → ${base}`)
      t.line(6)
      exp >>= 1
      step++
      sv.unhi()
    }
    t.line(8)
    sv.ptr('当前位', null)
    t.vars({ r, b: base, e: exp })
    t.out(`结果 = ${r}`)
    const exact = Math.pow(b, e)
    t.out(
      exact <= Number.MAX_SAFE_INTEGER
        ? `验证：${b}^${e} = ${exact}，取模后 = ${modPow(b, e, mod)}`
        : `验证：${b}^${e} 超出双精度范围，模幂交叉验证 = ${modPow(b, e, mod)}`,
    )
  },
}

/* -------------------------------- 埃氏筛 -------------------------------- */

const SV_CODE = [
  'int[] sieve(int n) {',
  '    boolean[] comp = new boolean[n + 1];',
  '    for (int i = 2; i * i <= n; i++) {',
  '        if (comp[i]) continue;             // i 已是合数，跳过',
  '        for (int j = i * i; j <= n; j += i)',
  '            comp[j] = true;                // 从 i*i 开始标记',
  '    }',
  '    return primes;                          // comp 为 false 的就是素数',
  '}',
]

export const sieve: AlgoDef = {
  id: 'sieve',
  name: '埃拉托斯特尼筛',
  cat: 'basic',
  blurb: '从每个素数的平方开始，把它的倍数全部标记为合数。O(n log log n)。',
  code: SV_CODE,
  complexity: { time: 'O(n log log n)', space: 'O(n)' },
  theory: (n) => n * Math.log2(Math.log2(Math.max(3, n))),
  input: 'scale',
  inputSpec: tupleSpec(['N'], '60', [[2, 200]]),
  notes: [
    {
      title: '为什么从 i*i 开始标记',
      body: '比 i*i 小的 i 的倍数（如 2i、3i…）在之前已经被更小的素数筛掉了。所以从 i*i 起步，能省掉大量重复标记。',
    },
    {
      title: '为什么外层到 √n 就够了',
      body: '若 n 是合数，必有不超过 √n 的素因子。所以用 ≤ √n 的素数筛完，剩下的未被标记的就都是素数。',
    },
    {
      title: '线性筛（欧拉筛）',
      body: '埃氏筛会让同一个合数被多个素数标记（如 12 被 2 和 3 各标一次）。线性筛保证每个合数只被它的最小素因子标记一次，复杂度严格 O(n)，还能顺带求积性函数。',
      exam: 'n ≤ 10^7 时埃氏筛够用；再大或需要积性函数就用线性筛。',
    },
  ],
  run(t, input) {
    const args = input?.custom?.args as number[] | undefined
    const N = args?.[0] ?? 40
    const cols = 10
    const rows = Math.ceil(N / cols)
    const m = t.matrix('grid', rows, cols, {
      label: `1..${N} 的数（被划掉的即合数）`,
      rowLabels: Array.from({ length: rows }, () => ''),
      colLabels: Array.from({ length: cols }, () => ''),
      values: Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          const v = r * cols + c + 1
          return v <= N ? v : null
        }),
      ),
    })
    const comp = new Array(N + 1).fill(false)
    const cellOf = (v: number) => {
      const i = v - 1
      return { r: Math.floor(i / cols), c: i % cols }
    }
    t.out(`埃氏筛 · 筛出 1..${N} 的素数`)
    t.line(2)
    t.vars({ n: N })
    m.cell(0, 0, 1, 'dim')
    t.out('1 既不是素数也不是合数，先划掉')
    if (N < 4) {
      // N = 2/3 时 i*i <= N 一次都不进循环，补一条首行事件，避免「零代码行」画面
      t.line(3)
      t.out(`√${N} < 2，没有需要用来筛的素数`)
    }

    for (let i = 2; i * i <= N; i++) {
      t.line(3)
      t.vars({ i, n: N })
      const ci = cellOf(i)
      if (comp[i]) {
        t.line(4)
        t.vars({ i, comp: 1 })
        t.out(`${i} 已是合数，跳过`)
        continue
      }
      m.hi(ci.r, ci.c, 'ok')
      t.vars({ i, prime: 1, start: i * i })
      t.out(`${i} 是素数，从 ${i * i} 开始划掉它的倍数`)
      for (let j = i * i; j <= N; j += i) {
        t.line(6)
        comp[j] = true
        t.vars({ i, j, marked: 1 })
        const cj = cellOf(j)
        m.cell(cj.r, cj.c, j, 'dim')
        t.cnt('标记')
        t.out(`  ${j} = ${i} × ${j / i} → 合数`)
      }
    }

    t.line(8)
    const primes: number[] = []
    for (let v = 2; v <= N; v++) if (!comp[v]) primes.push(v)
    for (const p of primes) {
      const { r, c } = cellOf(p)
      m.cell(r, c, p, 'ok')
    }
    t.out(`共 ${primes.length} 个素数：${primes.join(' ')}`)
  },
}
