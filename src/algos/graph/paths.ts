import type { AlgoDef } from '../types'
import type { GEdge, GNode } from '../../core/types'
import { DijkstraGraphSpec, UWGraphSpec } from '../inputSpecs'

/** 固定演示图：7 个顶点、10 条无向带权边，布局经过手工调整 */
export function demoGraph(): { nodes: GNode[]; edges: GEdge[] } {
  const nodes: GNode[] = [
    { id: 'A', label: 'A', x: 40, y: 140 },
    { id: 'B', label: 'B', x: 175, y: 45 },
    { id: 'C', label: 'C', x: 175, y: 235 },
    { id: 'D', label: 'D', x: 310, y: 140 },
    { id: 'E', label: 'E', x: 445, y: 45 },
    { id: 'F', label: 'F', x: 445, y: 235 },
    { id: 'G', label: 'G', x: 580, y: 140 },
  ]
  const raw: [string, string, number][] = [
    ['A', 'B', 4],
    ['A', 'C', 2],
    ['B', 'C', 1],
    ['B', 'D', 5],
    ['C', 'D', 8],
    ['D', 'E', 10],
    ['D', 'F', 6],
    ['E', 'F', 3],
    ['E', 'G', 7],
    ['F', 'G', 5],
  ]
  // 无向边只存一份，权重查表时双向补齐
  const edges: GEdge[] = raw.map(([a, b, w]) => ({ from: a, to: b, w, dir: false }))
  return { nodes, edges }
}

const INF = Infinity

/* -------------------------------- Dijkstra ------------------------------- */

const DIJ_CODE = [
  'void dijkstra(int s) {',
  '    int[] dist = new int[n];  fill(dist, INF);',
  '    boolean[] done = new boolean[n];',
  '    dist[s] = 0;',
  '    for (int it = 0; it < n; it++) {',
  '        int u = -1;                        // 选未确定点中 dist 最小的',
  '        for (int v = 0; v < n; v++)',
  '            if (!done[v] && (u < 0 || dist[v] < dist[u])) u = v;',
  '        if (dist[u] == INF) break;         // 剩余点不可达',
  '        done[u] = true;                    // u 的最短路已确定',
  '        for (int v = 0; v < n; v++)        // 用 u 松弛邻居',
  '            if (w[u][v] < INF && dist[u] + w[u][v] < dist[v])',
  '                dist[v] = dist[u] + w[u][v];',
  '    }',
  '}',
]

export const dijkstra: AlgoDef = {
  id: 'dijkstra',
  name: 'Dijkstra 最短路',
  cat: 'graph',
  blurb: '每次确定一个距离最小的顶点，再用它松弛邻居。贪心，要求边权非负。',
  code: DIJ_CODE,
  complexity: { time: 'O(n²)', space: 'O(n)' },
  theory: (n) => n * n,
  input: 'scale',
  inputSpec: DijkstraGraphSpec,
  notes: [
    {
      title: '为什么不能有负权边',
      body: 'Dijkstra 的核心前提是「已确定的点不会再有更短路径」。负权边会让后确定的点反过来缩短已确定的点，贪心失效。负权要用 Bellman-Ford / SPFA。',
      exam: '408 高频判断：含负权边时 Dijkstra 可能出错，但若负权边不参与任何最短路则可侥幸正确——严格结论是「不保证正确」。',
    },
    {
      title: '与 Prim 的区别',
      body: '两者代码几乎一样，但 Dijkstra 维护的是「源点到该点的距离」，Prim 维护的是「该点到已建树集合的距离」。',
      exam: '选择题常把两者混在一起考，看 dist 更新写的是 dist[u]+w 还是 w。',
    },
    {
      title: '时间复杂度',
      body: '邻接矩阵 + 线性找最小：O(n²)。邻接表 + 二叉堆：O((n+m) log n)；斐波那契堆：O(m + n log n)。',
    },
    {
      title: '求的是「单源」最短路',
      body: '一次运行只得到一个源点到所有点的距离。全源最短路用 Floyd（O(n³)）或对每个点跑一次 Dijkstra。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? demoGraph()
    const V = nodes.map((nd) => String(nd.label))
    const s = V[0]
    const directed = edges.some((e) => e.dir === true)
    const g = t.graph('g', nodes, edges, { label: directed ? '有向带权图' : '无向带权图' })
    const w: Record<string, Record<string, number>> = {}
    for (const v of V) w[v] = {}
    // 同一对结点可能有多条平行边（自定义图允许）：邻接矩阵只保留最小权重，
    // 否则后写的边会覆盖前一条，最短路会被算长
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

    const dist: Record<string, number> = {}
    const done: Record<string, boolean> = {}
    const par: Record<string, string> = {}
    for (const v of V) {
      dist[v] = INF
      done[v] = false
    }
    dist[s] = 0
    t.out(`Dijkstra · 源点 ${s}`)
    g.nlab(s, '0')
    g.nst(s, 'active')

    for (let it = 0; it < V.length; it++) {
      t.line(5)
      t.vars({ it: it + 1, n: V.length })
      let u: string | null = null
      t.line(6)
      for (const v of V) {
        if (done[v]) continue
        t.line(8)
        if (u === null || dist[v] < dist[u]) u = v
      }
      if (u === null) break
      if (dist[u] === INF) {
        t.line(9)
        t.out('剩余顶点不可达，提前结束')
        break
      }
      t.line(10)
      done[u] = true
      g.nst(u, 'ok') // dist 确定 = 最终态，用 ok（visit 是遍历语义，留给 BFS/DFS）
      g.ptr('u', u)
      t.out(`确定 ${u}：dist = ${dist[u]}`)
      t.vars({ it, u, dist_u: dist[u] })
      if (u === V[1]) {
        t.quiz({
          q: '为什么 Dijkstra 一旦确定某结点的最短距离，就敢保证它不会再变？',
          options: ['所有边权非负：绕路只会更长', '用了优先队列自动排序', 'visited 数组锁住了它'],
          answer: 0,
          hint: '非负权下，任何「经过其它未定结点」的路径都比当前 dist 更长。',
        })
      }

      t.line(11)
      for (const v of V) {
        const ww = w[u]?.[v]
        if (ww === undefined) continue
        if (done[v]) continue // 已定型的点不再松弛：负权边会篡改 dist 并把终点涂橙（Dijkstra 的前提就是非负权）
        t.line(12)
        t.cnt('松弛')
        g.est(u, v, 'cmp')
        const old = dist[v] === INF ? null : dist[v] // 先暂存旧值，否则 now 永远等于 via
        if (dist[u] + ww < dist[v]) {
          // 该点最短路来源被替换：旧来源边回落灰色，避免 cmp 残留误导
          if (par[v] && par[v] !== u) g.est(par[v], v, 'dim')
          par[v] = u
          dist[v] = dist[u] + ww
          t.line(13)
          t.vars({ u, v, via: dist[u] + ww, was: old })
          g.nlab(v, String(dist[v]))
          g.nst(v, 'cmp')
          t.out(`松弛成功：${u}→${v}，dist[${v}] 更新为 ${dist[v]}`)
        } else {
          g.est(u, v, 'dim') // 松弛失败：这条边不进最短路树，回落灰色而非停在「考察中」
          t.out(`松弛失败：${u}→${v}，${dist[u]}+${ww} ≥ ${dist[v] === INF ? '∞' : dist[v]}`)
          t.vars({ u, v, via: dist[u] + ww, was: old })
        }
      }
      g.ptr('u', null)
      for (const v of V) if (!done[v] && dist[v] !== INF) g.nst(v, 'active')
    }
    t.line(5)
    // 收尾：最短路树边（每个确定点的来源边）落定 ok
    for (const v of V) if (v !== s && par[v]) g.est(par[v], v, 'ok')
    const out = V.map((v) => `${v}=${dist[v] === INF ? '∞' : dist[v]}`).join('  ')
    t.out(`最终 dist：${out}`)
  },
}

/* ---------------------------------- BFS ---------------------------------- */

const BFS_CODE = [
  'void bfs(int s) {',
  '    Queue<Integer> q = new LinkedList<>();',
  '    visited[s] = true;',
  '    q.offer(s);                          // 起点入队',
  '    while (!q.isEmpty()) {',
  '        int u = q.poll();                // 出队',
  '        visit(u);',
  '        for (int v : adj[u]) {',
  '            if (!visited[v]) {           // 未访问才入队',
  '                visited[v] = true;       // 入队时就标记，防止重复',
  '                q.offer(v);',
  '            }',
  '        }',
  '    }',
  '}',
]

export const bfs: AlgoDef = {
  id: 'bfs',
  name: '广度优先遍历 BFS',
  cat: 'graph',
  blurb: '借助队列逐层扩展。队列 + 入队即标记，是无权图最短路的基础。',
  code: BFS_CODE,
  complexity: { time: 'O(n + m)', space: 'O(n)' },
  theory: (n) => n * 2,
  input: 'scale',
  inputSpec: UWGraphSpec,
  notes: [
    {
      title: '为什么入队时就标记 visited',
      body: '若等到出队才标记，同一个顶点会被多次入队，队列膨胀甚至死循环。这是 BFS 代码最容易写错的一行。',
      exam: '408 常以代码改错题出现：把 visited[v]=true 放到 poll 之后 → 复杂度退化。',
    },
    {
      title: 'BFS 能求无权图最短路',
      body: 'BFS 按距离分层扩展，第一次到达某点时经过的边数就是最少边数。带权图则要用 Dijkstra。',
    },
    {
      title: '复杂度 O(n + e)',
      body: '邻接表下每个顶点入队一次、每条边被检查两次（无向图），所以是 O(n + e)。用邻接矩阵则是 O(n²)。',
    },
    {
      title: 'BFS 树与 DFS 树',
      body: '遍历过程形成的树叫 BFS 树 / DFS 树。BFS 树的高度最小（等于图的半径相关量），DFS 树则可能很深。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? demoGraph()
    const V = nodes.map((nd) => String(nd.label))
    const s = V[0]
    const g = t.graph('g', nodes, edges, { label: '无向图' })
    const q = t.sq('q', 'queue', { label: '队列', title: '队首' })
    const adj: Record<string, string[]> = {}
    for (const v of V) adj[v] = []
    for (const e of edges) {
      adj[String(e.from)].push(String(e.to))
      adj[String(e.to)].push(String(e.from))
    }
    for (const v of V) adj[v].sort()

    const visited: Record<string, boolean> = {}
    const treeKeys = new Set<string>()
    t.line(1)
    t.out('初始化：新建空队列')
    t.line(2)
    t.out('初始化：队列为空，visited 全 false')
    t.line(3)
    visited[s] = true
    t.line(4)
    q.push(s)
    g.nst(s, 'visit')
    t.out(`BFS · 起点 ${s} 入队`)
    t.vars({ s, q: q.size })

    while (q.size > 0) {
      t.line(5)
      t.out(`队首出队（队列长 ${q.size}）`)
      t.line(6)
      const u = String(q.shift())
      g.ptr('u', u)
      g.nst(u, 'active')
      t.line(7)
      t.out(`出队并访问 ${u}`)
      t.vars({ u, q: q.size })
      for (const v of adj[u]) {
        t.line(8)
        // 树边（含对面方向）不重写 cmp：探测色会按规范方向折叠、把已确定的 ok 盖掉
        if (!treeKeys.has(`${u}->${v}`)) g.est(u, v, 'cmp')
        t.line(9)
        if (!visited[v]) {
          g.est(u, v, 'ok') // BFS 树边落定（入队 = 这条边进入遍历树）
          // 记录树边（双向）：无向图里对面回头扫描这条边时不能把它刷成 dim，
          // 否则 canonEdgeKey 折叠后会把已确定的树边覆盖回灰（终帧 0 条树边）
          treeKeys.add(`${u}->${v}`)
          treeKeys.add(`${v}->${u}`)
          t.line(10)
          visited[v] = true
          g.nst(v, 'visit')
          t.line(11)
          q.push(v)
          t.out(`  ${u}→${v} 首次访问，入队`)
          t.vars({ u, v, q: q.size })
        } else {
          // 已访问过的邻居：放弃这条边。但 BFS 树边（父方向回头）保持 ok
          if (!treeKeys.has(`${u}->${v}`)) g.est(u, v, 'dim')
          t.out(`  ${v} 已访问，跳过`)
        }
      }
      g.nst(u, 'ok')
      g.ptr('u', null)
    }
    t.line(5)
    t.out('队列空，遍历结束')
  },
}
