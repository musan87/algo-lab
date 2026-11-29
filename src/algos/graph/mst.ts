import type { AlgoDef } from '../types'
import type { GEdge, GNode } from '../../core/types'
import { demoGraph } from './paths'
import { UWDigraphSpec } from '../inputSpecs'

/* ------------------------------- Kruskal -------------------------------- */

const KR_CODE = [
  'void kruskal() {',
  '    sortByWeight(edges);                    // 按边权升序排列',
  '    UnionFind uf = new UnionFind(n);',
  '    for (Edge e : edges) {',
  '        if (uf.find(e.u) == uf.find(e.v))   // 两端已连通 → 会成环',
  '            continue;',
  '        uf.union(e.u, e.v);                 // 合并两个连通块',
  '        mst.add(e);                         // 该边进入最小生成树',
  '        if (mst.size() == n - 1) break;     // n-1 条边即可停',
  '    }',
  '}',
]

export const kruskal: AlgoDef = {
  id: 'kruskal',
  name: 'Kruskal 最小生成树',
  cat: 'graph',
  blurb: '把所有边按权升序排，能加就加、成环就跳。稀疏图首选，靠并查集判环。',
  code: KR_CODE,
  complexity: { time: 'O(m log m)', space: 'O(n)' },
  theory: (n) => n * Math.log2(Math.max(2, n)) * 2,
  input: 'scale',
  inputSpec: UWDigraphSpec,
  notes: [
    {
      title: '核心就是「贪心 + 判环」',
      body: '按边权从小到大尝试，只要这条边的两个端点还不在同一连通块，加入它一定不会破坏最优性（切割性质）。判环用并查集，接近 O(1)。',
      exam: '408 必考：给图手算 Kruskal 的选边顺序，注意等权边的选择可能导致不同的生成树，但总权相同。',
    },
    {
      title: '为什么复杂度是 O(m log m)',
      body: '瓶颈在排序。并查集操作是 O(m·α(n))，被排序的 O(m log m) 支配。Prim 的 O(n²) 在稠密图（m≈n²）更快，所以「稠密用 Prim，稀疏用 Kruskal」。',
    },
    {
      title: 'n-1 条边即可停',
      body: '生成树恰好 n-1 条边。加满就可以提前退出，不必遍历完所有边。若遍历完仍不足 n-1 条，说明图不连通。',
    },
    {
      title: '等权边与唯一性',
      body: 'MST 的总权唯一，但具体形态可能不唯一——当存在等权边时，不同选择会得到不同的树。题目若问「最小生成树是否唯一」，要看是否存在可替换的等权边。',
      exam: '408 曾考「最小生成树唯一性」的判断，标准做法：逐条删掉树边看能否用等权边替代。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? demoGraph()
    const V = nodes.map((nd) => String(nd.label))
    const g = t.graph('g', nodes, edges, { label: '无向带权图（边权即排序依据）' })

    const list = edges
      .filter((e) => e.w !== undefined)
      .map((e) => ({ u: String(e.from), v: String(e.to), w: Number(e.w) }))

    t.out('Kruskal · 按边权升序尝试加边')
    t.line(2)
    const sorted = [...list].sort((a, b) => a.w - b.w)
    t.out(`排序后的边：${sorted.map((e) => `${e.u}${e.v}(${e.w})`).join('  ')}`)

    const parent: Record<string, string> = {}


    const chosenPairs: [string, string][] = []
    for (const v of V) parent[v] = v
    const find = (x: string): string => (parent[x] === x ? x : (parent[x] = find(parent[x])))

    t.line(3)
    let total = 0
    let picked = 0
    let quizzed = false
    for (const e of sorted) {
      // 平行边保护要放在 cmp 之前：考察色同样会按规范方向折叠，
      // 把已选 MST 边的 ok 永久盖成橙（与 BFS 树边漏护 cmp 是同一类坑）
      const isChosenPair = chosenPairs.some(
        ([a, b]) => (a === String(e.u) && b === String(e.v)) || (a === String(e.v) && b === String(e.u)),
      )
      t.line(4)
      if (!isChosenPair) g.est(e.u, e.v, 'cmp')
      t.line(5)
      const ru = find(e.u)
      const rv = find(e.v)
      t.cnt('判环')
      if (ru === rv) {
        t.out(`跳过 ${e.u}—${e.v}(${e.w})：两端已连通，加了会成环`)
        t.vars({ u: e.u, v: e.v, w: e.w, total, picked })
        // 成环拒绝是算法的正常行为而非错误：回落为灰色（dim），不与「选中」抢视觉。
        // 平行边的拒绝不写任何边状态——cmp/dim 都会折叠到已选那条 ok 边上
        if (!isChosenPair) g.est(e.u, e.v, 'dim')
        if (!quizzed) {
          quizzed = true
          t.quiz({
            q: '按边权从小到大尝试时，遇到「两端已在同一连通块」的边为什么直接跳过？',
            options: [
              '加入它会成环，而生成树不允许有环',
              '它的权值一定是剩下边里最大的',
              '跳过它之后必须重新对所有边排序',
            ],
            answer: 0,
            hint: '生成树是连通的 n−1 条边、无环。并查集 find(u)==find(v) 说明两端已连通，再加这条边只会多出一个环，必然不是生成树。',
          })
        }
        continue
      }
      t.line(7)
      parent[ru] = rv
      t.cnt('合并')
      t.line(8)
      picked++
      total += e.w
      chosenPairs.push([String(e.u), String(e.v)])
      g.est(e.u, e.v, 'ok')
      g.nst(e.u, 'ok')
      g.nst(e.v, 'ok')
      t.out(`选中 ${e.u}—${e.v}(${e.w})，累计 ${total}，已有 ${picked} 条边`)
      t.vars({ u: e.u, v: e.v, w: e.w, total, picked })
      t.line(9)
      if (picked === V.length - 1) {
        t.out(`已取到 n-1 = ${V.length - 1} 条边，提前结束`)
        break
      }
    }
    t.line(4)
    t.out(`最小生成树总权重 = ${total}`)
    t.vars({ total, picked })
    if (!quizzed) {
      quizzed = true
      t.quiz({
        q: '含 n 个顶点的连通图，最小生成树一定包含多少条边？加够之后还能继续加吗？',
        options: [
          '恰好 n−1 条；再加任何一条都会成环，所以可以提前结束',
          'n 条；必须把所有顶点连成环才结束',
          '取决于边权，可能多于 n−1 条',
        ],
        answer: 0,
        hint: '生成树 = 连通 + 无环，边数恒为 n−1。加满 n−1 条已经连通全部顶点，剩余边只会成环，可以立即 break。',
      })
    }
  },
}

/* --------------------------------- Floyd -------------------------------- */

const FL_CODE = [
  'void floyd(int[][] d, int n) {',
  '    for (int k = 0; k < n; k++)             // k：允许经过的中转点',
  '        for (int i = 0; i < n; i++)',
  '            for (int j = 0; j < n; j++)',
  '                if (d[i][k] + d[k][j] < d[i][j])',
  '                    d[i][j] = d[i][k] + d[k][j];   // 松弛成功',
  '}',
]

export const floyd: AlgoDef = {
  id: 'floyd',
  name: 'Floyd 全源最短路',
  cat: 'graph',
  blurb: '三重循环，每轮允许经过一个新的中转点 k。O(n³) 求所有点对最短路。',
  code: FL_CODE,
  complexity: { time: 'O(n³)', space: 'O(n²)' },
  theory: (n) => n * n * n,
  input: 'scale',
  inputSpec: UWDigraphSpec,
  notes: [
    {
      title: 'k 为什么必须写在最外层',
      body: 'dp[k][i][j] 表示「只允许经过 1..k 作为中转点」时的最短路。k 是阶段，必须由外层控制。如果把 k 写在内层，某些路径会被重复松弛但顺序错乱，可能漏解。',
      exam: '408 与竞赛的双重高频坑：k 在内层是错误写法，即使有时能出正确结果也不可依赖。',
    },
    {
      title: '能处理负权，但不能有负环',
      body: 'Floyd 允许负权边（这是它相对 Dijkstra 的优势）。但如果存在负环，d[i][i] 会变成负数——跑完后检查 d[i][i] < 0 即可判负环。',
    },
    {
      title: '空间可以压成二维',
      body: '因为 dp[k] 只依赖 dp[k-1]，可以原地更新二维数组 d，得到经典的五行写法。这也是为什么代码里没有 k 这个维度。',
    },
    {
      title: 'n 能有多大',
      body: 'O(n³) 决定 n ≤ 500 左右（10^8 次操作）。再大就要对每个点跑 Dijkstra（稀疏图）或用 Johnson 算法。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? demoGraph()
    const V = nodes.map((nd) => String(nd.label))
    const n = V.length
    const INF = Infinity

    const d: number[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 0 : INF)),
    )
    for (const e of edges) {
      if (e.w === undefined) continue
      const i = V.indexOf(String(e.from))
      const j = V.indexOf(String(e.to))
      if (i < 0 || j < 0) continue
      // 无向图：一条边要同时填 d[i][j] 与 d[j][i]；有向边只填自己的方向，
      // 否则 C→B(-5) 会反向渗出，floyd 对「有向负边」的答案整体失真
      d[i][j] = Math.min(d[i][j], Number(e.w))
      if (e.dir !== true) d[j][i] = Math.min(d[j][i], Number(e.w))
    }

    const m = t.matrix('d', n, n, {
      label: '距离矩阵 d[i][j]（∞ 表示暂不可达）',
      rowLabels: V.slice(),
      colLabels: V.slice(),
      fill: '∞',
      title: '初始：直接相连的边权，自身为 0',
    })

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        m.cell(i, j, d[i][j] === INF ? '∞' : d[i][j])
      }
    }

    t.out('Floyd · 逐轮放开中转点 k')
    let updates = 0
    for (let k = 0; k < n; k++) {
      t.line(2)
      // 上一轮的比较高亮必须清掉，否则整张表越跑越花；只留本轮真正更新的格
      m.unhi()
      t.out(`—— 允许经过 ${V[k]} 中转 ——`)
      t.vars({ k: V[k] })
      if (k === 0) {
        t.quiz({
          q: 'Floyd 的三重循环里，中转点 k 为什么必须写在最外层？',
          options: [
            'k 是 DP 的阶段：先放开中转点，i、j 才能用当前阶段的最短路',
            'k 写在内层会导致数组下标越界',
            'k 只影响对角线元素，放哪一层都一样',
          ],
          answer: 0,
          hint: 'd[i][j] 的含义是「只允许经过前 k 个点」的最短路，k 是递推阶段。k 在内层时松弛顺序错乱，可能漏掉某些路径组合。',
        })
      }
      for (let i = 0; i < n; i++) {
        t.line(3)
        for (let j = 0; j < n; j++) {
          // 只跳过 j === k（d[i][k] 本轮不会被更优值替换）；保留 i === j，
          // 否则负环永远无法反映到 d[i][i] 上，负权回路检测形同虚设
          if (j === k) continue
          if (d[i][k] === INF || d[k][j] === INF) continue
          t.line(4)
          const cand = d[i][k] + d[k][j]
          t.vars({ k: V[k], i: V[i], j: V[j], cand })
          t.line(5)
          t.cnt('松弛判断')
          if (cand < d[i][j]) {
            t.line(6)
            d[i][j] = cand
            updates++
            m.cell(i, j, cand, 'cmp') // 中间态：后续 k 轮还可能再更新，结尾才统一刷 ok
            m.hi(i, k, 'cmp')
            m.hi(k, j, 'cmp')
            t.out(`  d[${V[i]}][${V[j]}]：经 ${V[k]} 变为 ${cand}`)
            t.vars({ k: V[k], i: V[i], j: V[j], d_ij: cand, updates })
          }
        }
      }
    }
    // 负环检测：跑完后仍存在 d[i][i] < 0，说明存在负权回路（最短路无意义）
    const badIdx: number[] = []
    for (let i = 0; i < n; i++) if (d[i][i] < 0) badIdx.push(i)
    const negCycle = badIdx.length > 0

    t.out(`完成，共更新 ${updates} 次`)
    t.vars({ updates })
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        // ∞ 表示不可达，保持淡灰；可达的格才刷 ok（不能把 ∞ 也刷成绿色）
        if (d[i][j] === INF) m.cell(i, j, '∞', 'dim')
        // 只有真正 < 0 的对角元才是负环证据；negCycle 时不该把所有 d[i][i]=0 也涂红
        else if (i === j && d[i][j] < 0) m.cell(i, j, d[i][j], 'err')
        else m.cell(i, j, d[i][j], 'ok')
      }
    }
    if (negCycle) {
      t.out(`存在负权回路：${badIdx.map((i) => `d[${V[i]}][${V[i]}]=${d[i][i]}`).join('  ')}（均 < 0）`)
    }
    t.out(`${V[0]} 到各点距离：${V.map((v, j) => `${v}=${d[0][j] === INF ? '∞' : d[0][j]}`).join('  ')}`)
  },
}
