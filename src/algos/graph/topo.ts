import type { AlgoDef } from '../types'
import type { GEdge, GNode } from '../../core/types'
import { DUDigraphSpec } from '../inputSpecs'

function dag(): { nodes: GNode[]; edges: GEdge[] } {
  const nodes: GNode[] = [
    { id: 'A', label: 'A', x: 40, y: 30 },
    { id: 'B', label: 'B', x: 195, y: 30 },
    { id: 'C', label: 'C', x: 195, y: 160 },
    { id: 'D', label: 'D', x: 350, y: 95 },
    { id: 'E', label: 'E', x: 505, y: 30 },
    { id: 'F', label: 'F', x: 505, y: 160 },
  ]
  const edges: GEdge[] = [
    { from: 'A', to: 'B', dir: true },
    { from: 'A', to: 'C', dir: true },
    { from: 'B', to: 'D', dir: true },
    { from: 'C', to: 'D', dir: true },
    { from: 'D', to: 'E', dir: true },
    { from: 'D', to: 'F', dir: true },
  ]
  return { nodes, edges }
}

const CODE = [
  'void topoSort() {',
  '    int[] indeg = new int[n];',
  '    for (int u = 0; u < n; u++)',
  '        for (int v : adj[u]) indeg[v]++;      // 统计入度',
  '    Queue<Integer> q = new LinkedList<>();',
  '    for (int i = 0; i < n; i++)',
  '        if (indeg[i] == 0) q.offer(i);        // 入度为 0 的先入队',
  '    while (!q.isEmpty()) {',
  '        int u = q.poll();',
  '        order.add(u);                         // 输出到拓扑序列',
  '        for (int v : adj[u]) {',
  '            if (--indeg[v] == 0) q.offer(v);  // 入度归零才可入队',
  '        }',
  '    }',
  '    if (order.size() < n) print("图中有环");',
  '}',
]

export const topoSort: AlgoDef = {
  id: 'topo',
  name: '拓扑排序（Kahn）',
  cat: 'graph',
  blurb: '反复取入度为 0 的顶点输出，并把它的出边删掉。能判环：输出不满 n 个即有环。',
  code: CODE,
  complexity: { time: 'O(n + m)', space: 'O(n)' },
  theory: (n) => n * 1.5,
  input: 'scale',
  inputSpec: DUDigraphSpec,
  notes: [
    {
      title: '拓扑序列不唯一',
      body: '同一时刻可能有多个入度为 0 的顶点，入队顺序不同会得到不同的拓扑序列。所以「拓扑序列唯一」的充要条件是：每一步都只有一个入度为 0 的顶点（等价于存在哈密顿路径）。',
      exam: '408 常考「给定图有几个不同的拓扑序列」或「判断某序列是否为拓扑序列」。',
    },
    {
      title: '判环',
      body: '若有向图存在环，环上的顶点入度永远无法归零，最终输出个数 < n。这是判环最常用的方法之一。',
    },
    {
      title: 'Kahn vs DFS',
      body: 'Kahn 是 BFS 思路，正向输出；DFS 写法是在后序位置逆序加入结果，也能判环（遇到灰色结点即有环）。Kahn 更容易理解，DFS 更方便顺带求其它信息。',
    },
    {
      title: 'AOV 网',
      body: '用顶点表示活动的有向图叫 AOV 网，拓扑排序就是对 AOV 网求一个可行的活动执行顺序。若带权（边表示活动持续时间），则变成 AOE 网，要算最早/最迟开始时间与关键路径。',
      exam: '408 高频：AOV 网拓扑排序、AOE 网关键路径（ve/vl/e/l 四张表）。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? dag()
    const V = nodes.map((nd) => String(nd.label))
    const g = t.graph('g', nodes, edges, { label: '有向无环图' })
    const ih = t.array(
      'indeg',
      V.map(() => 0),
      { label: 'indeg[]：各顶点当前入度' },
    )
    const q = t.sq('q', 'queue', { label: '队列（入度为 0 的顶点）', title: '队首' })
    const indeg = new Array(V.length).fill(0)
    const adj: Record<string, string[]> = {}
    for (const v of V) adj[v] = []
    for (const e of edges) {
      adj[String(e.from)].push(String(e.to))
      indeg[V.indexOf(String(e.to))]++
    }

    t.out('拓扑排序 · Kahn 算法')
    t.line(2)
    t.out(`初始化 indeg[]，共 ${V.length} 个顶点`)
    t.line(3)
    t.vars({ n: V.length, m: edges.length })
    t.line(4)
    for (let i = 0; i < V.length; i++) {
      ih.set(i, indeg[i])
      t.out(`indeg[${V[i]}] = ${indeg[i]}`)
      ih.unhi(i) // 逐个复位：否则整列会一直保持「刚写入」的红色
    }

    t.line(5)
    t.out('队列初始为空')
    t.line(6)
    for (let i = 0; i < V.length; i++) {
      if (indeg[i] === 0) {
        t.line(7)
        q.push(V[i])
        g.nst(V[i], 'visit')
        t.out(`${V[i]} 入度为 0，入队`)
        t.vars({ u: V[i], indeg_i: indeg[i], q: q.size })
      }
    }

    const order: string[] = []
    let quizzed = false
    while (q.size > 0) {
      t.line(8)
      t.out(`队列非空（${q.size} 个），继续出队`)
      t.line(9)
      const u = String(q.shift())
      t.line(10)
      order.push(u)
      g.nst(u, 'ok')
      g.ptr('u', u)
      g.nlab(u, `#${order.length}`)
      t.out(`出队 ${u} → 拓扑序第 ${order.length} 位`)
      t.vars({ u, pos: order.length, q: q.size })
      // 只在第一次出队时提问，而不是每轮都弹一次
      if (!quizzed) {
        quizzed = true
        t.quiz({
          q: '入度为 0 的结点可以直接放进拓扑序列吗，为什么？',
          options: ['可以——没有前驱，放进去不会违反任何边约束', '要看它编号大小', '要看出边数量'],
          answer: 0,
          hint: '每输出一个结点就删掉它的出边，才会产生新的入度 0。',
        })
      }

      for (const v of adj[u]) {
        t.line(11)
        g.est(u, v, 'cmp')
        t.line(12)
        const vi = V.indexOf(v)
        indeg[vi]--
        ih.set(vi, indeg[vi])
        g.est(u, v, 'dim') // 删边是排除动作：处理完落定灰色，不停在「考察中」
        t.out(`  删边 ${u}→${v}，indeg[${v}] 降为 ${indeg[vi]}`)
        ih.unhi(vi) // 数字已更新完，及时撤掉红色高亮
        t.vars({ u, v, indeg_v: indeg[vi], q: q.size })
        if (indeg[vi] === 0) {
          q.push(v)
          g.nst(v, 'visit')
          t.out(`  ${v} 入度归零，入队`)
          t.vars({ v, indeg_v: 0, q: q.size })
        }
      }
      g.ptr('u', null)
    }
    t.line(15)
    ih.unhi()
    if (order.length < V.length) {
      const done = new Set(order)
      const rest = V.filter((v) => !done.has(v))
      for (const v of rest) g.nst(v, 'err')
      t.out(`输出个数 ${order.length} < n = ${V.length}，图中存在环`)
      t.out(`未能输出的结点（环上及其下游）：${rest.join(', ')}（红色）`)
    } else {
      t.out(`拓扑序列：${order.join(' → ')}`)
    }
  },
}
