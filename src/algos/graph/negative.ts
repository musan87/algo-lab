import type { AlgoDef } from '../types'
import type { GEdge, GNode } from '../../core/types'
import { DWDigraphSpec } from '../inputSpecs'

/* ------------------------------ Bellman-Ford ----------------------------- */

/**
 * 特意设计成「Dijkstra 会算错」的图：
 * A→B 1、A→C 2，但存在负边 C→B −5。
 * Dijkstra 会先确定 B=1（比 C=2 小），之后 C 的负边想改 B 时 B 已定型，无法回改。
 */
function negGraph(): { nodes: GNode[]; edges: GEdge[] } {
  const nodes: GNode[] = [
    { id: 'A', label: 'A', x: 40, y: 110 },
    { id: 'B', label: 'B', x: 200, y: 40 },
    { id: 'C', label: 'C', x: 200, y: 190 },
    { id: 'D', label: 'D', x: 370, y: 110 },
  ]
  const raw: [string, string, number][] = [
    ['A', 'B', 1],
    ['A', 'C', 2],
    ['C', 'B', -5],
    ['B', 'D', 1],
    ['C', 'D', 4],
  ]
  return { nodes, edges: raw.map(([u, v, w]) => ({ from: u, to: v, w, dir: true })) }
}

const BF_CODE = [
  'boolean bellmanFord(int s) {',
  '    fill(dist, INF); dist[s] = 0;',
  '    for (int i = 1; i < n; i++) {              // 最多 n-1 轮',
  '        boolean changed = false;',
  '        for (Edge e : edges) {                 // 每轮扫所有边',
  '            if (dist[e.u] == INF) continue;',
  '            if (dist[e.u] + e.w < dist[e.v]) {',
  '                dist[e.v] = dist[e.u] + e.w;   // 松弛',
  '                changed = true;',
  '            }',
  '        }',
  '        if (!changed) break;                   // 本轮到不动就提前停',
  '    }',
  '    for (Edge e : edges)                       // 第 n 轮还能松 → 负环',
  '        if (dist[e.u] != INF && dist[e.u] + e.w < dist[e.v])',
  '            return false;',
  '    return true;',
  '}',
]

export const bellmanFord: AlgoDef = {
  id: 'bellmanFord',
  name: 'Bellman-Ford（含负权）',
  cat: 'graph',
  blurb: '每轮把所有边都松弛一遍，最多 n-1 轮。能处理负权边，还能判负环。',
  code: BF_CODE,
  complexity: { time: 'O(VE)', space: 'O(V)' },
  input: 'scale',
  inputSpec: DWDigraphSpec,
  notes: [
    {
      title: '为什么 n−1 轮就够',
      body: '一条最短路最多含 n−1 条边（n 个顶点不重复经过）。每轮至少能让「边数 ≤ 轮数」的最短路被确定，所以 n−1 轮后全部收敛。',
      exam: '408 必考：手算 Bellman-Ford 每轮的 dist 表。注意每轮是「基于上一轮结果同时更新」还是「边遍历边更新」——后者在同一轮内可能用到刚更新的值，两种实现结果不同，教材有明确约定。',
    },
    {
      title: '判负环为什么是第 n 轮',
      body: '若第 n 轮仍能松弛，说明存在一条经过 n 条边还能变短的路径——这只能是负环（因为简单路径最多 n−1 条边）。',
    },
    {
      title: 'Dijkstra 在这里为什么会错',
      body: '本图 C→B 的权是 −5。Dijkstra 先确定 B=1（1 < 2），之后 C 用负边想把 B 改小已来不及。Bellman-Ford 反复全边松弛，能回改。这就是「负权边禁用 Dijkstra」的具体反例。',
    },
    {
      title: 'SPFA 是它的队列优化',
      body: 'SPFA 只把「dist 被改小」的点入队，不再无脑扫所有边，平均更快但最坏退化到 O(VE)。竞赛里常用 SPFA，但出题人会卡它的最坏情况。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? negGraph()
    const g = t.graph('g', nodes, edges, { label: '带负权边的有向图（结点下方为当前 dist）' })
    const V = nodes.map((n) => String(n.id))
    const s = V[0]
    const dist: Record<string, number> = {}
    const par: Record<string, string> = {}
    const INF = Infinity
    for (const v of V) dist[v] = INF
    dist[s] = 0
    const show = (v: string) => g.nlab(v, dist[v] === INF ? '∞' : String(dist[v]))

    for (const v of V) show(v)
    g.nst(s, 'ok')
    t.out(`Bellman-Ford · 源点 ${s}，最多 ${V.length} 轮（n-1 = ${V.length - 1}，第 ${V.length} 轮用于判负环）`)

    let negCycle = false
    const negSeeds: string[] = []

    for (let round = 1; round <= V.length; round++) {
      t.line(3)
      let changed = false
      t.out(`—— 第 ${round} 轮 ——`)
      t.vars({ round })
      for (const e of edges) {
        const u = String(e.from)
        const v = String(e.to)
        const w = Number(e.w)
        t.line(5)
        if (dist[u] === INF) {
          t.line(6)
          t.out(`  ${u}→${v}：${u} 不可达，跳过`)
          continue
        }
        t.line(7)
        t.cnt('松弛判断')
        if (dist[u] + w < dist[v]) {
          // 来源被替换时，旧松弛边回落灰色——否则它一直亮着 ok，最短路树不可辨
          if (par[v] && par[v] !== u) g.est(par[v], v, 'dim')
          par[v] = u
          t.line(8)
          t.vars({ round, u, v, via: dist[u] + w, now: dist[v] === INF ? null : dist[v] })
          dist[v] = dist[u] + w
          changed = true
          show(v)
          // 第 n 轮还能松弛的边属于负环，标红（绿色是「最短路树边」的语义，不能给负环）
          g.est(u, v, round === V.length ? 'err' : 'ok')
          t.out(`  ${u}→${v}(${w})：dist[${v}] 更新为 ${dist[v]}`)
        } else {
          t.out(`  ${u}→${v}(${w})：${dist[u]} + ${w} ≥ ${dist[v] === INF ? '∞' : dist[v]}，不更新`)
          t.vars({ round, u, v, via: dist[u] + w, now: dist[v] === INF ? null : dist[v] })
        }
      }
      t.line(12)
      if (round === 1) {
        t.quiz({
          q: 'Bellman-Ford 为什么最多只需要 n−1 轮全边松弛？',
          options: [
            '一条最短路最多含 n−1 条边，每轮至少能确定「边数 ≤ 轮数」的最短路',
            '每轮至少会删掉一个顶点，所以最多 n 轮',
            '只要有负权边就需要 n 轮，正权边只需 1 轮',
          ],
          answer: 0,
          hint: 'n 个顶点的简单路径最多 n−1 条边。第 i 轮结束，所有边数 ≤ i 的最短路都已确定，所以 n−1 轮后必然收敛；第 n 轮还能松弛就说明有负环。',
        })
      }
      if (!changed) {
        t.out('  本轮没有任何更新 → 已收敛，提前结束')
        break
      }
      if (round === V.length) {
        negCycle = true
        t.line(15)
        t.out('  第 n 轮仍能松弛 → 图中存在负环，最短路无意义')
        t.out(customGraph ? '  （你的输入触发了负环：请检查图中是否有负权环）' : '  （内置示例没有负环，正常实现不会走到这里）')
        for (const e of edges) {
          const u = String(e.from)
          const v = String(e.to)
          if (dist[u] !== INF && dist[u] + Number(e.w) < dist[v]) negSeeds.push(v)
        }
      }
    }

    if (negCycle) {
      // 沿 par 前驱链走 n 步必落入负环，再把环整圈收集出来
      let x = negSeeds[0] ?? s
      for (let i = 0; i < V.length; i++) x = par[x] ?? x
      const cyc: string[] = []
      let y = x
      for (let i = 0; i <= V.length && !cyc.includes(y); i++) {
        cyc.push(y)
        y = par[y] ?? y
      }
      t.line(16)
      cyc.reverse() // par 链是「从环上结点指回来源」，收集顺序正好逆着边方向，倒过来才是 A→B→C→A
      for (const v of cyc) g.nst(v, 'err')
      t.out(`  负环上的结点：${cyc.join(' → ')} → ${cyc[0]}（红色）`)
      t.out('return false —— 存在负环，最短路无意义')
    } else {
      // 正常结束走的是 BF_CODE 最后一行 return true（第 17 行），
      // 第 16 行 return false 只属于「检测到负环」的分支
      t.line(17)
      t.out('return true —— 所有最短路已收敛')
    }

    t.out(`最终 dist：${V.map((v) => `${v}=${dist[v] === INF ? '∞' : dist[v]}`).join('  ')}`)
    if (!customGraph) {
      t.out('对比：Dijkstra 会得到 B=1、D=2，而正确答案是 B=-3、D=-2')
    }
  },
}

/* ------------------------------- 关键路径 AOE ------------------------------ */

function aoeGraph(): { nodes: GNode[]; edges: GEdge[] } {
  const nodes: GNode[] = [
    { id: 'v1', label: 'v1', x: 40, y: 120 },
    { id: 'v2', label: 'v2', x: 170, y: 40 },
    { id: 'v3', label: 'v3', x: 170, y: 200 },
    { id: 'v4', label: 'v4', x: 310, y: 120 },
    { id: 'v5', label: 'v5', x: 440, y: 40 },
    { id: 'v6', label: 'v6', x: 560, y: 120 },
  ]
  const raw: [string, string, number][] = [
    ['v1', 'v2', 3],
    ['v1', 'v3', 2],
    ['v2', 'v4', 2],
    ['v3', 'v4', 4],
    ['v4', 'v5', 3],
    ['v4', 'v6', 2],
    ['v5', 'v6', 1],
  ]
  return { nodes, edges: raw.map(([u, v, w]) => ({ from: u, to: v, w, dir: true })) }
}

const AOE_CODE = [
  'void criticalPath() {',
  '    topoSort();                        // 先求拓扑序',
  '    for (int u : topo)                 // ① 最早发生时间 ve（正推）',
  '        for (Edge e : g[u])',
  '            ve[e.v] = Math.max(ve[e.v], ve[u] + e.w);',
  '    fill(vl, ve[sink]);                // 汇点的 ve 就是总工期',
  '    for (int i = n - 1; i >= 0; i--)   // ② 最迟发生时间 vl（逆推）',
  '        for (Edge e : g[topo[i]])',
  '            vl[topo[i]] = Math.min(vl[topo[i]], vl[e.v] - e.w);',
  '    for (Edge e : edges) {             // ③ 判定关键活动',
  '        int est = ve[e.u];             // 活动最早开始',
  '        int lst = vl[e.v] - e.w;       // 活动最迟开始',
  '        if (est == lst) critical.add(e);   // 时间余量为 0',
  '    }',
  '}',
]

export const criticalPath: AlgoDef = {
  id: 'aoe',
  name: '关键路径（AOE 网）',
  cat: 'graph',
  blurb: '正推求最早、逆推求最迟，时间余量为 0 的活动就是关键活动，串起来就是关键路径。',
  code: AOE_CODE,
  complexity: { time: 'O(V + E)', space: 'O(V)' },
  input: 'scale',
  inputSpec: DWDigraphSpec,
  notes: [
    {
      title: '四个量的关系',
      body: 've[v]：事件最早发生；vl[v]：事件最迟发生；e(a)=ve[u]：活动最早开始；l(a)=vl[v]−w：活动最迟开始。关键是先算事件，再由事件推活动——顺序不能反。',
      exam: '408 必考大题：给 AOE 网，求 ve/vl/e/l 四张表、总工期、关键路径。计算量大但套路固定，务必按拓扑序推。',
    },
    {
      title: '为什么 ve 要取 max、vl 要取 min',
      body: '事件必须等所有前驱活动都完成才能开始，所以 ve 取所有入边的最大值；反过来，事件必须早于所有后继活动的开始，所以 vl 取所有出边的最小值。',
    },
    {
      title: '关键路径可能不唯一',
      body: '当有多条路径的时长都等于总工期时，关键路径不唯一。此时缩短任意一条关键路径上的活动，未必能缩短总工期——必须同时缩短所有关键路径。',
      exam: '高频陷阱：问「缩短某个关键活动能否缩短工期」，答案取决于是否所有关键路径都被缩短。',
    },
    {
      title: '时间余量（松弛时间）',
      body: '活动余量 = l(a) − e(a)。余量为 0 即关键活动。把余量理解为「这个活动可以拖多久而不影响总工期」。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? aoeGraph()
    const g = t.graph('g', nodes, edges, { label: 'AOE 网（边为活动，权为持续时间；结点下方为 ve/vl）' })
    const V = nodes.map((n) => String(n.id))
    const idx = new Map(V.map((v, i) => [v, i]))
    const adj: Record<string, { to: string; w: number }[]> = {}
    const indeg: Record<string, number> = {}
    for (const v of V) {
      adj[v] = []
      indeg[v] = 0
    }
    for (const e of edges) {
      adj[String(e.from)].push({ to: String(e.to), w: Number(e.w) })
      indeg[String(e.to)]++
    }

    // 拓扑序（Kahn）
    const q: string[] = []
    const deg = { ...indeg }
    for (const v of V) if (deg[v] === 0) q.push(v)
    const topo: string[] = []
    while (q.length) {
      const u = q.shift() as string
      topo.push(u)
      for (const e of adj[u]) {
        deg[e.to]--
        if (deg[e.to] === 0) q.push(e.to)
      }
    }
    t.line(2)
    // 有环拦截：拓扑序不完整说明存在环，ve/vl 无法计算（否则 sink 变 undefined 全线 NaN）
    if (topo.length < V.length) {
      t.out(`拓扑序只排出 ${topo.length}/${V.length} 个结点 → 图中存在环，AOE 网必须是有向无环图（DAG）`)
      t.out('请修改输入后重试（DWDigraphSpec 的提示里已注明这一要求）')
      return
    }
    t.out(`拓扑序：${topo.join(' → ')}`)

    // ① 正推 ve
    const ve: Record<string, number> = {}
    for (const v of V) ve[v] = 0
    t.line(3)
    for (const u of topo) {
      t.line(4)
      for (const e of adj[u]) {
        t.line(5)
        t.cnt('正推')
        if (ve[u] + e.w > ve[e.to]) {
          ve[e.to] = ve[u] + e.w
          t.out(`ve[${e.to}] = max(…, ve[${u}]+${e.w}) = ${ve[e.to]}`)
          t.vars({ u, v: e.to, ve: ve[e.to] })
        }
      }
      g.nlab(u, `${ve[u]}/?`)
      g.nst(u, 'visit')
    }
    // 多汇点 DAG：总工期 = 所有结点 ve 的最大值（拓扑末位不一定是唯一汇点）
    const totalT = Math.max(...V.map((v) => ve[v]))
    t.out(`总工期 = max(ve) = ${totalT}`)
    t.quiz({
      q: 'AOE 网里事件（顶点）的最早发生时间 ve 为什么取所有入边的最大值？',
      options: [
        '事件必须等它所有前驱活动都完成才能开始，任一前驱没完成都不行',
        '取最短的那条入边，因为可以提前开始',
        '取入边的个数，与边权无关',
      ],
      answer: 0,
      hint: '一个事件的所有入边活动都是它的前置条件，全部结束才能开始 → 取最长（max）。逆推 vl 时同理取所有出边的最小值。',
    })

    // ② 逆推 vl
    t.line(6)
    const vl: Record<string, number> = {}
    for (const v of V) vl[v] = totalT
    t.line(7)
    for (let i = topo.length - 1; i >= 0; i--) {
      const u = topo[i]
      t.line(8)
      for (const e of adj[u]) {
        t.line(9)
        t.cnt('逆推')
        if (vl[e.to] - e.w < vl[u]) {
          vl[u] = vl[e.to] - e.w
          t.out(`vl[${u}] = min(…, vl[${e.to}]−${e.w}) = ${vl[u]}`)
          t.vars({ u, v: e.to, vl: vl[u] })
        }
      }
      g.nlab(u, `${ve[u]}/${vl[u]}`)
    }

    // ③ 判关键活动
    t.line(10)
    const crit: string[] = []
    for (const e of edges) {
      const u = String(e.from)
      const v = String(e.to)
      const w = Number(e.w)
      t.line(11)
      const est = ve[u]
      t.vars({ u, v, est })
      t.line(12)
      const lst = vl[v] - w
      t.vars({ u, v, est, lst })
      t.line(13)
      if (est === lst) {
        crit.push(`${u}→${v}`)
        g.est(u, v, 'ok')
        g.elab(u, v, `${w} ★`)
        t.out(`活动 ${u}→${v}：e=${est}, l=${lst}，余量 0 → 关键活动`)
        t.vars({ u, v, est, lst })
      } else {
        g.est(u, v, 'dim')
        g.elab(u, v, `${w} (余${lst - est})`)
        t.out(`活动 ${u}→${v}：e=${est}, l=${lst}，余量 ${lst - est} → 非关键`)
        t.vars({ u, v, est, lst, slack: lst - est })
      }
    }
    t.out(`关键活动：${crit.join('、')}`)
    t.out(`关键路径长度 = 总工期 = ${totalT}`)
    for (const v of V) {
      if (ve[v] === vl[v]) g.nst(v, 'path')
    }
    t.out('提示：关键路径可能不唯一，缩短工期必须同时缩短所有关键路径')
  },
}

/* --------------------------- SPFA（队列优化最短路） ------------------------- */

const SPFA_CODE = [
  'boolean spfa(int s) {',
  '    fill(dist, INF); dist[s] = 0;',
  '    q.offer(s); inQ[s] = true;',
  '    while (!q.isEmpty()) {',
  '        int u = q.poll(); inQ[u] = false;',
  '        for (Edge e : adj[u]) {',
  '            if (dist[u] + e.w < dist[e.v]) {',
  '                dist[e.v] = dist[u] + e.w; // 松弛成功',
  '                cnt[e.v] = cnt[u] + 1;',
  '                if (cnt[e.v] >= n) return false;',
  '                if (!inQ[e.v]) { q.offer(e.v); inQ[e.v] = true; }',
  '            }',
  '        }',
  '    }',
  '    return true;',
  '}',
]

export const spfa: AlgoDef = {
  id: 'spfa',
  name: 'SPFA（队列优化最短路）',
  cat: 'graph',
  blurb: 'Bellman-Ford 的队列优化：只有 dist 被更新变小的顶点才入队继续松弛邻居，避免每轮全图扫边。',
  code: SPFA_CODE,
  complexity: { time: '平均 O(kE) / 最坏 O(VE)', space: 'O(V)' },
  input: 'scale',
  inputSpec: DWDigraphSpec,
  notes: [
    {
      title: 'SPFA 与 Bellman-Ford 的关系',
      body: 'Bellman-Ford 每轮暴力扫描全部 E 条边，很多边的起点 dist 根本没变小，属于无效松弛。SPFA 只把 dist 刚被改小的顶点压入队列，用队列驱动传播。',
      exam: '注意：允许重复入队（因为负权边可能多次把同一个点改得更小），与 Dijkstra 的“出队即定型”完全不同。',
    },
    {
      title: '为什么需要 inQ 标记',
      body: '如果顶点 v 已经躺在队列里等处理，即使它又被另一条边松弛得更小，也无需重复放进队列（直接更新 dist[v] 即可），防止队列里堆满重复元素。',
    },
    {
      title: '负环判定与最坏退化',
      body: '记录到达每个点的最短路边数 cnt[v] = cnt[u] + 1，若 cnt[v] ≥ n 说明路径经过至少 n 条边，必存在负环。在网格图或特意构造的数据下 SPFA 会退化到 O(VE)，非负权图应优先使用 Dijkstra。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? negGraph()
    const g = t.graph('g', nodes, edges, { label: '带负权有向图（结点下方为 dist）' })
    const qv = t.sq('q', 'queue', { label: '待松弛队列 q' })

    const V = nodes.map((n) => String(n.id))
    const s = V[0]
    const adj: Record<string, { to: string; w: number }[]> = {}
    const dist: Record<string, number> = {}
    const inQ: Record<string, boolean> = {}
    const cnt: Record<string, number> = {}
    const par: Record<string, string> = {}

    for (const v of V) {
      adj[v] = []
      dist[v] = Infinity
      inQ[v] = false
      cnt[v] = 0
      g.nlab(v, '∞')
    }
    for (const e of edges) {
      adj[String(e.from)].push({ to: String(e.to), w: Number(e.w) })
    }

    t.line(2)
    dist[s] = 0
    g.nlab(s, '0')
    g.nst(s, 'ok')
    t.line(3)
    const queue: string[] = [s]
    inQ[s] = true
    qv.push(s)
    t.vars({ s, 'dist[s]': 0 })
    t.out(`SPFA · 源点 ${s} 入队`)

    let hasNeg = false
    let guard = 0
    while (queue.length > 0 && guard < 200) {
      guard++
      t.line(4)
      t.line(5)
      const u = queue.shift() as string
      qv.shift()
      inQ[u] = false
      g.ptr('u', u)
      g.nst(u, 'active')
      t.vars({ u, 'dist[u]': dist[u] })
      t.out(`出队 ${u}（当前 dist = ${dist[u]}）`)

      t.line(6)
      for (const e of adj[u]) {
        t.line(7)
        t.cnt('松弛判断')
        const cand = dist[u] + e.w
        if (par[e.to] !== u) g.est(u, e.to, 'cmp')
        if (cand < dist[e.to]) {
          if (par[e.to] && par[e.to] !== u) g.est(par[e.to], e.to, 'dim')
          par[e.to] = u
          t.line(8)
          const old = dist[e.to]
          dist[e.to] = cand
          g.nlab(e.to, String(cand))
          g.est(u, e.to, 'ok')
          g.nst(e.to, 'swap')
          t.cnt('成功松弛')
          t.vars({ u, v: e.to, cand, old: old === Infinity ? null : old })
          t.out(`  ${u}→${e.to}(${e.w}) 松弛成功：dist[${e.to}] ${old === Infinity ? '∞' : old} → ${cand}`)

          t.line(9)
          cnt[e.to] = cnt[u] + 1
          t.line(10)
          if (cnt[e.to] >= V.length) {
            hasNeg = true
            g.nst(e.to, 'err')
            g.est(u, e.to, 'err')
            t.out(`cnt[${e.to}] = ${cnt[e.to]} ≥ n(${V.length}) → 检测到负环！`)
            break
          }

          t.line(11)
          if (!inQ[e.to]) {
            queue.push(e.to)
            inQ[e.to] = true
            qv.push(e.to)
            t.out(`  ${e.to} 不在队中 → 入队`)
          } else {
            t.out(`  ${e.to} 已在队中（inQ=true），仅更新 dist 不重复入队`)
          }
        } else if (par[e.to] !== u) {
          g.est(u, e.to, 'dim')
        }
      }
      if (hasNeg) break
      g.nst(u, 'ok')
    }

    g.ptr('u', null)
    if (!hasNeg) {
      t.line(15)
      for (const v of V) {
        if (dist[v] < Infinity) g.nst(v, 'ok')
      }
      t.out(`SPFA 结束：无负环，各点最短路 = ${V.map((v) => `${v}:${dist[v] === Infinity ? '∞' : dist[v]}`).join(', ')}`)
    }
  },
}
