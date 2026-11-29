import type { AlgoDef } from '../types'
import type { GEdge, GNode } from '../../core/types'
import { demoGraph } from './paths'
import { UWDigraphSpec } from '../inputSpecs'

const CODE = [
  'void prim(int s) {',
  '    boolean[] inTree = new boolean[n];',
  '    int[] lowcost = new int[n];  fill(lowcost, INF);',
  '    lowcost[s] = 0;',
  '    for (int it = 0; it < n; it++) {',
  '        int u = -1;                       // 选「离树最近」的树外顶点',
  '        for (int v = 0; v < n; v++)',
  '            if (!inTree[v] && (u < 0 || lowcost[v] < lowcost[u]))',
  '                u = v;',
  '        if (lowcost[u] == INF) break;     // 图不连通',
  '        inTree[u] = true;',
  '        if (parent[u] >= 0) treeEdges.add(parent[u], u);',
  '        for (int v = 0; v < n; v++)       // 用 u 更新树外顶点的最近距离',
  '            if (!inTree[v] && w[u][v] < lowcost[v]) {',
  '                lowcost[v] = w[u][v];',
  '                parent[v] = u;',
  '            }',
  '    }',
  '}',
]

export const prim: AlgoDef = {
  id: 'prim',
  name: 'Prim 最小生成树',
  cat: 'graph',
  blurb: '从一个点出发不断「吞并」离树最近的顶点。稠密图首选，O(n²)。',
  code: CODE,
  complexity: { time: 'O(n²)', space: 'O(n)' },
  theory: (n) => n * n,
  input: 'scale',
  inputSpec: UWDigraphSpec,
  notes: [
    {
      title: 'lowcost 的含义',
      body: 'lowcost[v] 是「树外顶点 v 到当前生成树的最小边权」，也就是 v 到树上任意点的最短连接。每加入一个点 u，就用 w[u][v] 去松弛它。',
      exam: '408 高频：手算 Prim 的执行过程表——每步列出 lowcost 数组与选中的边。',
    },
    {
      title: '与 Dijkstra 的代码差别只有一行',
      body: 'Dijkstra 松弛写 lowcost[v] = dist[u] + w[u][v]（累加到源点的距离）；Prim 写 lowcost[v] = w[u][v]（只看到树的边）。其余骨架完全一样。',
      exam: '选择题最爱把两者混着考：看 dist 更新里有没有累加就行。',
    },
    {
      title: '复杂度与适用场景',
      body: '邻接矩阵 + 线性找最小：O(n²)，适合稠密图。邻接表 + 堆：O(m log n)，适合稀疏图（此时 Kruskal 更简单）。',
    },
    {
      title: '为什么 Prim 不依赖负权',
      body: 'MST 只关心边权大小关系，负权不影响正确性；但要求图连通。Dijkstra 则不能有负权边。这是两者的重要区别。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? demoGraph()
    const V = nodes.map((nd) => String(nd.label))
    const s = V[0]
    const g = t.graph('g', nodes, edges, { label: '无向带权图' })
    const lh = t.array(
      'lowcost',
      V.map((v) => (v === s ? 0 : '∞')) as (number | string)[],
      { label: 'lowcost[]：树外顶点到生成树的最近距离' },
    )

    const w: Record<string, Record<string, number>> = {}
    for (const v of V) w[v] = {}
    // 平行边只保留最小权重：MST 每次只可能选最便宜的那条，后写覆盖会让 lowcost 偏大
    const put = (a: string, b: string, wt: number) => {
      if (!w[a] || !w[b]) return
      const cur = w[a][b]
      if (cur === undefined || wt < cur) w[a][b] = wt
    }
    for (const e of edges) {
      if (e.w === undefined) continue
      const a = String(e.from)
      const b = String(e.to)
      put(a, b, Number(e.w))
      // 只有无向边才补反向：有向图 C→B(-5) 若反向渗出，B→C 也会变成 -5，
      // 已定型点会被「不存在的反向边」篡改（Dijkstra/Prim 的权重表必须尊重方向）
      if (e.dir !== true) put(b, a, Number(e.w))
    }

    const INF = Infinity
    const lowcost: Record<string, number> = {}
    const inTree: Record<string, boolean> = {}
    const parent: Record<string, string> = {}
    for (const v of V) {
      lowcost[v] = INF
      inTree[v] = false
      parent[v] = ''
    }
    lowcost[s] = 0
    t.out(`Prim · 从 ${s} 出发，逐步吞并最近的顶点`)

    let total = 0
    let cnt = 0
    for (let it = 0; it < V.length; it++) {
      t.line(5)
      t.vars({ it: it + 1, n: V.length })
      let u: string | null = null
      t.line(6)
      for (const v of V) {
        if (inTree[v]) continue
        t.line(8)
        if (u === null || lowcost[v] < lowcost[u]) u = v
      }
      if (u === null) break
      if (lowcost[u] === INF) {
        t.line(10)
        t.out('剩余顶点不可达，图不连通')
        break
      }
      t.line(11)
      inTree[u] = true
      g.nst(u, 'ok')
      g.ptr('u', u)
      const pu = parent[u]
      if (pu) {
        t.line(12)
        g.est(pu, u, 'ok') // 入树 = 最终确定，落定绿色（与 kruskal 的树边一致）
        total += w[pu][u]
        cnt++
        t.out(`选边 ${pu}—${u}（权 ${w[pu][u]}），累计 ${total}`)
        t.vars({ u, pu, w: w[pu][u], total, cnt })
      } else {
        t.out(`起点 ${s} 加入生成树`)
        t.vars({ u, total, cnt })
      }
      if (cnt === 1) {
        t.quiz({
          q: 'Prim 的 lowcost[v] 保存的是什么？与 Dijkstra 的 dist[v] 有何不同？',
          options: [
            'v 到「当前生成树」的最小边权；Dijkstra 存的是 v 到源点的最短路径长度',
            'v 到源点的最短路径长度；两者完全相同',
            'v 在树中的深度',
          ],
          answer: 0,
          hint: 'Prim 松弛写 lowcost[v] = w[u][v]，只看单条边；Dijkstra 写 dist[v] = dist[u] + w[u][v]，是累加到源点的距离。这一行就是两者唯一差别。',
        })
      }

      t.line(13)
      for (const v of V) {
        if (inTree[v]) continue
        const ww = w[u]?.[v]
        if (ww === undefined) continue
        t.line(14)
        t.cnt('比较')
        if (ww < lowcost[v]) {
          t.line(15)
          lowcost[v] = ww
          parent[v] = u
          lh.set(V.indexOf(v), ww)
          g.nlab(v, String(ww))
          g.nst(v, 'visit')
          t.out(`  更新 lowcost[${v}] = ${ww}（来自 ${u}）`)
          t.vars({ u, v, w: ww })
        }
      }
      lh.set(V.indexOf(u), 0)
      g.ptr('u', null)
    }
    t.out(`最小生成树共 ${cnt} 条边，总权重 = ${total}`)
    for (const v of V) if (inTree[v]) g.nst(v, 'ok')
  },
}
