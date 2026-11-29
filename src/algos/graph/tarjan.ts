import type { AlgoDef } from '../types'
import type { GEdge, GNode } from '../../core/types'
import { DUDigraphSpec, UWGraphSpec } from '../inputSpecs'

/* ------------------------------- 强连通分量 ------------------------------ */

function sccGraph(): { nodes: GNode[]; edges: GEdge[] } {
  const nodes: GNode[] = [
    { id: 'A', label: 'A', x: 40, y: 40 },
    { id: 'B', label: 'B', x: 175, y: 40 },
    { id: 'C', label: 'C', x: 110, y: 155 },
    { id: 'D', label: 'D', x: 300, y: 155 },
    { id: 'E', label: 'E', x: 420, y: 90 },
    { id: 'F', label: 'F', x: 530, y: 165 },
  ]
  const raw: [string, string][] = [
    ['A', 'B'],
    ['B', 'C'],
    ['C', 'A'],
    ['C', 'D'],
    ['D', 'E'],
    ['E', 'D'],
    ['E', 'F'],
  ]
  return { nodes, edges: raw.map(([u, v]) => ({ from: u, to: v, dir: true })) }
}

const SCC_CODE = [
  'void tarjan(int u) {',
  '    dfn[u] = low[u] = ++timer;',
  '    st.push(u); inStack[u] = true;',
  '    for (int v : adj[u]) {',
  '        if (dfn[v] == 0) {                // 树边：继续深搜',
  '            tarjan(v);',
  '            low[u] = Math.min(low[u], low[v]);',
  '        } else if (inStack[v]) {          // 回边：指向栈内结点',
  '            low[u] = Math.min(low[u], dfn[v]);',
  '        }',
  '    }',
  '    if (low[u] == dfn[u]) {               // u 是本 SCC 的根',
  '        while (true) {',
  '            int v = st.pop(); inStack[v] = false;',
  '            scc[v] = cnt;',
  '            if (v == u) break;',
  '        }',
  '        cnt++;',
  '    }',
  '}',
]

export const tarjanScc: AlgoDef = {
  id: 'tarjan',
  name: 'Tarjan 强连通分量',
  cat: 'graph',
  blurb: '一次 DFS 求所有 SCC。dfn 是访问时间，low 是能回到的最小 dfn；low==dfn 即分量根。',
  code: SCC_CODE,
  complexity: { time: 'O(n + m)', space: 'O(n)' },
  input: 'scale',
  inputSpec: DUDigraphSpec,
  notes: [
    {
      title: 'dfn 与 low 各是什么',
      body: 'dfn[u] 是 u 被访问的序号（时间戳）；low[u] 是 u 及其子树能通过回边到达的「最小 dfn」。若 low[u] == dfn[u]，说明 u 的子树里没有任何结点能回到 u 的祖先，u 就是一个 SCC 的根。',
      exam: 'ICPC 图论必考。手算题要给出一组 dfn/low 值并划分 SCC，注意 low 是从子树一路 min 上来的。',
    },
    {
      title: '为什么用栈而不是直接输出',
      body: '栈里保存「当前还没被划入任何 SCC 的结点」。当发现根 u 时，从栈顶弹到 u 为止，这一批就是同一个 SCC——因为它们互相可达且无法再连到外面。',
    },
    {
      title: '缩点之后能干什么',
      body: '把每个 SCC 缩成一个点，得到一张 DAG，然后在 DAG 上做拓扑排序 / 最长路 / DP。这是「有环图上做 DP」的标准套路。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? sccGraph()
    const g = t.graph('g', nodes, edges, { label: '有向图' })
    const st = t.sq('st', 'stack', { label: 'Tarjan 栈（未归属的结点）', title: '栈顶' })
    const adj: Record<string, string[]> = {}
    for (const n of nodes) adj[String(n.id)] = []
    for (const e of edges) adj[String(e.from)].push(String(e.to))

    const dfn: Record<string, number> = {}
    const low: Record<string, number> = {}
    const inStack: Record<string, boolean> = {}
    for (const n of nodes) {
      dfn[String(n.id)] = 0
      low[String(n.id)] = 0
      inStack[String(n.id)] = false
    }
    const stack: string[] = []
    let timer = 0
    let cnt = 0
    const groups: string[][] = []

    const show = (u: string) => g.nlab(u, `${dfn[u]}/${low[u]}`)

    let quizzedScc = false
    const tarjan = (u: string) => {
      t.line(2)
      dfn[u] = low[u] = ++timer
      show(u)
      t.line(3)
      stack.push(u)
      st.push(u)
      inStack[u] = true
      g.nst(u, 'active')
      t.out(`访问 ${u}：dfn=low=${dfn[u]}，入栈`)
      t.vars({ u, dfn: dfn[u] })

      t.line(4)
      for (const v of adj[u]) {
        t.line(5)
        if (dfn[v] === 0) {
          g.est(u, v, 'ok')
          t.out(`  ${u}→${v} 是树边，深搜`)
          t.line(6)
          tarjan(v)
          t.line(7)
          const before = low[u]
          low[u] = Math.min(low[u], low[v])
          show(u)
          t.out(`  回溯：low[${u}] = min(${before}, low[${v}]=${low[v]}) = ${low[u]}`)
          t.vars({ u, v, low_u: low[u] })
        } else if (inStack[v]) {
          t.line(9)
          low[u] = Math.min(low[u], dfn[v])
          show(u)
          g.est(u, v, 'cmp')
          t.out(`  ${u}→${v} 是回边（${v} 在栈内），low[${u}] = ${low[u]}`)
          t.vars({ u, v, dfn_v: dfn[v], low_u: low[u] })
        } else {
          g.est(u, v, 'dim')
          t.out(`  ${u}→${v}：${v} 已归属别的 SCC，忽略`)
        }
      }

      t.line(12)
      if (low[u] === dfn[u]) {
        t.out(`low[${u}] == dfn[${u}] → ${u} 是 SCC 的根，弹栈成组`)
        if (!quizzedScc) {
          quizzedScc = true
          t.quiz({
            q: 'Tarjan 中 low[u] == dfn[u] 说明了什么？',
            options: [
              'u 是它所在 SCC 中最早被访问的结点，栈里从 u 往上的结点同属一个 SCC',
              'u 是 DFS 树的叶子结点，没有任何出边',
              'u 有一条指向自己的自环',
            ],
            answer: 0,
            hint: 'low[u] 是 u 及其子树能回到的最小 dfn。low[u]==dfn[u] 表示子树里没有回边能绕到 u 的祖先，所以 u 只能自成一组，栈中 u 之上的结点都是它的 SCC。',
          })
        }
        const grp: string[] = []
        while (true) {
          t.line(14)
          const v = stack.pop() as string
          st.pop()
          inStack[v] = false
          grp.push(v)
          g.nst(v, 'path')
          t.line(15)
          if (v === u) break
        }
        groups.push(grp)
        t.line(18)
        cnt++
        t.out(`  第 ${cnt} 个 SCC：{${grp.join(', ')}}`)
        t.vars({ cnt, root: u, size: grp.length })
      }
    }

    t.out(`Tarjan · 从 ${String(nodes[0].id)} 开始（结点下方显示 dfn/low）`)
    for (const n of nodes) {
      const v = String(n.id)
      if (dfn[v] === 0) tarjan(v)
    }
    t.out(`共 ${groups.length} 个强连通分量：${groups.map((g2) => `{${g2.join(',')}}`).join(' ')}`)
    // 收尾清掉 DFS 探索残留的 cmp 边，只保留各分量的配色
    g.unhi({ edges: true })
    t.out('提示：把每个 SCC 缩成一个点就是 DAG，可在其上做拓扑 DP')
  },
}
/* -------------------------------- 割点判定 ------------------------------- */

function cutGraph(): { nodes: GNode[]; edges: GEdge[] } {
  // 1-2-3 是一条链，3 连着 4、5 组成的环，6 挂在 5 上
  const nodes: GNode[] = [
    { id: '1', label: '1', x: 40, y: 110 },
    { id: '2', label: '2', x: 150, y: 110 },
    { id: '3', label: '3', x: 260, y: 110 },
    { id: '4', label: '4', x: 380, y: 40 },
    { id: '5', label: '5', x: 380, y: 180 },
    { id: '6', label: '6', x: 500, y: 180 },
  ]
  const raw: [string, string][] = [
    ['1', '2'],
    ['2', '3'],
    ['3', '4'],
    ['3', '5'],
    ['4', '5'],
    ['5', '6'],
  ]
  return { nodes, edges: raw.map(([u, v]) => ({ from: u, to: v, dir: false })) }
}

const CUT_CODE = [
  'void dfs(int u, int parent) {',
  '    dfn[u] = low[u] = ++timer;',
  '    int child = 0;',
  '    for (int v : adj[u]) {',
  '        if (dfn[v] == 0) {',
  '            child++;',
  '            dfs(v, u);',
  '            low[u] = Math.min(low[u], low[v]);',
  '            // 非根结点：子树回不到 u 的祖先 → u 是割点',
  '            if (parent != -1 && low[v] >= dfn[u]) isCut[u] = true;',
  '        } else if (v != parent) {',
  '            low[u] = Math.min(low[u], dfn[v]);',
  '        }',
  '    }',
  '    // 根结点：有两棵以上子树才是割点',
  '    if (parent == -1 && child > 1) isCut[u] = true;',
  '}',
]

export const cutVertex: AlgoDef = {
  id: 'cutVertex',
  name: '割点（关节点）',
  cat: 'graph',
  blurb: '删掉它连通块就变多。判据：非根结点 low[子] ≥ dfn[u]，根结点子树数 > 1。',
  code: CUT_CODE,
  complexity: { time: 'O(n + m)', space: 'O(n)' },
  input: 'scale',
  inputSpec: UWGraphSpec,
  notes: [
    {
      title: '判据为什么是 low[v] ≥ dfn[u]',
      body: 'low[v] ≥ dfn[u] 意味着 v 的子树里没有任何回边能绕到 u 的祖先。删掉 u 之后，v 那棵子树就与上面断开了，所以 u 是割点。',
      exam: '408 与 ICPC 都考。注意根结点要单独判——根即使 low 关系满足也可能不是割点，必须看子树数。',
    },
    {
      title: '根结点为什么要单独处理',
      body: '根没有祖先，`low[v] >= dfn[root]` 几乎总成立（dfn 最小）。所以根用「子树数 > 1」判断：只有两棵以上子树时，删掉根才会让子树之间断开。',
    },
    {
      title: '割边（桥）只差一个符号',
      body: '把条件从 `>=` 改成 `>`（low[v] > dfn[u]），判的就是割边：v 的子树连 u 都回不去，只能靠 u-v 这条边。',
    },
  ],
  run(t, input) {
    const customGraph = input?.custom?.graph as { nodes: GNode[]; edges: GEdge[] } | undefined
    const { nodes, edges } = customGraph ?? cutGraph()
    const start = String(nodes[0].id)
    const g = t.graph('g', nodes, edges, { label: '无向图（结点下方为 dfn/low）' })
    const adj: Record<string, string[]> = {}
    for (const n of nodes) adj[String(n.id)] = []
    for (const e of edges) {
      adj[String(e.from)].push(String(e.to))
      adj[String(e.to)].push(String(e.from))
    }
    for (const k of Object.keys(adj)) adj[k].sort()

    const dfn: Record<string, number> = {}
    const low: Record<string, number> = {}
    for (const n of nodes) {
      dfn[String(n.id)] = 0
      low[String(n.id)] = 0
    }
    const isCut: Record<string, boolean> = {}
    let timer = 0
    const show = (u: string) => g.nlab(u, `${dfn[u]}/${low[u]}`)

    let quizzedCut = false
    const walk = (u: string, parent: string | null) => {
      t.line(2)
      dfn[u] = low[u] = ++timer
      show(u)
      g.nst(u, 'active')
      let child = 0
      t.line(3)
      t.out(`访问 ${u}（父 = ${parent ?? '无'}）：dfn=low=${dfn[u]}`)
      t.vars({ u, parent: parent ?? null, dfn: dfn[u] })

      t.line(4)
      for (const v of adj[u]) {
        t.line(5)
        if (dfn[v] === 0) {
          t.line(6)
          child++
          g.est(u, v, 'ok')
          t.out(`  ${u}→${v} 是树边（第 ${child} 棵子树）`)
          t.vars({ u, v, child })
          t.line(7)
          walk(v, u)
          t.line(8)
          low[u] = Math.min(low[u], low[v])
          show(u)
          t.line(10)
          if (parent !== null && low[v] >= dfn[u]) {
            isCut[u] = true
            g.nst(u, 'path') // 割点是正常判定结果（最终解的一部分），不是错误
            t.out(`  low[${v}]=${low[v]} ≥ dfn[${u}]=${dfn[u]} → ${u} 是割点`)
            t.vars({ u, v, low_v: low[v], dfn_u: dfn[u] })
          } else if (parent === null) {
            t.out(`  ${u} 是根：不看 low 判据，根是否割点由「子树数 ≥ 2」决定`)
          } else {
            t.out(`  low[${v}]=${low[v]} < dfn[${u}]=${dfn[u]} → ${u} 暂不是割点`)
          }
        } else if (v !== parent) {
          t.line(12)
          low[u] = Math.min(low[u], dfn[v])
          show(u)
          g.est(u, v, 'cmp')
          t.out(`  ${u}→${v} 是回边，low[${u}] = ${low[u]}`)
          t.vars({ u, v, low_u: low[u] })
        }
      }

      t.line(16)
      if (parent === null) {
        if (!quizzedCut) {
          quizzedCut = true
          t.quiz({
            q: '根结点为什么不能沿用 low[v] >= dfn[u] 判割点，而要单独看子树数？',
            options: [
              '根没有祖先，low 判据几乎恒成立；只有子树数 > 1 时删掉根才会让子树间断开',
              '根结点的 dfn 永远是 0，无法参与比较',
              '根结点永远不可能是割点，无需判断',
            ],
            answer: 0,
            hint: 'dfn[root] 是最小的，子树的 low 基本都 ≥ 它，判据失效。根只有在有两棵以上子树时，删掉它才会让这些子树互不连通。',
          })
        }
        if (child > 1) {
          isCut[u] = true
          g.nst(u, 'path')
          t.out(`根 ${u} 有 ${child} 棵子树 > 1 → 是割点`)
          t.vars({ u, child })
        } else {
          t.out(`根 ${u} 只有 ${child} 棵子树 → 不是割点`)
          t.vars({ u, child })
        }
      }
      g.nst(u, isCut[u] ? 'path' : 'ok')
    }

    t.out(`求割点 · 从 ${start} 开始 DFS`)
    walk(start, null)
    // 非连通图：所有未访问结点逐个作为新 DFS 根（根判据按子树数独立计算）
    for (const n of nodes) {
      const u2 = String(n.id)
      if (dfn[u2] === 0) {
        t.out(`—— 图不连通：从 ${u2} 开启新的 DFS ——`)
        walk(u2, null)
      }
    }

    const cuts = Object.keys(isCut).filter((k) => isCut[k])
    t.out(`割点：${cuts.length ? cuts.join(', ') : '无'}`)
    // 清掉 DFS 过程残留的 cmp 边（终点状态只保留割点 path 与已访问 ok）
    g.unhi({ edges: true })
    for (const c of cuts) g.nst(c, 'path')
    for (const n of nodes) if (!isCut[String(n.id)]) g.nst(String(n.id), 'ok')
  },
}
