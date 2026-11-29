import type { AlgoDef } from '../types'
import type { TreeH } from '../../core/tracer'
import { treeSpec } from '../inputSpecs'

/* ----------------------------- 树链剖分（重链剖分） ---------------------------- */

const CODE = [
  'void dfs1(int u, int f) {                   // ① 求重儿子',
  '    fa[u] = f; dep[u] = dep[f] + 1; sz[u] = 1;',
  '    for (int v : children(u)) {',
  '        dfs1(v, u); sz[u] += sz[v];',
  '        if (sz[v] > sz[son[u]]) son[u] = v; // 挑最大子树',
  '    }',
  '}',
  'void dfs2(int u, int t) {                   // ② 连重链编 dfn',
  '    top[u] = t; dfn[u] = ++timer; seq[timer] = u;',
  '    if (son[u] != 0) dfs2(son[u], t);       // 优先走重儿子',
  '    for (int v : children(u))',
  '        if (v != son[u]) dfs2(v, v);        // 轻儿子另起新链',
  '}',
  'void queryPath(int u, int v) {              // ③ 跳重链查路径',
  '    while (top[u] != top[v]) {',
  '        if (dep[top[u]] < dep[top[v]]) swap(u, v);',
  '        visitRange(dfn[top[u]], dfn[u]);    // 链上连续区间',
  '        u = fa[top[u]];',
  '    }',
  '    visitRange(min(dfn[u], dfn[v]), max(dfn[u], dfn[v]));',
  '}',
]

interface TN {
  v: number
  l?: TN
  r?: TN
}

const DEMO: TN = {
  v: 1,
  l: { v: 2, l: { v: 4, l: { v: 8 }, r: { v: 9 } }, r: { v: 5 } },
  r: { v: 3, l: { v: 6 }, r: { v: 7, r: { v: 10 } } },
}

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

export const hld: AlgoDef = {
  id: 'hld',
  name: '树链剖分（重链剖分）',
  cat: 'tree',
  blurb:
    '两遍 DFS 把树拆成若干重链：先统计子树找重儿子，再优先走重儿子分配 DFS 序，使树上路径拆为 O(log n) 段连续区间。',
  code: CODE,
  complexity: { time: 'O(n) 剖分 + O(log²n) 路径查询', space: 'O(n)' },
  input: 'scale',
  inputSpec: treeSpec,
  maxN: 31,
  notes: [
    {
      title: '为什么要先走重儿子（dfs2）',
      body: 'dfs2 优先进入重儿子 son[u] 并继承链顶 top[u] = t，同一条重链上的结点会获得连续递增的 DFS 序 dfn。这样树上任意一条重链在 seq 数组里就是一段连续区间，可以直接交给线段树或树状数组维护。',
      exam: '竞赛高频模板：树链剖分本身只负责把“树上路径”翻译成 O(log n) 段“数组连续区间”，真正求和/最值靠线段树。',
    },
    {
      title: '为什么最多跳 O(log n) 条重链',
      body: '每走过一条轻边（从子链顶跳到父亲 fa[top[u]]），所在子树规模至少翻倍（因为轻儿子子树大小 ≤ 父子树大小的一半），所以从任意点跳到根最多经过 ⌊log₂n⌋ 条轻边，即最多跨 O(log n) 条重链。',
    },
    {
      title: '顺便能 O(log n) 求 LCA',
      body: 'queryPath 的循环结束时 u 和 v 落在同一条重链上，深度更小的那个就是 LCA(u, v)——常数比倍增 LCA 更小，且空间仅 O(n)。',
    },
  ],
  run(t, input) {
    const customTree = input?.custom?.tree as (number | null)[] | undefined
    const rootModel = customTree ? fromLevel(customTree) : DEMO

    const th: TreeH = t.tree('tree', { label: '原树结构（标签展示 sz / 链顶 top）' })
    const recs: { val: number; l: number; r: number }[] = []
    const treeIds: number[] = []

    const buildRec = (node: TN): number => {
      const idx = recs.length
      recs.push({ val: node.v, l: -1, r: -1 })
      const tid = th.node(node.v) as number
      treeIds.push(tid)
      if (node.l) {
        const li = buildRec(node.l)
        recs[idx].l = li
        th.setLeft(tid, treeIds[li])
      }
      if (node.r) {
        const ri = buildRec(node.r)
        recs[idx].r = ri
        th.setRight(tid, treeIds[ri])
      }
      return idx
    }
    buildRec(rootModel)
    th.root(treeIds[0])

    const n = recs.length
    const seqArr = t.array('dfn', new Array(n).fill(null), {
      label: 'DFS 序 seq[0..n-1]（同条重链在数组里连续）',
      max: Math.max(10, ...recs.map((r) => Math.abs(r.val))),
    })

    const fa = new Array(n).fill(-1)
    const dep = new Array(n).fill(0)
    const sz = new Array(n).fill(0)
    const son = new Array(n).fill(-1)
    const top = new Array(n).fill(0)
    const dfn = new Array(n).fill(0)
    const seq = new Array(n).fill(0)

    const childrenOf = (u: number): number[] => {
      const ch: number[] = []
      if (recs[u].l >= 0) ch.push(recs[u].l)
      if (recs[u].r >= 0) ch.push(recs[u].r)
      return ch
    }

    t.out(`树链剖分 · 共 ${n} 个结点`)

    // ① dfs1：求父、深度、子树大小与重儿子
    const dfs1 = (u: number, f: number) => {
      t.pushFrame(`dfs1(${recs[u].val})`)
      t.line(2)
      fa[u] = f
      dep[u] = f >= 0 ? dep[f] + 1 : 0
      sz[u] = 1
      th.hi(treeIds[u], 'active')
      t.vars({ u: recs[u].val, dep: dep[u], sz: 1 })
      t.cnt('dfs1访问')

      for (const v of childrenOf(u)) {
        t.line(3)
        t.line(4)
        dfs1(v, u)
        sz[u] += sz[v]
        t.line(5)
        if (son[u] < 0 || sz[v] > sz[son[u]]) {
          son[u] = v
          t.vars({ u: recs[u].val, son: recs[v].val, 'sz[u]': sz[u] })
        }
      }
      th.tag(treeIds[u], `sz=${sz[u]}${son[u] >= 0 ? ` ★${recs[son[u]].val}` : ''}`)
      th.hi(treeIds[u], 'visit')
      t.popFrame()
    }
    dfs1(0, -1)
    t.out('第一遍 dfs1 完成：已标出每个结点的子树大小 sz 与重儿子 ★')

    // ② dfs2：优先重儿子分配连续 DFS 序
    let timer = 0
    const dfs2 = (u: number, tp: number) => {
      t.pushFrame(`dfs2(${recs[u].val}, top=${recs[tp].val})`)
      t.line(9)
      top[u] = tp
      const pos = timer++
      dfn[u] = pos
      seq[pos] = u
      seqArr.set(pos, recs[u].val)
      seqArr.hi(pos, u === tp ? 'pivot' : 'ok')
      th.tag(treeIds[u], `top=${recs[tp].val} #${pos}`)
      th.hi(treeIds[u], u === tp ? 'pivot' : 'ok')
      t.cnt('dfs2编号')
      t.vars({ u: recs[u].val, top: recs[tp].val, dfn: pos })
      t.out(`dfs2(${recs[u].val})：链顶 top=${recs[tp].val}，分配 dfn[${recs[u].val}] = ${pos}`)

      if (son[u] >= 0) {
        t.line(10)
        dfs2(son[u], tp)
      }
      for (const v of childrenOf(u)) {
        t.line(11)
        if (v !== son[u]) {
          t.line(12)
          dfs2(v, v)
        }
      }
      t.popFrame()
    }
    dfs2(0, 0)
    t.out('第二遍 dfs2 完成：紫色为链顶，同一重链在下方 seq 数组中连续')

    // ③ 演示一次重链路径查询（取 dfn 最远的两叶节点或固定两个节点）
    let qU = n >= 2 ? seq[n - 1] : 0
    let qV = 0
    for (let i = n - 1; i >= 0; i--) {
      const cand = seq[i]
      if (top[cand] !== top[qU]) {
        qV = cand
        break
      }
    }
    if (qU !== qV) {
      t.pushFrame(`query(${recs[qU].val}, ${recs[qV].val})`)
      t.out(`查询路径 ${recs[qU].val} ↔ ${recs[qV].val}（每次跳一条重链区间）`)
      seqArr.unhi()
      let u = qU
      let v = qV
      th.ptr('u', treeIds[u])
      th.ptr('v', treeIds[v])
      while (top[u] !== top[v]) {
        t.line(15)
        if (dep[top[u]] < dep[top[v]]) {
          t.line(16)
          const tmp = u
          u = v
          v = tmp
        }
        t.line(17)
        const l = dfn[top[u]]
        const r = dfn[u]
        seqArr.range([l, r])
        for (let k = l; k <= r; k++) {
          seqArr.hi(k, 'path')
          th.hi(treeIds[seq[k]], 'path')
        }
        t.cnt('区间段')
        t.vars({ u: recs[u].val, top: recs[top[u]].val, l, r })
        t.out(`  处理重链区间 [${l}, ${r}]（结点 ${recs[top[u]].val}..${recs[u].val}）`)
        t.line(18)
        u = fa[top[u]]
        th.ptr('u', u >= 0 ? treeIds[u] : null)
      }
      t.line(20)
      const l = Math.min(dfn[u], dfn[v])
      const r = Math.max(dfn[u], dfn[v])
      seqArr.range([l, r])
      for (let k = l; k <= r; k++) {
        seqArr.hi(k, 'path')
        th.hi(treeIds[seq[k]], 'path')
      }
      t.cnt('区间段')
      t.out(`  同链收尾区间 [${l}, ${r}]，路径查询完成（共拆成上述连续区间）`)
      th.ptr('u', null)
      th.ptr('v', null)
      t.popFrame()
    }
  },
}
