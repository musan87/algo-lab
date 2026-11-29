import type { AlgoDef } from '../types'
import type { Id } from '../../core/types'

/* --------------------------------- ST 表 -------------------------------- */

const ST_CODE = [
  'void buildST(int[] a) {',
  '    for (int i = 0; i < n; i++) st[0][i] = a[i];       // 长度 1',
  '    for (int k = 1; (1 << k) <= n; k++)',
  '        for (int i = 0; i + (1 << k) <= n; i++)',
  '            st[k][i] = Math.min(st[k-1][i],',
  '                                st[k-1][i + (1 << (k-1))]);',
  '}',
  'int query(int l, int r) {                              // 区间最小值',
  '    int k = log2(r - l + 1);',
  '    // 两段长度为 2^k 的区间覆盖 [l, r]，可以重叠',
  '    return Math.min(st[k][l], st[k][r - (1 << k) + 1]);',
  '}',
]

export const sparseTable: AlgoDef = {
  id: 'st',
  name: 'ST 表（RMQ）',
  cat: 'ds',
  blurb: '倍增预处理所有长度为 2^k 的区间，查询时用两块（可重叠）拼出答案，O(1)。',
  code: ST_CODE,
  complexity: { time: 'O(n log n) 预处理 / O(1) 查询', space: 'O(n log n)' },
  theory: (n) => n * Math.log2(Math.max(2, n)),
  input: 'array',
  notes: [
    {
      title: '为什么查询是 O(1)',
      body: '长度 len 的区间可以用两块长度 2^k（k = ⌊log₂len⌋）的区间覆盖，这两块可以重叠——因为 min 是幂等运算，重叠不影响结果。这就是 ST 表只适用「可重复贡献」运算的原因。',
      exam: 'CF/ICPC 高频。ST 表能做 min/max/gcd/按位与或（幂等），不能做「区间和」（重叠会重复加）。',
    },
    {
      title: '代价是 O(n log n) 空间',
      body: '要存 log n 层、每层 n 个值。n = 10^6 时约 2×10^7 个 int，接近内存上限。此时要么用线段树，要么把 n 缩小。',
    },
    {
      title: '扩展：LCA 的倍增写法',
      body: '同一个倍增思想还能求 LCA：预处理每个点向上 2^k 步的祖先，查询时先跳到同深度再一起上跳。这是树上问题的必备模板。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, 8).map(Number)
    const n = a.length
    const levels = Math.floor(Math.log2(n)) + 1
    const st: (number | null)[][] = Array.from({ length: levels }, () =>
      new Array(n).fill(null),
    )

    const h = t.array('a', a.slice(), { label: '原数组 a' })
    const m = t.matrix('st', levels, n, {
      label: 'st[k][i]：从 i 开始、长度 2^k 的区间最小值',
      rowLabels: Array.from({ length: levels }, (_, k) => `2^${k}`),
      colLabels: Array.from({ length: n }, (_, i) => String(i)),
      fill: null,
    })

    t.out(
      `ST 表 · n = ${n}，共 ${levels} 层（长度 ${Array.from({ length: levels }, (_, k) => 1 << k).join(', ')}）`,
    )
    t.line(2)
    for (let i = 0; i < n; i++) {
      st[0][i] = a[i]
      t.vars({ i, 'st[0][i]': a[i] })
      m.cell(0, i, a[i], 'ok')
      h.hi(i, 'cmp')
      t.out(`st[0][${i}] = a[${i}] = ${a[i]}`)
      h.unhi()
      m.cell(0, i, undefined, 'dim') // 写完落定成 dim，别把 ok 一路留到终帧
    }

    for (let k = 1; k < levels; k++) {
      t.line(3)
      const half = 1 << (k - 1)
      const len = 1 << k
      t.out(`—— 第 ${k} 层：区间长度 ${len} ——`)
      for (let i = 0; i + len <= n; i++) {
        t.line(4)
        t.vars({ k, i, 块长: len })
        t.line(5)
        const x = st[k - 1][i] as number
        const y = st[k - 1][i + half] as number
        const v = Math.min(x, y)
        st[k][i] = v
        t.vars({ k, i, x, y, v })
        m.cell(k, i, v, 'ok')
        m.hi(k - 1, i, 'cmp')
        m.hi(k - 1, i + half, 'cmp')
        t.cnt('比较')
        t.out(`st[${k}][${i}] = min(st[${k - 1}][${i}]=${x}, st[${k - 1}][${i + half}]=${y}) = ${v}`)
        // 本轮结束：新格子与本轮两块比较源都回落 dim，避免层层堆叠的 cmp 残留
        m.cell(k, i, undefined, 'dim')
        m.hi(k - 1, i, 'dim')
        m.hi(k - 1, i + half, 'dim')
      }
    }

    // 查询范围随实际 n 收缩（写死 r=6 在 n<7 时越界读到 null/undefined）
    const r = n - 1
    const l = Math.min(1, r)
    t.line(8)
    const len = r - l + 1
    const k = Math.floor(Math.log2(len))
    const half = 1 << k
    const v1 = st[k][l] as number
    const v2 = st[k][r - half + 1] as number
    t.vars({ l, r, k, v1, v2 })
    t.out(`查询 [${l}, ${r}]：长度 ${len}，k = ⌊log₂${len}⌋ = ${k}，块长 ${half}（r = n−1，随演示规模收缩）`)
    t.out(`  第一块 st[${k}][${l}] = ${v1}`)
    t.out(`  第二块 st[${k}][${r - half + 1}] = ${v2}（与第一块重叠 ${half * 2 - len} 个元素，不影响 min）`)
    t.quiz({
      q: 'ST 表查询时用两块「可以重叠」的长度 2^k 区间拼出答案，为什么重叠不会算错？',
      options: [
        'min/max 是幂等运算，同一个元素被覆盖多次结果不变',
        '重叠的部分会被自动跳过，实际只算了一次',
        '两块区间长度相同，重叠部分恰好抵消',
      ],
      answer: 0,
      hint: 'min(a,a)=a，重复贡献不改变结果，所以允许重叠覆盖。这正是 ST 表不能做「区间和」的原因——和会被重复累加。',
    })
    t.line(11)
    t.vars({ l, r, k, ans: Math.min(v1, v2) })
    m.hi(k, l, 'active')
    m.hi(k, r - half + 1, 'pivot')
    for (let i = l; i <= r; i++) h.hi(i, 'visit')
    t.out(`区间最小值 = min(${v1}, ${v2}) = ${Math.min(v1, v2)}`)
    t.out(`验证：直接扫一遍 = ${Math.min(...a.slice(l, r + 1))}`)
    // 终帧不留过程色：清掉 active/pivot/cmp，答案区间回落成 dim 作为唯一标记
    m.unhi()
    h.unhi()
    for (let i = l; i <= r; i++) h.hi(i, 'dim')
  },
}

/* -------------------------------- 单调队列 ------------------------------- */

const DQ_CODE = [
  'int[] maxSlidingWindow(int[] a, int k) {',
  '    Deque<Integer> q = new ArrayDeque<>();   // 存下标，对应值单调递减',
  '    int[] res = new int[a.length - k + 1];',
  '    for (int i = 0; i < a.length; i++) {',
  '        if (!q.isEmpty() && q.peekFirst() <= i - k)',
  '            q.pollFirst();                   // 队首滑出窗口，弹出',
  '        while (!q.isEmpty() && a[q.peekLast()] <= a[i])',
  '            q.pollLast();                    // 队尾更小的永远不可能成为最大值',
  '        q.offerLast(i);',
  '        if (i >= k - 1) res[i - k + 1] = a[q.peekFirst()];',
  '    }',
  '    return res;',
  '}',
]

export const monotonicQueue: AlgoDef = {
  id: 'monoQueue',
  name: '单调队列（滑动窗口最值）',
  cat: 'ds',
  blurb: '队首是窗口最大值。新元素进来时把队尾比它小的全弹掉——它们再也不可能成为答案。',
  code: DQ_CODE,
  complexity: { time: 'O(n)', space: 'O(k)' },
  theory: (n) => n * 2,
  input: 'array',
  notes: [
    {
      title: '为什么每个元素最多进出一次',
      body: '每个下标入队一次、出队一次（要么被更大的元素挤掉，要么滑出窗口）。虽有嵌套 while，均摊下来是 O(n)。',
    },
    {
      title: '和单调栈的区别',
      body: '单调栈解决「左边/右边第一个更大」，只在一端操作；单调队列解决「滑动窗口内最值」，两端都要操作（队首过期、队尾淘汰）。',
      exam: '看到「固定长度窗口的最大/最小值」就该想到单调队列；这是 DP 优化（斜率优化、单调队列优化）的基础。',
    },
    {
      title: '存下标而不是值',
      body: '必须存下标才能判断「是否滑出窗口」。存值的话无法知道它原来的位置，这是最常见的实现错误。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, Math.min(11, arr.length)).map(Number)
    const n = a.length
    const K = Math.min(3, n)
    const h = t.array('a', a.slice(), { label: '原数组 a' })
    const q = t.sq('q', 'queue', { label: `单调队列（存下标，窗口长度 ${K}）`, title: '队首' })
    const res: (number | null)[] = new Array(Math.max(1, n - K + 1)).fill(null)
    const rh = t.array('res', res.slice(), { label: '每个窗口的最大值' })

    const dq: number[] = []
    let quizzed = false
    t.out(`滑动窗口最大值 · n = ${n} · 窗口 k = ${K}`)

    for (let i = 0; i < n; i++) {
      t.line(4)
      t.vars({ i, 'a[i]': a[i] })
      h.ptr('i', i)
      h.hi(i, 'active')
      h.range([Math.max(0, i - K + 1), i])
      t.line(5)
      if (dq.length > 0 && dq[0] <= i - K) {
        t.line(6)
        const out = dq.shift() as number
        q.shift()
        t.vars({ i, out })
        t.out(`下标 ${out} 已滑出窗口，从队首弹出`)
      }
      t.line(7)
      while (dq.length > 0 && Number(a[dq[dq.length - 1]]) <= a[i]) {
        t.line(8)
        const back = dq.pop() as number
        // 队尾弹出：单调队列的 pop 是尾部
        q.pop()
        t.vars({ i, back })
        t.cnt('弹出')
        t.out(`a[${back}]=${a[back]} ≤ a[${i}]=${a[i]}，队尾弹出 ${back}`)
      }
      t.line(9)
      dq.push(i)
      q.push(i)
      t.out(`下标 ${i} 入队`)
      if (i >= K - 1) {
        t.line(10)
        const mx = Number(a[dq[0]])
        t.vars({ i, mx })
        rh.set(i - K + 1, mx)
        rh.hi(i - K + 1, 'ok')
        h.hi(dq[0], 'ok')
        t.out(`窗口 [${i - K + 1}, ${i}] 最大值 = ${mx}（队首下标 ${dq[0]}）`)
        if (!quizzed) {
          quizzed = true
          t.quiz({
            q: '单调队列里为什么存「下标」而不是直接存元素值？',
            options: [
              '要靠下标判断队首元素是否已经滑出窗口（下标 ≤ i−k）',
              '下标比数值占空间更小',
              '存下标是为了能对队列排序',
            ],
            answer: 0,
            hint: '窗口左边界在右移，必须知道队首元素的原始位置才能判断它是否过期。存值就无从得知它从哪个下标来，无法正确弹出。',
          })
        }
      }
      h.unhi()
      h.ptr('i', null)
    }
    t.line(12)
    t.out(`结果：${(rh.a as (number | null)[]).filter((x) => x !== null).join(', ')}`)
  },
}

/* ------------------------------ 线段树 lazy ------------------------------ */

const LZ_CODE = [
  'void apply(int p, int l, int r, int v) {',
  '    tree[p] += v * (r - l + 1);   // 整段加，和增加 v * 段长',
  '    lazy[p] += v;                 // 打标记，先不下推',
  '}',
  'void pushDown(int p, int l, int r) {',
  '    if (lazy[p] == 0) return;',
  '    int m = (l + r) / 2;',
  '    apply(p * 2,     l,   m, lazy[p]);',
  '    apply(p * 2 + 1, m+1, r, lazy[p]);',
  '    lazy[p] = 0;                  // 标记已下推，清空',
  '}',
  'void update(int p, int l, int r, int ql, int qr, int v) {',
  '    if (ql <= l && r <= qr) { apply(p, l, r, v); return; }',
  '    pushDown(p, l, r);',
  '    int m = (l + r) / 2;',
  '    if (ql <= m) update(p*2,     l,   m, ql, qr, v);',
  '    if (qr >  m) update(p*2 + 1, m+1, r, ql, qr, v);',
  '    tree[p] = tree[p*2] + tree[p*2+1];',
  '}',
]

export const segmentLazy: AlgoDef = {
  id: 'segmentLazy',
  name: '线段树 + 懒标记',
  cat: 'ds',
  blurb: '区间加不往下走，只在被完全覆盖的结点打标记。真正用到子结点时再把标记推下去。',
  code: LZ_CODE,
  complexity: { time: 'O(log n)', space: 'O(4n)' },
  theory: (n) => Math.log2(Math.max(2, n)) * 3,
  input: 'array',
  notes: [
    {
      title: '懒标记的本质是「赊账」',
      body: '整段 +v 时只更新该结点的 sum、记下 lazy，不动子树。等以后需要访问子树时再 pushDown 把账还上。这样区间修改从 O(n) 降到 O(log n)。',
      exam: 'ICPC 线段树题的标配。手写时 90% 的 bug 来自「忘记 pushDown」或「pushDown 后忘记清空 lazy」。',
    },
    {
      title: '标记可合并才叫懒标记',
      body: '加法标记可以直接累加（lazy[p] += v）。如果同时有「区间加」和「区间赋值」，赋值标记会覆盖加法标记，必须先处理优先级。',
    },
    {
      title: 'pushDown 的时机',
      body: '只在「需要进入子结点」时调用（查询或更新的递归分支之前）。不需要时绝不推，这才是省时间的来源。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, 6).map(Number)
    const n = a.length
    if (n === 0) {
      t.out('输入为空：线段树至少需要 1 个元素才能建树')
      return
    }
    const ah = t.array('a', a.slice(), { label: '原数组 a' })
    const th = t.tree('seg', { label: '线段树（节点内为区间和，下方标注 lazy）' })

    const ids: Record<number, Id> = {}
    const sum: Record<number, number> = {}
    const lazy: Record<number, number> = {}
    const rng: Record<number, [number, number]> = {} // 每个结点管辖的区间：tag 里要一直保留

    const tag = (p: number) => {
      const lz = lazy[p] ?? 0
      const iv = rng[p]
      const base = iv ? `[${iv[0]},${iv[1]}]` : ''
      // lz = 0 时不能写成 ''，否则建树时打的 [l,r] 区间标签会被永久抹掉
      th.tag(ids[p], lz ? `${base} lz+${lz}` : base)
    }

    const build = (p: number, l: number, r: number): Id => {
      const id = th.node(0, { tag: `[${l},${r}]` })
      ids[p] = id
      rng[p] = [l, r]
      if (p === 1) th.root(id) // 根一确定就挂上，避免建树全程挤成一条线
      lazy[p] = 0
      if (l === r) {
        sum[p] = a[l]
        th.setVal(id, a[l])
        return id
      }
      const mid = (l + r) >> 1
      const L = build(p * 2, l, mid)
      const R = build(p * 2 + 1, mid + 1, r)
      th.setLeft(id, L)
      th.setRight(id, R)
      sum[p] = sum[p * 2] + sum[p * 2 + 1]
      th.setVal(id, sum[p])
      return id
    }

    t.out(`线段树 lazy · 建树（n = ${n}）`)
    const root = build(1, 0, n - 1)
    th.root(root)

    const apply = (p: number, l: number, r: number, v: number) => {
      t.line(2)
      sum[p] = (sum[p] ?? 0) + v * (r - l + 1)
      t.line(3)
      lazy[p] = (lazy[p] ?? 0) + v
      t.vars({ p, l, r, v, sum: sum[p], lazy: lazy[p] })
      th.setVal(ids[p], sum[p])
      tag(p)
      th.hi(ids[p], 'ok')
      t.out(`  结点 [${l},${r}] 整段 +${v}：sum → ${sum[p]}，lazy → +${lazy[p]}`)
    }

    let quizzedLazy = false
    const pushDown = (p: number, l: number, r: number) => {
      t.line(5)
      const lz = lazy[p] ?? 0
      t.vars({ p, lz })
      if (lz === 0) {
        t.line(6)
        t.out(`  结点 [${l},${r}] 没有懒标记（lazy = 0），直接返回`)
        return
      }
      if (!quizzedLazy) {
        quizzedLazy = true
        t.quiz({
          q: 'pushDown 把 lazy 标记推给两个孩子之后，为什么必须立刻把 lazy[p] 清零？',
          options: [
            '标记已经下放，若不清零下次 pushDown 会重复给子结点加一遍',
            '清零只是为了节省内存',
            '不清零会导致整型上溢',
          ],
          answer: 0,
          hint: 'lazy[p] 表示「还欠孩子的账」。下推后这笔账已分摊到左右孩子，若不清零，下次再 pushDown 会再摊一次，子结点的值被重复累加。',
        })
      }
      t.line(7) // int m = (l + r) / 2;（原来错标成第 6 行的 early return）
      const mid = (l + r) >> 1
      t.line(8)
      apply(p * 2, l, mid, lz)
      t.line(9)
      apply(p * 2 + 1, mid + 1, r, lz)
      t.line(10)
      lazy[p] = 0
      t.vars({ p, lz, lazy: lazy[p] })
      tag(p)
      t.out(`  结点 [${l},${r}] 的标记 +${lz} 已下推并清空`)
    }

    const update = (p: number, l: number, r: number, ql: number, qr: number, v: number) => {
      t.line(12)
      const covered = ql <= l && r <= qr
      t.vars({ p, l, r, 完全覆盖: covered })
      if (covered) {
        t.line(13)
        t.vars({ p, l, r, v })
        apply(p, l, r, v)
        return
      }
      t.line(14)
      pushDown(p, l, r)
      t.line(15)
      const mid = (l + r) >> 1
      if (ql <= mid) {
        t.line(16)
        update(p * 2, l, mid, ql, qr, v)
      }
      if (qr > mid) {
        t.line(17)
        update(p * 2 + 1, mid + 1, r, ql, qr, v)
      }
      t.line(18)
      sum[p] = (sum[p * 2] ?? 0) + (sum[p * 2 + 1] ?? 0)
      t.vars({ p, sum: sum[p] })
      th.setVal(ids[p], sum[p])
      t.out(`  回溯：结点 [${l},${r}] sum = ${sum[p*2]} + ${sum[p*2+1]} = ${sum[p]}`)
    }

    // 第一次更新：整段命中右孩子 → lazy 挂在内部结点上（n=1 时退化为整段 [0,0]，避免空区间把根清零）
    const ql = n >= 2 ? Math.ceil(n / 2) : 0
    const qr = n - 1
    t.out(`区间加：给 [${ql}, ${qr}] 每个元素 +5`)
    for (let i = ql; i <= qr; i++) ah.hi(i, 'active')
    update(1, 0, n - 1, ql, qr, 5)
    ah.unhi()

    // 第二次更新：部分覆盖带 lazy 的结点 → pushDown 被迫真正执行（否则它永远是死代码）
    if (n >= 4 && qr - 1 >= ql) {
      const ql2 = ql
      const qr2 = qr - 1
      t.out(`—— 再来一次部分覆盖的更新 [${ql2}, ${qr2}] +3，逼出 pushDown ——`)
      for (let i = ql2; i <= qr2; i++) ah.hi(i, 'active')
      update(1, 0, n - 1, ql2, qr2, 3)
      ah.unhi()
    }

    const plus = (v: number, i: number) =>
      v + (i >= ql && i <= qr ? 5 : 0) + (n >= 4 && qr - 1 >= ql && i >= ql && i <= qr - 1 ? 3 : 0)
    const expect = a.map((v, i) => plus(v, i))
    t.out(`预期数组：[${expect.join(', ')}]，总和 ${expect.reduce((x, y) => x + y, 0)}`)
    t.out(`线段树根的值 = ${sum[1]}（若两者相等说明懒标记正确）`)
    th.unhi()
    for (let i = 0; i < n; i++) t.out(`  a[${i}]：${a[i]} → ${expect[i]}`)
  },
}
