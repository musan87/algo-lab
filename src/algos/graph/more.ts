import type { AlgoDef } from '../types'
import type { GEdge, GNode } from '../../core/types'
import { demoGraph } from './paths'
import { BipartiteSpec, DWDigraphSpec, UWGraphSpec } from '../inputSpecs'

/* ---------------------------------- DFS --------------------------------- */

const DFS_CODE = [
  'void dfs(int u) {',
  '    visited[u] = true;',
  '    visit(u);                          // 先访问（前序位置）',
  '    for (int v : adj[u]) {',
  '        if (!visited[v]) {',
  '            treeEdge(u, v);            // 这条边属于 DFS 树',
  '            dfs(v);                    // 深入下去',
  '        }',
  '    }',
  '}',
]

export const dfs: AlgoDef = {
  id: 'dfs',
  name: '深度优先遍历 DFS',
  cat: 'graph',
  blurb: '一条路走到黑，走不动再回退。递归栈就是「当前路径」。',
  code: DFS_CODE,
  complexity: { time: 'O(n + m)', space: 'O(n)' },
  theory: (n) => n * 2,
  input: 'scale',
  inputSpec: UWGraphSpec,
  notes: [
    {
      title: '递归栈里装的是当前路径',
      body: 'DFS 的空间复杂度 O(n) 来自递归深度（最坏是一条链）。栈中从底到顶恰好是「从起点到当前结点」的路径，这也是它能用来求路径、判环的基础。',
      exam: '408 常考：给邻接表按字母序 DFS，写出访问序列。顺序依赖邻接表的排列，务必按题目给的顺序走。',
    },
    {
      title: 'DFS 树与边的分类',
      body: '无向图 DFS 只产生树边和回边（指向祖先）；有向图还多出前向边和横叉边。判无向图有环：遇到已访问且不是父结点的点即有回边。',
    },
    {
      title: 'DFS vs BFS 怎么选',
      body: '求「是否存在路径 / 连通块 / 拓扑序 / 强连通分量」用 DFS；求「最短步数 / 分层」用 BFS。DFS 能自然回溯，适合枚举所有方案。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? demoGraph()
    const s = String(nodes[0].id)
    const g = t.graph('g', nodes, edges, { label: '无向图' })
    const st = t.sq('st', 'stack', { label: '递归栈（当前路径）', title: '栈顶' })
    const adj: Record<string, string[]> = {}
    for (const n of nodes) adj[String(n.id)] = []
    for (const e of edges) {
      adj[String(e.from)].push(String(e.to))
      adj[String(e.to)].push(String(e.from))
    }
    for (const k of Object.keys(adj)) adj[k].sort()

    const visited: Record<string, boolean> = {}
    const treeKeys = new Set<string>()
    const order: string[] = []
    t.out(`DFS · 从 ${s} 出发${customGraph ? '（非连通图会自动遍历所有连通块）' : ''}`)

    const walk = (u: string) => {
      t.line(2)
      visited[u] = true
      st.push(u)
      g.nst(u, 'active')
      t.line(3)
      order.push(u)
      t.out(`访问 ${u}（第 ${order.length} 个）`)
      t.vars({ u, depth: st.size })
      t.line(4)
      for (const v of adj[u]) {
        t.line(5)
        if (visited[v]) {
          // 父方向 / 交叉边：放弃。但树边（孩子回到父亲的回头边）保持 ok，
          // 否则折叠键会把已确定的树边覆盖回灰（canonEdgeKey 只折叠无向边）
          if (!treeKeys.has(`${u}->${v}`)) g.est(u, v, 'dim')
          continue
        }
        t.line(6)
        g.est(u, v, 'ok')
        treeKeys.add(`${u}->${v}`)
        treeKeys.add(`${v}->${u}`)
        t.out(`  ${u} → ${v} 是 DFS 树边，深入`)
        t.vars({ u, v, depth: st.size })
        t.line(7)
        walk(v)
      }
      st.pop()
      g.nst(u, 'ok')
      t.out(`${u} 的邻居都走完了，回退`)
      t.vars({ u, depth: st.size })
    }

    walk(s)
    // 非连通图：所有未访问的结点逐个作为新起点继续 DFS
    for (const n of nodes) {
      const u = String(n.id)
      if (!visited[u]) {
        t.out(`—— 图不连通：从 ${u} 开启新的 DFS ——`)
        walk(u)
      }
    }
    t.line(2)
    t.out(`DFS 序列：${order.join(' → ')}`)
    t.out('提示：dfs 写在循环前是前序；写在循环后就是后序遍历')
  },
}

/* --------------------------------- 最大流 -------------------------------- */

function flowGraph(): { nodes: GNode[]; edges: GEdge[] } {
  const nodes: GNode[] = [
    { id: 'S', label: 'S', x: 30, y: 120 },
    { id: 'A', label: 'A', x: 170, y: 40 },
    { id: 'B', label: 'B', x: 170, y: 200 },
    { id: 'C', label: 'C', x: 320, y: 40 },
    { id: 'D', label: 'D', x: 320, y: 200 },
    { id: 'T', label: 'T', x: 460, y: 120 },
  ]
  const raw: [string, string, number][] = [
    ['S', 'A', 10],
    ['S', 'B', 10],
    ['A', 'B', 2],
    ['A', 'C', 4],
    ['A', 'D', 8],
    ['B', 'D', 9],
    ['C', 'T', 10],
    ['D', 'C', 6],
    ['D', 'T', 10],
  ]
  return { nodes, edges: raw.map(([u, v, c]) => ({ from: u, to: v, w: c, dir: true })) }
}

const DINIC_CODE = [
  'long dinic(int s, int t) {',
  '    long flow = 0;',
  '    while (bfs(s, t)) {                    // 建层次图（残量 > 0 的边）',
  '        fill(iter, 0);',
  '        long f;',
  '        while ((f = dfs(s, t, INF)) > 0)    // 沿层次图不断找增广路',
  '            flow += f;',
  '    }',
  '    return flow;                           // 无增广路即最大流',
  '}',
  'boolean bfs(int s, int t) {',
  '    fill(level, -1); level[s] = 0;',
  '    queue.offer(s);',
  '    while (!queue.isEmpty()) {',
  '        int u = queue.poll();',
  '        for (Edge e : g[u])',
  '            if (e.cap > 0 && level[e.to] < 0) {',
  '                level[e.to] = level[u] + 1;',
  '                queue.offer(e.to);',
  '            }',
  '    }',
  '    return level[t] >= 0;                  // t 可达才有增广路',
  '}',
]

export const dinic: AlgoDef = {
  id: 'dinic',
  name: 'Dinic 最大流',
  cat: 'graph',
  blurb: '先 BFS 分层，再沿层次图一次推多条增广路。O(V²E)，竞赛主力。',
  code: DINIC_CODE,
  complexity: { time: 'O(V²E)', space: 'O(V + E)' },
  input: 'scale',
  inputSpec: DWDigraphSpec,
  notes: [
    {
      title: '残余网络是核心',
      body: '每条边有正向容量 cap 和反向容量 0。推流 f 后，正向减 f、反向加 f。反向边不是「多余设计」，它代表「撤销」——这是最大流能贪心成功的关键。',
      exam: 'ICPC 网络流题的模板就是 Dinic；注意边要成对存储（i ^ 1 互为反向），否则改流量会错。',
    },
    {
      title: '为什么要分层',
      body: 'BFS 给每个点标层次（到 S 的最短边数），DFS 只沿 level+1 的边走，保证每次增广都是最短路，避免在长路上浪费。这就是 Dinic 比朴素 Ford-Fulkerson 快的原因。',
    },
    {
      title: '最大流最小割定理',
      body: '最大流的值等于最小割的容量。跑完 Dinic 后，从 S 出发在残余网络上能到达的点集就是最小割的 S 侧。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? flowGraph()
    const ids = nodes.map((n) => String(n.id))
    if (ids.length < 2) {
      t.out('容量网络至少需要两个结点（源与汇），当前结点数不足')
      return
    }
    // 内置图固定 S/T；自定义图沿用同名结点，否则取首结点为源、末结点为汇
    const S = ids.includes('S') ? 'S' : ids[0]
    const T = ids.includes('T') ? 'T' : ids[ids.length - 1]
    if (S === T) {
      t.out('源与汇落在同一个结点上，没有可推的流')
      return
    }
    const g = t.graph('g', nodes, edges, { label: '有向容量网络（边上显示 流量/容量）' })
    // 容量矩阵 base[u][v]：同向平行边按容量相加。
    // 关键：反平行边（同时有 u→v 与 v→u）在残量网络里天然互为正反向边——
    // 推流 u→v 时若只加正向、不管反向，就等价于把两条边当成互不相干的通道，
    // 最大流会偏大（退流能力丢失）。所以统一用残量矩阵：res[u][v] 减、res[v][u] 加。
    const idsAll = nodes.map((n) => String(n.id))
    const base: Record<string, Record<string, number>> = {}
    const res: Record<string, Record<string, number>> = {}
    const net: Record<string, Record<string, number>> = {}
    for (const u of idsAll) {
      base[u] = {}
      res[u] = {}
      net[u] = {}
      for (const v of idsAll) {
        base[u][v] = 0
        res[u][v] = 0
        net[u][v] = 0
      }
    }
    for (const e of edges) {
      const u = String(e.from)
      const v = String(e.to)
      if (u === v) continue
      if (!base[u] || !base[v]) continue
      const c = Number(e.w)
      const capacity = Number.isFinite(c) && c > 0 ? c : 0
      base[u][v] += capacity
    }
    for (const u of idsAll) for (const v of idsAll) res[u][v] = base[u][v]
    const cap = (u: string, v: string) => res[u]?.[v] ?? 0
    const adj: Record<string, string[]> = {}
    for (const u of idsAll) adj[u] = []
    // 残量网络：任一方向有容量就双向可走（正向推流 + 反向退流）
    for (const u of idsAll) {
      for (const v of idsAll) {
        if (u !== v && (base[u][v] > 0 || base[v][u] > 0)) adj[u].push(v)
      }
    }

    // 标签按「净流量/容量」显示；反平行边互相抵消后的净流才是有物理意义的那份
    // est 的键必须真实存在于图上：沿反向残量边退流时（base[u][v]=0 而 base[v][u]>0），
    // 图上只有 v→u 这条正向边可画，写 (u,v) 会落进不存在的键、渲染器静默忽略、高亮隐身
    const outPair = (x: string, y: string): [string, string] =>
      (base[x]?.[y] ?? 0) > 0 || !((base[y]?.[x] ?? 0) > 0) ? [x, y] : [y, x]
    const showPair = (u: string, v: string) => {
      if (base[u][v] > 0) g.elab(u, v, `${Math.max(0, net[u][v])}/${base[u][v]}`)
      if (base[v][u] > 0) g.elab(v, u, `${Math.max(0, net[v][u])}/${base[v][u]}`)
    }
    for (const u of idsAll) for (const v of idsAll) if (base[u][v] > 0) showPair(u, v)

    t.out(`Dinic 最大流 · 源 ${S}，汇 ${T}${customGraph ? '（自定义容量网络，边权即容量）' : ''}`)
    let flow = 0
    let phase = 0

    for (;;) {
      phase++
      t.line(3)
      t.vars({ phase })
      t.line(12)
      const level: Record<string, number> = {}
      for (const n of nodes) level[String(n.id)] = -1
      level[S] = 0
      // 清掉上一轮 BFS 的层数与 visit 残留，否则与「最小割 S 侧」的结论冲突
      g.unhi()
      for (const n of nodes) g.nlab(n.id, '')
      g.nst(S, 'visit') // 源点始终属于 S 侧，每轮清空后要补回来
      const q: string[] = [S]
      g.nlab(S, '0')
      while (q.length) {
        t.line(14)
        const u = q.shift() as string
        for (const v of adj[u]) {
          t.line(17)
          if (cap(u, v) > 0 && level[v] < 0) {
            t.line(18)
            level[v] = level[u] + 1
            g.nlab(v, String(level[v]))
            q.push(v)
            g.nst(v, 'visit')
            t.vars({ u, v, lv: level[v] })
          }
        }
      }
      t.line(22)
      if (level[T] < 0) {
        t.out(`第 ${phase} 次 BFS：${T} 不可达，没有增广路了`)
        t.out('  此时从 S 出发在残量网络上能走到的亮色点集 = 最小割的 S 侧')
        break
      }
      t.out(`第 ${phase} 次 BFS：层次 = ${Object.entries(level).filter(([, l]) => l >= 0).map(([k, l]) => `${k}:${l}`).join(' ')}`)
      t.vars({ phase, lvT: level[T] })

      // 沿层次图找增广路（一次一条，便于观察）
      for (;;) {
        t.line(6)
        const path: string[] = []
        const seen: Record<string, boolean> = {}
        const findPath = (u: string): boolean => {
          if (u === T) return true
          for (const v of adj[u]) {
            if (seen[v]) continue
            if (level[v] !== level[u] + 1) continue
            if (cap(u, v) <= 0) continue
            seen[v] = true
            path.push(v)
            g.est(...outPair(u, v), 'cmp')
            if (findPath(v)) return true
            path.pop()
            g.est(...outPair(u, v), 'dim') // 死胡同回溯：清掉「考察中」，避免残留橙色边
          }
          return false
        }
        if (!findPath(S)) break
        const full = [S, ...path]
        let bottleneck = Infinity
        for (let i = 0; i + 1 < full.length; i++) {
          bottleneck = Math.min(bottleneck, cap(full[i], full[i + 1]))
        }
        t.out(`  增广路 ${full.join('→')}，瓶颈容量 ${bottleneck}`)
        t.vars({ aug: full.join('→'), f: bottleneck })
        for (let i = 0; i + 1 < full.length; i++) {
          const u = full[i]
          const v = full[i + 1]
          // 残量同步：正向减、反向加；净流量同步反向抵消（反平行边上的退流）
          res[u][v] -= bottleneck
          res[v][u] += bottleneck
          net[u][v] += bottleneck
          net[v][u] -= bottleneck
          showPair(u, v)
          g.est(...outPair(u, v), 'ok')
        }
        flow += bottleneck
        t.out(`  当前总流量 = ${flow}`)
        t.vars({ flow, f: bottleneck })
      }
      for (const u of idsAll) for (const v of idsAll) if (base[u][v] > 0) g.est(u, v, 'dim')
    }
    t.line(9)
    t.out(`最大流 = ${flow}`)
    t.out('提示：跑完后从源点出发在残余网络上能走到的点集 = 最小割的 S 侧')
  },
}

/* ------------------------------ 二分图最大匹配 ----------------------------- */

const HUN_CODE = [
  'boolean augment(int u) {',
  '    for (int v : adj[u]) {',
  '        if (used[v]) continue;             // 本轮已尝试过',
  '        used[v] = true;',
  '        if (matchR[v] == -1 || augment(matchR[v])) {',
  '            matchR[v] = u;                 // 抢过来（或让原来的人换一个）',
  '            matchL[u] = v;',
  '            return true;',
  '        }',
  '    }',
  '    return false;',
  '}',
]

function bipGraph(): { nodes: GNode[]; edges: GEdge[] } {
  const L = ['L1', 'L2', 'L3', 'L4']
  const R = ['R1', 'R2', 'R3', 'R4']
  const nodes: GNode[] = [
    ...L.map((id, i) => ({ id, label: id, x: 60, y: 40 + i * 70 })),
    ...R.map((id, i) => ({ id, label: id, x: 320, y: 40 + i * 70 })),
  ]
  const pairs: [string, string][] = [
    ['L1', 'R1'],
    ['L1', 'R2'],
    ['L2', 'R1'],
    ['L2', 'R3'],
    ['L3', 'R2'],
    ['L3', 'R4'],
    ['L4', 'R2'],
    ['L4', 'R3'],
  ]
  return { nodes, edges: pairs.map(([a, b]) => ({ from: a, to: b, dir: false })) }
}

export const hungarian: AlgoDef = {
  id: 'hungarian',
  name: '二分图最大匹配（匈牙利）',
  cat: 'graph',
  blurb: '为左边每个点找增广路：占不到就劝原来的人换一个位置。核心是「让位」的递归。',
  code: HUN_CODE,
  complexity: { time: 'O(VE)', space: 'O(V)' },
  input: 'scale',
  inputSpec: BipartiteSpec,
  notes: [
    {
      title: '增广路就是「能腾出位置」的路径',
      body: '从一个未匹配的左点出发，沿「未匹配边 → 匹配边 → 未匹配边 …」交替走，若终点是未匹配的右点，整条路取反后匹配数 +1。',
      exam: 'ICPC 二分图题的第一步都是判断「是不是二分图」（染色法），再用匈牙利 / Hopcroft-Karp。',
    },
    {
      title: '为什么 used 数组每轮要清空',
      body: 'used 记录「本轮递归中已尝试过的右点」，避免同一轮里重复访问导致死循环。每为左点 u 找一次增广路前都要清空，但不清空 match 数组。',
    },
    {
      title: '相关定理',
      body: '最大匹配 = 最小顶点覆盖（König 定理，二分图专有）。最大独立集 = n − 最大匹配。这些在题目里经常换个说法出现。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? bipGraph()
    const g = t.graph('g', nodes, edges, { label: '二分图（左 L / 右 R）' })
    // 双向邻接：用户输入 R1 L1 这类「右→左」顺序的边也能建图，不静默丢边
    const lefts = nodes.map((n) => String(n.id)).filter((id) => id.startsWith('L'))
    const adj: Record<string, string[]> = {}
    for (const n of nodes) adj[String(n.id)] = []
    for (const e of edges) {
      adj[String(e.from)].push(String(e.to))
      adj[String(e.to)].push(String(e.from))
    }

    const matchL: Record<string, string | null> = {}
    const matchR: Record<string, string | null> = {}
    for (const n of nodes) {
      matchL[String(n.id)] = null
      matchR[String(n.id)] = null
    }
    let cnt = 0

    t.out(`匈牙利算法 · 依次为 ${lefts.join('..')} 找匹配`)

    const augment = (u: string, used: Record<string, boolean>): boolean => {
      t.line(2)
      for (const v of adj[u]) {
        t.line(3)
        if (used[v]) {
          t.out(`  ${v} 本轮已试过，跳过`)
          continue
        }
        t.line(4)
        used[v] = true
        t.line(5)
        g.est(u, v, 'cmp')
        const holder = matchR[v]
        if (holder === null || augment(holder, used)) {
          t.line(6)
          matchR[v] = u
          matchL[u] = v
          g.est(u, v, 'ok')
          g.nst(u, 'ok')
          g.nst(v, 'ok')
          if (holder) {
            g.est(holder, v, 'dim')
            t.out(`  ${u} 抢到 ${v}，${holder} 让位`)
          } else {
            t.out(`  ${u} 匹配 ${v}`)
          }
          t.vars({ u, v, prev: holder })
          return true
        } else {
          g.est(u, v, 'dim')
          t.out(`  ${u} 尝试 ${v} 失败（${v} 的持有者找不到新位置）`)
          t.vars({ u, v })
        }
      }
      t.line(11)
      return false
    }

    for (const u of lefts) {
      t.line(1)
      const used: Record<string, boolean> = {}
      g.nst(u, 'active')
      t.out(`为 ${u} 找增广路`)
      t.vars({ u, cnt })
      if (augment(u, used)) cnt++
      // 未匹配是正常结果（点数 > 可匹配数时必然发生），不是错误：用 dim 排除态
      g.nst(u, matchL[u] ? 'ok' : 'dim')
    }

    t.out(`最大匹配数 = ${cnt}`)
    const pairs = lefts
      .filter((u) => matchL[u])
      .map((u) => `${u}-${matchL[u]}`)
    t.out(`匹配方案：${pairs.join('  ')}`)
    t.out(`提示：最小顶点覆盖数 = 最大匹配数 = ${cnt}（König 定理）`)
  },
}
