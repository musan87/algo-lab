import type { AlgoDef } from '../types'
import type { Id } from '../../core/types'

/* ------------------------------- 单调栈 -------------------------------- */

const MS_CODE = [
  'int[] nextGreater(int[] a) {',
  '    int[] res = new int[a.length];',
  '    Arrays.fill(res, -1);                   // 没找到就保持 -1',
  '    Deque<Integer> st = new ArrayDeque<>();  // 栈内存下标，值单调递减',
  '    for (int i = 0; i < a.length; i++) {',
  '        while (!st.isEmpty() && a[st.peek()] < a[i]) {',
  '            res[st.pop()] = a[i];            // 找到了右边第一个更大值',
  '        }',
  '        st.push(i);',
  '    }',
  '    return res;',
  '}',
]

export const monotonicStack: AlgoDef = {
  id: 'monoStack',
  name: '单调栈（下一个更大元素）',
  cat: 'ds',
  blurb: '栈内下标对应的值保持单调递减。每个元素恰好进出栈一次，整体 O(n)。',
  code: MS_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  theory: (n) => n * 2,
  input: 'array',
  notes: [
    {
      title: '为什么是 O(n) 而不是 O(n²)',
      body: '看起来有嵌套 while，但每个下标最多入栈一次、出栈一次，while 的总执行次数不超过 n，所以整体 O(n)。这是「均摊分析」的经典例子。',
      exam: '408 与竞赛都常考：分析带嵌套循环的均摊复杂度。',
    },
    {
      title: '栈内单调性的含义',
      body: '栈里保存的是「还没找到更大值的元素」的下标，它们的值从栈底到栈顶递减。当来一个更大的 a[i] 时，栈顶那些比它小的元素就都找到了答案，连续弹出。',
    },
    {
      title: '四种变体',
      body: '下一个更大 / 下一个更小 / 上一个更大 / 上一个更小。区别只在「从前往后还是从后往前遍历」和「比较符号方向」，骨架完全一样。',
    },
    {
      title: '典型应用',
      body: '柱状图中最大矩形、接雨水、每日温度、去掉 k 位数字使结果最小。看到「左边/右边第一个比它大/小的元素」，就该想到单调栈。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, Math.min(13, arr.length))
    const n = a.length
    const h = t.array('main', a.slice(), { label: '数组 a（柱子高度）' })
    const stv = t.sq('st', 'stack', { label: '单调栈（存下标，值递减）', title: '栈顶' })
    // 哨兵用 null 而不是 -1：数组里本身就可能出现 -1，用 -1 当「无更大值」会与真实答案撞车
    const res: (number | null)[] = new Array(n).fill(null)
    const stack: number[] = []
    t.out(`单调栈 · n = ${n} · 求每个元素右边第一个更大值`)

    for (let i = 0; i < n; i++) {
      t.line(5)
      t.vars({ i, 'a[i]': Number(a[i]) })
      h.ptr('i', i)
      h.hi(i, 'active')
      while (stack.length > 0 && Number(h.a[stack[stack.length - 1]]) < Number(h.a[i])) {
        t.line(6)
        const j = stack.pop() as number
        stv.pop()
        t.line(7)
        res[j] = Number(a[i])
        t.vars({ j, 'res[j]': res[j] as number, 'a[i]': Number(a[i]) })
        h.hi(j, 'ok')
        t.cnt('比较')
        t.out(`a[${j}] = ${a[j]} 的右边第一个更大值是 a[${i}] = ${a[i]}`)
      }
      t.line(9)
      stack.push(i)
      stv.push(i)
      t.vars({ i, st: stack.length })
      if (stack.length > 1) t.cnt('比较')
      t.out(`a[${i}] = ${a[i]} 入栈，栈内容（下标）= [${stack.join(', ')}]`)
    }

    t.line(11)
    h.ptr('i', null)
    t.out(`结果：[${res.map((x) => (x === null ? '无' : x)).join(', ')}]（「无」= 右侧没有更大值，不再与数值 -1 混淆）`)
    // 终帧只留 dim：清掉过程里的 active/ok，避免整排柱子停在橙色
    h.unhi()
    for (let i = 0; i < n; i++) if (res[i] === null) h.hi(i, 'dim')
  },
}

/* ------------------------------- 树状数组 ------------------------------- */

const BIT_CODE = [
  'void update(int i, int delta) {',
  '    for (; i <= n; i += i & -i)      // 沿 i += lowbit(i) 往上爬',
  '        bit[i] += delta;',
  '}',
  'int query(int i) {                  // 求前 i 项和',
  '    int s = 0;',
  '    for (; i > 0; i -= i & -i)       // 沿 i -= lowbit(i) 往下跳',
  '        s += bit[i];',
  '    return s;',
  '}',
]

export const fenwick: AlgoDef = {
  id: 'fenwick',
  name: '树状数组',
  cat: 'ds',
  blurb: '用 lowbit 把下标串成一棵树：单点修改与前缀和都是 O(log n)。',
  code: BIT_CODE,
  complexity: { time: 'O(log n)', space: 'O(n)' },
  theory: (n) => Math.log2(Math.max(2, n)) * 2,
  input: 'array',
  notes: [
    {
      title: 'bit[i] 管的是哪一段',
      body: 'bit[i] 存储 a[i - lowbit(i) + 1 .. i] 这一段的和，区间长度正好是 lowbit(i)。所以 i 的二进制末尾有几个 0，就管多长一段。',
      exam: '408 数据结构偶尔出现，竞赛里是必备模板。手推 bit[6] 管哪段：lowbit(6)=2，故管 a[5..6]。',
    },
    {
      title: '为什么 i += lowbit(i) 能爬到所有祖先',
      body: 'lowbit(i) 是 i 的最低位 1，加上它会把这一位进位、覆盖范围翻倍，正好跳到「包含 i 的下一层区间」。i -= lowbit(i) 则剥离最低位 1，跳到左边不重叠的区间。',
    },
    {
      title: '能做什么、不能做什么',
      body: '能做：单点修改 + 前缀和 / 区间和（差分后可做区间修改）。不能做：区间最值（需要线段树）、任意区间第 k 小（需要主席树）。',
    },
    {
      title: '与线段树对比',
      body: '树状数组常数小、代码短、空间少，但功能窄（只适合可减的运算，如加法）。线段树功能全但常数大。能用树状数组就别写线段树。',
    },
  ],
  run(t, { arr }) {
    // 不能把 n 抬到 2：custom 输入只有 1 个元素时 a 长度仍为 1，循环会读到 undefined 产生 NaN
    const n = Math.min(8, Math.max(1, arr.length))
    const a = arr.slice(0, n).map((x) => Number(x))
    // 视图留出第 0 格，和 bit[] 一样按 1 基编号渲染：格子标签 k 就是 a[k] / bit[k]
    const ah = t.array('a', ['·', ...a], {
      label: `原数组 a（1 基下标：格子 k 就是 a[k]，第 0 格不用）`,
      showIndex: true,
    })
    const bitVals: (number | string | null)[] = ['·', ...new Array(n).fill(0)]
    const bh = t.array('bit', bitVals, { label: 'bit[]（1 基下标：bit[1..n]，第 0 格不用）' })
    const bit: number[] = new Array(n + 1).fill(0)

    t.out(`树状数组 · n = ${n} · 先逐个 update 建树`)
    t.quiz({
      q: 'lowbit(x) = x & (−x)，它决定了树状数组的什么？',
      options: ['当前结点管辖的区间长度，以及跳父/跳前的步长', '数组的总长度', '更新次数的上界'],
      answer: 0,
      hint: 'x 二进制最低位 1 的权重 = 管辖长度；沿 lowbit 跳就是树上爬。',
    })

    const lowbit = (x: number) => x & -x

    const update = (i0: number, delta: number) => {
      t.line(1)
      t.vars({ i: i0, delta })
      let i = i0
      t.out(`update(${i0}, +${delta})`)
      while (i <= n) {
        t.line(2)
        bh.ptr('i', i)
        bh.hi(i, 'active')
        t.line(3)
        bit[i] += delta
        t.vars({ i, 'bit[i]': bit[i] })
        bh.set(i, bit[i]) // 必须走事件，否则视图冻结、回放丢状态
        t.cnt('修改')
        t.out(`  bit[${i}] += ${delta} → ${bit[i]}（lowbit=${lowbit(i)}）`)
        i += lowbit(i)
      }
      bh.ptr('i', null)
      bh.unhi()
    }

    for (let i = 1; i <= n; i++) {
      ah.hi(i, 'active') // 视图已是 1 基：a[i] 就画在第 i 格
      update(i, a[i - 1])
      ah.unhi(i)
    }

    t.out('建树完成，开始查询前缀和')
    const query = (i0: number): number => {
      t.line(5)
      let s = 0
      let i = i0
      t.vars({ i: i0, s })
      t.out(`query(${i0})：求 a[1..${i0}] 的和`)
      while (i > 0) {
        t.line(7)
        bh.ptr('i', i)
        bh.hi(i, 'ok')
        t.line(8)
        s += bit[i]
        t.vars({ i, s })
        t.cnt('累加')
        t.out(`  累加 bit[${i}] = ${bit[i]}，累计 ${s}（lowbit=${lowbit(i)}）`)
        i -= lowbit(i)
      }
      bh.ptr('i', null)
      bh.unhi()
      return s
    }

    const q1 = query(Math.min(5, n))
    t.out(`query(${Math.min(5, n)}) = ${q1}`)
    const q2 = query(n)
    t.out(`query(${n}) = ${q2}（即全数组和）`)
    t.out(`bit[] = [${bit.slice(1).join(', ')}]（下标 1..${n}）`)
    // 终帧清理：别让上次查询的 ok 一路留到动画结束
    bh.unhi()
    ah.unhi()
  },
}

/* ------------------------------- 线段树 -------------------------------- */

const SEG_CODE = [
  'void build(int p, int l, int r) {',
  '    if (l == r) { tree[p] = a[l]; return; }',
  '    int m = (l + r) / 2;',
  '    build(p * 2, l, m);',
  '    build(p * 2 + 1, m + 1, r);',
  '    tree[p] = tree[p * 2] + tree[p * 2 + 1];   // 左右合并',
  '}',
  'int query(int p, int l, int r, int ql, int qr) {',
  '    if (ql <= l && r <= qr) return tree[p];    // 完全覆盖，直接返回',
  '    int m = (l + r) / 2, s = 0;',
  '    if (ql <= m)       s += query(p * 2,     l, m,     ql, qr);',
  '    if (qr >  m)       s += query(p * 2 + 1, m + 1, r, ql, qr);',
  '    return s;',
  '}',
]

export const segmentTree: AlgoDef = {
  id: 'segmentTree',
  name: '线段树（建树 + 区间查询）',
  cat: 'ds',
  blurb: '每个结点管一个区间，区间和记在结点上。查询时把区间拆成 O(log n) 个整段。',
  code: SEG_CODE,
  complexity: { time: 'O(log n)', space: 'O(4n)' },
  theory: (n) => Math.log2(Math.max(2, n)) * 3,
  input: 'array',
  notes: [
    {
      title: '为什么要开 4n 的空间',
      body: '用 p*2 / p*2+1 的堆式编号，n 个叶子会让下标最大达到约 4n。开 2n 会越界，这是最常见的 RE 原因。',
      exam: '竞赛模板题必踩的坑：树状数组开 n+1，线段树开 4n。',
    },
    {
      title: '查询为什么 O(log n)',
      body: '每次递归最多向两侧各分一次，但被完全覆盖的区间立即返回。被访问的结点数不超过 4·log n，所以是 O(log n)。',
    },
    {
      title: '懒标记 lazy',
      body: '区间修改时不能一路改到叶子（那是 O(n)），而是给整段打标记、只更新该结点的和。下次访问到子结点时再把标记下推（pushdown）。',
      exam: '408 一般不考 lazy，但竞赛里「区间加 + 区间求和」必须写 pushdown。',
    },
    {
      title: '能解决什么树状数组解决不了的',
      body: '区间最值（RMQ）、区间赋值、区间加乘混合、求区间内第一个满足条件的位置。这些不可减或需要复合标记的操作，树状数组无能为力。',
    },
  ],
  run(t, { arr }) {
    // 不能把 n 抬到 2：custom 输入只有 1 个元素时 a 长度仍为 1，循环会读到 undefined 产生 NaN
    const n = Math.min(8, Math.max(1, arr.length))
    const a = arr.slice(0, n).map((x) => Number(x))
    const ah = t.array('a', a.slice(), { label: '原数组 a' })
    const th = t.tree('seg', { label: '线段树（节点内为区间和，下方标注管辖区间）' })

    const ids: Record<number, Id> = {}
    const sums: Record<number, number> = {}

    const build = (p: number, l: number, r: number): Id => {
      t.line(1)
      const id = th.node(0, { tag: `[${l},${r}]` })
      ids[p] = id
      // 根一确定就挂上：否则建树全程所有节点都是「不可达」，挤成一条水平线
      if (p === 1) th.root(id)
      th.hi(id, 'active')
      if (l === r) {
        t.line(2)
        sums[p] = a[l]
        t.vars({ p, l, r, sum: sums[p] })
        th.setVal(id, a[l])
        th.hi(id, 'ok')
        t.out(`叶子 [${l},${r}] = a[${l}] = ${a[l]}`)
        return id
      }
      t.line(3)
      const m = (l + r) >> 1
      t.vars({ p, l, r, m }) // 中点算出来先落一帧，避免 3→4 空跳
      t.line(4)
      const L = build(p * 2, l, m)
      t.line(5)
      const R = build(p * 2 + 1, m + 1, r)
      th.setLeft(id, L)
      th.setRight(id, R)
      t.line(6)
      sums[p] = (sums[p * 2] ?? 0) + (sums[p * 2 + 1] ?? 0)
      t.vars({ p, l, r, sum: sums[p] })
      th.setVal(id, sums[p])
      th.hi(id, 'ok')
      t.out(`区间 [${l},${r}] 的和 = ${sums[p * 2]} + ${sums[p * 2 + 1]} = ${sums[p]}`)
      return id
    }

    t.out(`线段树 · n = ${n} · 自顶向下建树`)
    const root = build(1, 0, n - 1)
    th.root(root)
    th.unhi()
    t.out('建树完成')

    // 查询 [ql, qr]
    const ql = Math.min(2, n - 1)
    const qr = Math.min(5, n - 1)
    t.out(`查询区间 [${ql}, ${qr}] 的和`)
    for (let i = ql; i <= qr; i++) ah.hi(i, 'active')

    const visited: (number | string)[] = []
    const query = (p: number, l: number, r: number): number => {
      t.line(8)
      const id = ids[p]
      visited.push(id)
      th.hi(id, 'cmp')
      if (ql <= l && r <= qr) {
        t.line(9)
        t.vars({ p, l, r, sum: sums[p] ?? 0 })
        th.hi(id, 'ok')
        t.out(`  [${l},${r}] 被完全覆盖，直接取 ${sums[p]}`)
        return sums[p] ?? 0
      }
      t.line(10)
      const m = (l + r) >> 1
      let s = 0
      if (ql <= m) {
        t.line(11)
        s += query(p * 2, l, m)
        t.vars({ p, s })
      }
      if (qr > m) {
        t.line(12)
        s += query(p * 2 + 1, m + 1, r)
        t.vars({ p, s })
      }
      return s
    }

    const ans = query(1, 0, n - 1)
    t.out(`区间 [${ql}, ${qr}] 的和 = ${ans}`)
    t.line(13)
    t.vars({ ans })
    th.unhi()
    // 参与查询的结点（含完全覆盖段）标 ok；未参与的才标 dim——否则查询路径也被刷成「已排除」
    const seen = new Set(visited)
    for (const p of Object.keys(ids)) {
      const id = ids[Number(p)]
      th.hi(id, seen.has(id) ? 'ok' : 'dim')
    }
    for (let i = 0; i < n; i++) ah.hi(i, i >= ql && i <= qr ? 'ok' : 'dim')
    t.out(`参与查询的结点已标出（绿 = 被完全覆盖或走过的路径，灰 = 与本区间无关）`)
    // 注意：到这里就结束——随后再把全树全表刷成 dim 会与上一行的图例自相矛盾（终帧整树全灰）
  },
}
