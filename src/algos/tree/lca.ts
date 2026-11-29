import type { AlgoDef } from '../types'
import type { TreeH } from '../../core/tracer'
import { treeSpec } from '../inputSpecs'

/* -------------------------------- 最近公共祖先（倍增） -------------------------------- */

const CODE = [
  'void preprocess(Node root) {', // 1
  '    dep[root] = 0;  up[0][root] = root;  q.push(root);', // 2
  '    while (!q.empty()) {                     // BFS：先求深度与父亲', // 3
  '        Node u = q.pop();', // 4
  '        for (Node v : {u.left, u.right}) {', // 5
  '            if (v == null) continue;', // 6
  '            dep[v] = dep[u] + 1;  up[0][v] = u;  q.push(v);', // 7
  '        }', // 8
  '    }', // 9
  '    for (int k = 1; k < LOG; k++)             // 倍增递推', // 10
  '        for (int v = 0; v < n; v++)', // 11
  '            up[k][v] = up[k - 1][ up[k - 1][v] ];', // 12
  '}', // 13
  'int lca(int a, int b) {', // 14
  '    if (dep[a] < dep[b]) { int t = a; a = b; b = t; }', // 15
  '    int d = dep[a] - dep[b];', // 16
  '    for (int k = 0; d > 0; k++, d >>= 1)       // ① 深的先提到同层', // 17
  '        if ((d & 1) == 1) a = up[k][a];', // 18
  '    if (a == b) return a;', // 19
  '    for (int k = LOG - 1; k >= 0; k--)         // ② 一起向上跳', // 20
  '        if (up[k][a] != up[k][b]) { a = up[k][a]; b = up[k][b]; }', // 21
  '    return up[0][a];                          // 再上一步就是公共祖先', // 22
  '}', // 23
]

interface TN {
  v: number
  l?: TN
  r?: TN
}

/** 内置演示树（9 个结点，值按层序编成 1..9，便于对照倍增表的列号） */
const DEMO: TN = {
  v: 1,
  l: { v: 2, r: { v: 4, l: { v: 6 }, r: { v: 7, r: { v: 9 } } } },
  r: { v: 3, r: { v: 5, r: { v: 8 } } },
}

/** 层序数组（# = 空位）→ 内部树结构，下标 i 的孩子是 2i+1 / 2i+2 */
function fromLevel(order: (number | null)[]): TN {
  const at = (i: number): TN | undefined => {
    if (i >= order.length || order[i] === null) return undefined
    const x: TN = { v: order[i] as number }
    const l = at(2 * i + 1)
    const r = at(2 * i + 2)
    if (l) x.l = l
    if (r) x.r = r
    return x
  }
  return at(0) ?? DEMO
}

export const lca: AlgoDef = {
  id: 'lca',
  name: '最近公共祖先（倍增）',
  cat: 'tree',
  blurb:
    '先把每个结点往上 2^k 步的祖先打表（up[k][v]），查询时把深的先提到同层，再一起倍增上跳——单次 O(log n)。',
  code: CODE,
  complexity: { time: 'O(n log n) 预处理 + O(log n) / 次查询', space: 'O(n log n)' },
  input: 'scale',
  inputSpec: treeSpec,
  maxN: 31,
  notes: [
    {
      title: '倍增表的递推含义：up[k][v] = up[k-1][ up[k-1][v] ]',
      body: '往上走 2^k 步 = 先走 2^(k-1) 步，再走 2^(k-1) 步。所以只要按 k 从小到大填表，每一格都能由上一行两个已知格拼出来，预处理 O(n log n) 个格子、每格 O(1)。',
      exam: '408/机试高频：手写 up 表时先把 up[0][v]（父结点）填满，再逐行推。根结点令 up[*][root] = root（自环），这样越界上跳永远停在根，不用额外判空。',
    },
    {
      title: '查询为什么要分两段',
      body: '① 深度不同时，先让深的那个单独上跳 |dep[a]−dep[b]| 层（把差值二进制拆成若干 2^k）——两者同层后才可能相遇；② 同层后从大到小试探：若 up[k][a] ≠ up[k][b] 就一起跳，否则跳过这一步会越过 LCA，故不动。循环结束时 a、b 恰是 LCA 的两个孩子，答案 = up[0][a]。',
      exam: '易错点：第二段的判断是「祖先不同才跳」，不是「相同才跳」；最后返回的是 up[0][a]，而不是 a 或 up[k][a]。',
    },
    {
      title: '与 Tarjan 离线 / 欧拉序 + RMQ 的取舍',
      body: '倍增：在线（必须一问一答也行）、代码短、单次 O(log n)，是三者里最好写的。Tarjan 离线：一次 DFS + 并查集，总复杂度 O(n + q)，但必须先把所有询问读进来，查询不能交错。欧拉序 + ST 表：预处理 O(n log n)、单次 O(1)，代价是常数大、要存 2n 长度的欧拉序列，还要 RMQ。',
      exam: '选型口诀：询问在线、代码短 → 倍增；询问一次性全给且量大 → Tarjan；询问量极大且要 O(1) → 欧拉序 + ST。',
    },
    {
      title: '倍增还能干什么',
      body: '把「向上跳」换成任意可结合、可二分拼接的路径信息（路径最值、路径和、边权 min），就能做树上「静态路径查询」；再配合 LCA 可求树上两点距离 = dep[a] + dep[b] − 2·dep[lca]。',
    },
  ],
  run(t, input) {
    const tree = input?.custom?.tree as (number | null)[] | undefined
    const th: TreeH = t.tree('lca', { label: '二叉树（查询的两个结点高亮，向上跳过的路径点亮）' })

    /* ---------- 1. 层序数据 → 记录表（-1 表示空孩子） ---------- */
    const recs: { v: number; l: number; r: number }[] = []
    const flat = (x: TN): number => {
      const i = recs.length
      recs.push({ v: x.v, l: -1, r: -1 })
      if (x.l) recs[i].l = flat(x.l)
      if (x.r) recs[i].r = flat(x.r)
      return i
    }
    flat(tree ? fromLevel(tree) : DEMO)

    /* ---------- 2. BFS 改成 0..n-1 的紧凑编号（父的列号一定小于孩子） ---------- */
    const pos = new Map<number, number>()
    const order: number[] = []
    const recPar = new Map<number, number>()
    const q: number[] = [0]
    while (q.length > 0) {
      const r = q.shift() as number
      pos.set(r, order.length)
      order.push(r)
      for (const ch of [recs[r].l, recs[r].r]) {
        if (ch < 0) continue
        recPar.set(ch, r)
        q.push(ch)
      }
    }
    const n = order.length
    const val = order.map((r) => recs[r].v)
    const par = order.map((r) => (r === 0 ? -1 : (pos.get(recPar.get(r) as number) as number)))
    const lc = order.map((r) => (recs[r].l >= 0 ? (pos.get(recs[r].l) as number) : -1))
    const rc = order.map((r) => (recs[r].r >= 0 ? (pos.get(recs[r].r) as number) : -1))

    /* ---------- 3. 后序创建视图结点（每个结点只发一条 node 事件） ---------- */
    const tid: number[] = new Array(n).fill(0)
    const create = (i: number): number => {
      const L = lc[i] >= 0 ? create(lc[i]) : null
      const R = rc[i] >= 0 ? create(rc[i]) : null
      const id = th.node(val[i], { left: L, right: R }) as number
      tid[i] = id
      return id
    }
    th.root(create(0))

    /* ---------- 4. 先用同样的规则静算一遍深度，只为了定 LOG 与视图量程 ---------- */
    const dep0: number[] = new Array(n).fill(0)
    for (let i = 0; i < n; i++) if (par[i] >= 0) dep0[i] = dep0[par[i]] + 1
    const maxDep = Math.max(...dep0)
    const LOG = Math.max(1, Math.ceil(Math.log2(n + 1)))

    const depH = t.array('dep', Array.from({ length: n }, () => null as number | null), {
      label: 'dep：每个结点的深度（下标 = 倍增表的列号）',
      max: Math.max(1, maxDep),
    })
    const upH = t.matrix('up', LOG, n, {
      label: '倍增表 up[k][v] = 结点 v 的 2^k 级祖先（行 = 2^k，列 = 结点）',
      rowLabels: Array.from({ length: LOG }, (_, k) => `2^${k}`),
      colLabels: val.map((x) => String(x)),
      fill: null,
    })

    t.out(`最近公共祖先（倍增）· ${n} 个结点，最深 ${maxDep} 层，LOG = ⌈log₂(n+1)⌉ = ${LOG}`)
    t.out(`列号约定：第 v 列（v = 0..${n - 1}）对应结点 ${val.join(' / ')}`)
    if (tree) t.out('使用自定义层序二叉树（# 为空位）')

    /* ---------- 5. 预处理：BFS 求 dep 与 up[0] ---------- */
    const dep: number[] = new Array(n).fill(-1)
    const up: number[][] = Array.from({ length: LOG }, () => new Array(n).fill(0))

    t.line(1)
    t.out('预处理 ①：BFS 求 dep[v] 与 up[0][v]（父结点）')
    t.line(2)
    dep[0] = 0
    up[0][0] = 0
    depH.set(0, 0)
    upH.cell(0, 0, val[0])
    th.hi(tid[0], 'visit')
    t.vars({ root: val[0], dep0: 0 })
    t.out(`  根 ${val[0]}：dep = 0，up[0] = 自己（到根就停，不用判空）`)

    for (let u = 0; u < n; u++) {
      t.line(3)
      th.hi(tid[u], 'active')
      for (const v of [lc[u], rc[u]]) {
        if (v < 0) continue
        t.line(7)
        dep[v] = dep[u] + 1
        up[0][v] = u
        depH.set(v, dep[v])
        upH.cell(0, v, val[u])
        t.vars({ v: val[v], parent: val[u], dep: dep[v] })
        t.out(`  ${val[v]} 的父亲 = ${val[u]} → up[0][${v}] = ${val[u]}，dep[${v}] = ${dep[v]}`)
      }
      th.hi(tid[u], 'visit')
    }

    /* ---------- 6. 预处理：倍增递推 ---------- */
    t.out('预处理 ②：倍增递推 up[k][v] = up[k-1][ up[k-1][v] ]（往上 2^k 步 = 两个 2^(k-1) 步）')
    for (let k = 1; k < LOG; k++) {
      t.line(10)
      for (let v = 0; v < n; v++) {
        t.line(11)
        const mid = up[k - 1][v]
        t.line(12)
        up[k][v] = up[k - 1][mid]
        upH.cell(k, v, val[up[k][v]])
        t.vars({ k, v: val[v], '2^k': 1 << k, mid: val[mid], anc: val[up[k][v]] })
        t.out(`  up[${k}][${v}] = up[${k - 1}][${mid}] = ${val[up[k][v]]}`)
      }
    }
    t.out('预处理完成：表里每一格都是「往上 2^k 步」的落点')

    if (n < 2) {
      t.out('树里只有一个结点，没有可查询的结点对')
      return
    }

    /* ---------- 7. 选两个查询结点：最深的一个 + 不在它子树里的最深的一个 ---------- */
    const inSubtree = (x: number, root: number) => {
      let cur = x
      while (cur >= 0) {
        if (cur === root) return true
        cur = par[cur]
      }
      return false
    }
    const byDepth = [...Array(n).keys()].sort((x, y) => dep0[x] - dep0[y] || x - y)
    const ia0 = byDepth[n - 1]
    let ia = ia0
    let ib = -1
    for (let i = n - 1; i >= 0; i--) {
      if (i === ia || inSubtree(i, ia)) continue
      if (ib < 0 || dep0[i] > dep0[ib]) ib = i
    }
    if (ib < 0) ib = par[ia] >= 0 ? par[ia] : (ia + 1) % n


    t.out(`—— 查询 LCA(${val[ia]}, ${val[ib]})：先让深的提到同层，再一起向上跳 ——`)
    t.line(14)
    th.unhi()
    th.hi([tid[ia], tid[ib]], 'cmp')
    th.ptr('a', tid[ia])
    th.ptr('b', tid[ib])

    let a = ia
    let b = ib
    let jumps = 0

    /* ---------- 8. ① 把深的提到同层 ---------- */
    t.line(15)
    if (dep[a] < dep[b]) {
      const tmp = a
      a = b
      b = tmp
      t.out(`  dep[${val[a]}] = ${dep[a]} ≠ dep[${val[b]}] = ${dep[b]} → 互换，让 a 是更深的那个`)
      th.ptr('a', tid[a])
      th.ptr('b', tid[b])
    }
    t.line(16)
    t.vars({ a: val[a], b: val[b], d: dep[a] - dep[b] })
    t.out(`  深度差 d = ${dep[a]} − ${dep[b]} = ${dep[a] - dep[b]}，只需把 ${val[a]} 单独上提`)
    let d = dep[a] - dep[b]
    let k = 0
    while (d > 0) {
      t.line(17)
      t.vars({ k, d, a: val[a] })
      if ((d & 1) === 1) {
        t.line(18)
        const read = a // 真正被读的列（跳之前的旧 a）
        const nxt = up[k][read]
        th.hi(tid[read], 'active')
        upH.hi(k, read, 'cmp') // 高亮的是「读入的格子」：第 k 行、旧列 a
        jumps++
        t.cnt('跳步')
        t.out(`  d 的二进制第 ${k} 位是 1 → up[${k}][${val[read]}] = ${val[nxt]}，向上跳 2^${k} = ${1 << k} 层`)
        a = nxt
        upH.unhi()
        upH.hi(0, a, 'swap') // 落地后读新列：新位置在 up[0] 行的落点
        th.hi(tid[a], 'swap')
        th.ptr('a', tid[a])
        t.vars({ k, from: val[read], a: val[a], dep: dep[a] })
      } else {
        t.line(18)
        t.vars({ k, d, a: val[a] })
        t.out(`  d 的二进制第 ${k} 位是 0 → 这一步不跳`)
      }
      d >>= 1
      k++
    }

    /* ---------- 9. ② 一起向上跳 ---------- */
    t.line(19)
    let res: number
    if (a === b) {
      res = a
      t.out(`  同层后两者重合（都是 ${val[a]}）→ 答案就是它`)
    } else {
      t.out('  同层后两者不同：从大到小试探 2^k 级祖先是「是否相同」')
      for (let kk = LOG - 1; kk >= 0; kk--) {
        t.line(20)
        const ua = up[kk][a]
        const ub = up[kk][b]
        t.line(21)
        t.vars({ k: kk, 'up[a]': val[ua], 'up[b]': val[ub] })
        upH.unhi()
        upH.hi(kk, a, 'cmp')
        upH.hi(kk, b, 'cmp')
        if (ua !== ub) {
          a = ua
          b = ub
          jumps += 2
          t.cnt('跳步', 2)
          upH.unhi()
          upH.hi(0, a, 'swap') // 落地后读新列（新位置的行 0 落点）
          upH.hi(0, b, 'swap')
          th.hi([tid[a], tid[b], tid[ia], tid[ib]], 'active')
          th.ptr('a', tid[a])
          th.ptr('b', tid[b])
          t.vars({ k: kk, a: val[a], b: val[b], dep: dep[a] })
          t.out(`  2^${kk} 级祖先不同（${val[ua]} vs ${val[ub]}）→ 跳过去还没越过 LCA，两个都跳`)
        } else {
          t.out(`  2^${kk} 级祖先相同（${val[ua]}）→ 跳过去就错过了，原地不动`)
        }
      }
      t.line(22)
      res = up[0][a]
      t.out(`  两者已是 LCA 的两个孩子 → 再上一步 up[0][${val[a]}] = ${val[res]}`)
    }

    /* ---------- 10. 结果与路径高亮 ---------- */
    th.unhi()
    upH.unhi()
    th.ptr('a', null)
    th.ptr('b', null)
    const onPath = new Set<number>()
    for (let x = ia; x >= 0 && x !== res; x = par[x]) onPath.add(x)
    for (let x = ib; x >= 0 && x !== res; x = par[x]) onPath.add(x)
    th.hi([...onPath].map((i) => tid[i]), 'path')
    th.hi([tid[ia], tid[ib]], 'cmp')
    th.hi(tid[res], 'ok')
    th.ptr('LCA', tid[res])
    depH.hi([ia, ib], 'cmp')
    depH.hi(res, 'ok')

    t.out(`LCA(${val[ia]}, ${val[ib]}) = ${val[res]}（深度 ${dep[res]}），本次共跳 ${jumps} 次`)
    t.out(`预处理 O(n log n) = O(${n} × ${LOG})，单次查询 O(log n)：这里只用了 ${jumps} 次跳步`)
  },
}
