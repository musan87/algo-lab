import type { AlgoDef } from '../types'
import type { ArrayH, MatrixH, TreeH } from '../../core/tracer'

/* --------------------------- 败者树 · k 路归并 --------------------------- */

const K = 4
const RUN_NAME = ['R1', 'R2', 'R3', 'R4']
/** 内置示例：元素不足 4 个时代替输入，保证 4 个顺串都不空 */
const SAMPLE = [17, 5, 23, 9, 41, 30, 2, 19, 55, 12, 36, 8]

const CODE = [
  '// 叶子=各顺串当前头元素；内部结点=败者；根=胜者',
  'void buildLoserTree(int[] head) {',
  '    for (int i = 0; i < k; i++) leaf[i] = head[i];',
  '    for (int p = k - 1; p >= 1; p--) play(p);  // 逐场比较，存败者',
  '    winner = champ;                        // 根 = 冠军所在的顺串下标',
  '}',
  'void play(int p) {                             // 结点 p 这一场比赛',
  '    int a = winOf(left(p)), b = winOf(right(p));',
  '    if (leaf[a] <= leaf[b]) { loseOf(p) = b; winOf(p) = a; }',
  '    else                    { loseOf(p) = a; winOf(p) = b; }',
  '}',
  'void adjust(int s) {                           // s 号顺串输出后指针前移',
  '    for (int p = (s + k) / 2; p > 0; p /= 2) {',
  '        int b = loseOf(p);                     // p 处上一场的败者',
  '        if (leaf[s] <= leaf[b]) loseOf(p) = b; // 新来的赢，继续上送',
  '        else { loseOf(p) = s; s = b; }         // 新来的输，换 b 上送',
  '    }',
  '    winner = s;                                // 新的全场冠军（顺串下标）',
  '}',
  'void kWayMerge(Run[] r) {',
  '    buildLoserTree(heads);',
  '    for (int m = 0; m < n; m++) {',
  '        output(leaf[winner]); r[winner].i++;',
  '        adjust(winner);                // 耗尽方用 ∞ 参与，仍要重赛', // 24
  '    }',
  '}',
]

export const loserTree: AlgoDef = {
  id: 'loserTree',
  name: '败者树与多路归并（外部排序）',
  cat: 'sort',
  blurb:
    '把 k 个有序顺串合并成一个有序序列：内部结点记「败者」，每输出一个元素只需沿一条路径比较 ⌈log₂k⌉ 次。',
  code: CODE,
  complexity: { time: 'O(n log k)', space: 'O(k)' },
  // 建树 k-1 = 3 次比较 + 每次输出（共 n-1 次重构）× ⌈log₂k⌉ = 2 次 = 2n+1，与实测口径一致
  theory: (n) => 2 * Math.max(1, n) + 1,
  input: 'array',
  maxN: 12,
  notes: [
    {
      title: '为什么败者树比「每次扫 k 个」快',
      body: '朴素 k 路归并每输出一个元素都要扫一遍 k 个顺串的头元素找最小，代价 O(k)；败者树把每场比赛的「败者」留在内部结点，新头元素只需沿自己到根的那条路径重赛，路径长 ⌈log₂k⌉，所以每输出一个元素 O(log k)。k 越大差距越明显（k=4 时 3 次 → 2 次，k=8 时 7 次 → 3 次）。',
      exam: '408 高频：k 路归并「每选出一个最小元素，最多比较 ⌈log₂k⌉ 次」，这是败者树存在的理由。',
    },
    {
      title: '败者树与堆的区别',
      body: '堆的父结点存「胜者」，调整时要自上而下逐层比较，必要时还要交换结点；败者树的内部结点存「败者」，一次重构只沿叶→根一条路径、每层比一次，败者留在原地、胜者继续上送，不做完全交换。所以败者树重构的常数更小，多路归并普遍用它而不是堆。',
      exam: '辨析题：败者树根记的是「冠军」而不是败者（严蔚敏版把冠军单独放在 ls[0]），其余内部结点记败者。',
    },
    {
      title: '外部排序的瓶颈是 IO，不是比较',
      body: '外部排序的耗时 ≈ 内外存读写次数。m 个初始归并段做 k 路归并需 ⌈log_k m⌉ 趟，k 增大 → 归并趟数减少 → IO 显著减少。代价是内存里要同时开 k 个输入缓冲区（外加一个输出缓冲区），k 受内存大小限制；而比较次数只涨到 O(log k)，不会成为新瓶颈。',
      exam: '计算题：给初始归并段数 m、路数 k、缓冲区大小，求归并趟数与总读写次数。',
    },
    {
      title: '顺串从哪来：置换-选择排序',
      body: '败者树之前要先有「初始归并段」。用置换-选择排序（同样靠败者树选出最小值）生成的平均长度可达内存工作区大小的 2 倍，比简单「读满内存内排序」得到的顺串更长，从而减少初始段数 m，进一步减少归并趟数。',
      exam: '408 考点链：置换-选择排序 → 最佳归并树（哈夫曼树）→ k 路归并的趟数。',
    },
  ],
  run(t, { arr }) {
    // 顺串由输入派生：取前 12 个元素均分成 4 段，每段各自升序
    let src = arr
      .slice(0, 12)
      .map((x) => Number(x))
      .filter((x) => Number.isFinite(x))
    if (src.length < K) src = SAMPLE.slice()
    const n = src.length

    // 均分：前 n%k 段各多 1 个元素，保证恰好 4 段且段段非空
    const sizes = Array.from({ length: K }, (_, i) => Math.floor(n / K) + (i < n % K ? 1 : 0))
    const runs: number[][] = []
    let from = 0
    for (let r = 0; r < K; r++) {
      runs.push(src.slice(from, from + sizes[r]).sort((a, b) => a - b))
      from += sizes[r]
    }
    const maxLen = Math.max(...sizes)
    const maxVal = Math.max(1, ...src)

    /* ------------------------------ 三个视图 ------------------------------ */
    const mh: MatrixH = t.matrix('runs', K, maxLen, {
      label: 'k 个已排序顺串',
      rowLabels: RUN_NAME,
      values: runs.map((run) => Array.from({ length: maxLen }, (_, c) => (c < run.length ? run[c] : null))),
      title: '每行一个顺串（已各自升序），高亮格 = 该顺串当前的输出指针',
    })
    const th: TreeH = t.tree('loser', { label: '败者树：叶=顺串头，内部结点=败者，根=胜者' })
    const out: ArrayH = t.array('out', Array.from({ length: n }, () => null), {
      label: '归并输出（逐个追加）',
      max: maxVal,
    })

    const ptr = runs.map(() => 0)
    const headVal = (i: number) =>
      ptr[i] < runs[i].length ? runs[i][ptr[i]] : Number.POSITIVE_INFINITY
    const label = (i: number) =>
      `${RUN_NAME[i]}:${ptr[i] < runs[i].length ? runs[i][ptr[i]] : '∞'}`

    /* ------------------------------ 建树视图 ------------------------------ */
    t.line(3)
    t.vars({ k: K, n })
    t.out(
      `败者树 k 路归并 · k = ${K}，${n} 个元素均分成 4 个顺串：` +
        runs.map((r, i) => `${RUN_NAME[i]}=[${r.join(',')}]`).join('  '),
    )

    const leafId: number[] = []
    for (let i = 0; i < K; i++) {
      leafId[i] = th.node(label(i), { tag: `余${runs[i].length}` }) as number
      mh.hi(i, 0, 'active')
    }
    // p=3 管 R3/R4，p=2 管 R1/R2，p=1 是最终赛（存 lose[1]），root 才是冠军
    const p3 = th.node('—', { left: leafId[2], right: leafId[3], tag: '败者' }) as number
    const p2 = th.node('—', { left: leafId[0], right: leafId[1], tag: '败者' }) as number
    const p1 = th.node('—', { left: p2, right: p3, tag: '败者' }) as number
    const root = th.node('—', { left: p1, right: null, tag: '胜者' }) as number
    th.root(root)

    /**
     * 一场比赛：比较 x、y 两个叶子当前的头元素，返回胜者/败者（均为叶子编号）。
     * lnIf/lnElse 映射到伪代码的 if/else 两行：建树用 9/10，adjust 用 15/16。
     */
    const battle = (x: number, y: number, lnIf = 9, lnElse = 10) => {
      t.cnt('比较')
      t.line(lnIf)
      const vx = headVal(x)
      const vy = headVal(y)
      const w = vx <= vy ? x : y
      const l = w === x ? y : x
      if (w === y) t.line(lnElse) // y 更小 → 走 else 分支
      t.vars({ a: label(x), b: label(y), loser: RUN_NAME[l] })
      th.hi([leafId[x], leafId[y]], 'cmp')
      t.out(`${label(x)} 与 ${label(y)} 比较 → 胜者 ${RUN_NAME[w]}，败者 ${RUN_NAME[l]} 上台`)
      th.unhi([leafId[x], leafId[y]])
      th.hi(leafId[w], 'ok')
      return { w, l }
    }

    // win[p] = 结点 p 这场比赛的胜者（叶子编号）；lose[p] = 败者
    const win = [0, 0, 0, 0]
    const lose = [0, 0, 0, 0]

    /* ------------------------------ 自底向上建树 ------------------------------ */
    t.line(4)
    const b3 = battle(2, 3)
    win[3] = b3.w
    lose[3] = b3.l
    th.setVal(p3, label(b3.l))
    t.vars({ p: 3, loser: label(b3.l) })

    t.line(4)
    const b2 = battle(0, 1)
    win[2] = b2.w
    lose[2] = b2.l
    th.setVal(p2, label(b2.l))
    t.vars({ p: 2, loser: label(b2.l) })

    t.line(4)
    const b1 = battle(win[2], win[3])
    win[1] = b1.w
    lose[1] = b1.l
    th.setVal(p1, label(b1.l)) // lose[1] 也要有结点承载，否则树里看不到最终赛的败者
    th.setVal(root, label(b1.w))
    t.line(5)
    t.vars({ champion: label(b1.w), loser: label(b1.l) })
    t.out(`建树完成：根结点记录的胜者 ${label(b1.w)} 是当前最小，先输出它（建树共 3 次比较）`)
    const buildCmp = t.counts['比较'] ?? 0

    /* -------------------------------- 归并输出 ------------------------------- */
    for (let m = 0; m < n; m++) {
      t.line(22)
      const s = win[1] // ls[0]：冠军所在的顺串
      const v = headVal(s)
      t.line(23)
      t.vars({ m, from: RUN_NAME[s], val: v })
      out.set(m, v)
      out.hi(m, 'ok')
      mh.hi(s, ptr[s], 'dim') // 该格已被取走 → 划掉
      t.out(`输出第 ${m + 1} 个元素：${RUN_NAME[s]} 的 ${v}`)
      ptr[s]++

      if (ptr[s] < runs[s].length) {
        mh.hi(s, ptr[s], 'active') // 顺串头前移
        th.setVal(leafId[s], label(s))
        th.tag(leafId[s], `余${runs[s].length - ptr[s]}`)
      } else {
        th.setVal(leafId[s], `${RUN_NAME[s]}:∞`)
        th.tag(leafId[s], '耗尽')
      }
      if (m === n - 1) break // 最后一个元素无需重构

      /* -------- adjust(s)：从叶到根重赛，路径长 ⌈log₂k⌉ = 2 -------- */
      t.line(24)
      const p = s < 2 ? 2 : 3
      t.line(14)
      t.vars({ p, s: RUN_NAME[s], b: RUN_NAME[lose[p]] })
      const r1 = battle(s, lose[p], 15, 16)
      win[p] = r1.w
      lose[p] = r1.l
      th.setVal(p === 2 ? p2 : p3, label(r1.l))

      t.line(14)
      t.vars({ p: 1, s: RUN_NAME[r1.w], b: RUN_NAME[lose[1]] })
      const r2 = battle(r1.w, lose[1], 15, 16)
      win[1] = r2.w
      lose[1] = r2.l
      th.setVal(p1, label(r2.l))
      th.setVal(root, label(r2.w))
      t.line(18)
      t.vars({ champion: label(r2.w) })
    }

    /* --------------------------------- 收尾 --------------------------------- */
    const total = t.counts['比较'] ?? 0
    t.out(`归并完成：${n} 个元素全部有序输出`)
    t.out(
      `比较共 ${total} 次 = 建树 ${buildCmp} 次 + 重构 ${n - 1} 次 × 2 次；` +
        `k 路归并每输出一个元素最多比较 ⌈log₂k⌉ = ${Math.ceil(Math.log2(K))} 次，` +
        `朴素「每次扫 k 个」要 k-1 = ${K - 1} 次`,
    )
  },
}
