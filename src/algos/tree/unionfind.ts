import type { AlgoDef } from '../types'
import { opsSpec } from '../inputSpecs'

const CODE = [
  'int find(int x) {',
  '    if (parent[x] != x)                    // 不是根',
  '        parent[x] = find(parent[x]);       // 路径压缩：直接挂到根上',
  '    return parent[x];',
  '}',
  'void union(int a, int b) {',
  '    int ra = find(a), rb = find(b);',
  '    if (ra == rb) return;                  // 本就在同一集合',
  '    if (rank[ra] < rank[rb]) { int t = ra; ra = rb; rb = t; }',
  '    parent[rb] = ra;                       // 矮树挂到高树下（按秩合并）',
  '    if (rank[ra] == rank[rb]) rank[ra]++;',
  '}',
]

export const unionFind: AlgoDef = {
  id: 'unionfind',
  name: '并查集',
  cat: 'tree',
  blurb: '用 parent 数组表示森林：查根 + 路径压缩 + 按秩合并，几乎 O(1)。',
  code: CODE,
  complexity: { time: 'O(α(n))', space: 'O(n)' },
  theory: (n) => n,
  input: 'scale',
  inputSpec: opsSpec(
    '每行一条指令：`u v` 合并两元素，`? u v` 查询两者是否连通。元素编号 0~9。留空使用内置示例。',
    '0 1\n2 3\n1 3\n? 0 3\n4 5\n? 0 5\n6 7\n0 2\n? 1 2',
    30,
  ),
  notes: [
    {
      title: '为什么几乎 O(1)',
      body: '单独用路径压缩是 O(log n) 均摊，单独用按秩合并也是 O(log n)，两者结合后均摊 O(α(n))，α 是反阿克曼函数，n 在 10^80 以内都不超过 4。',
      exam: '408 常问「并查集查找的时间复杂度」，答 O(α(n)) 或「近似 O(1)」。',
    },
    {
      title: '路径压缩改变了什么',
      body: 'find 递归返回时把路径上每个结点直接挂到根，树高被压平。代价是 find 内部要沿路径走两遍（去程找根、回程改指针）。',
    },
    {
      title: '按秩合并 vs 按大小合并',
      body: 'rank 记录树高上界，size 记录结点数，两者都能保证合并后树高 O(log n)。rank 更省（int 即可，不会超过 log n）。',
    },
    {
      title: '典型应用',
      body: 'Kruskal 求最小生成树（判环）、连通块计数、等价类划分、亲戚关系问题。用它判「加这条边会不会成环」只需比较两个端点是否同根。',
      exam: '408 图论大题里 Kruskal 的标配；也是竞赛里最常见的 DSU 模板。',
    },
  ],
  run(t, input) {
    const customOps = input?.custom?.ops as string[][] | undefined
    const arr = input?.arr ?? []
    // 指令流模式固定 10 个元素（编号 0~9）；默认模式随输入数组长度收缩
    const n = customOps ? 10 : Math.max(6, Math.min(10, arr.length))
    const parent = Array.from({ length: n }, (_, i) => i)
    const rank = new Array(n).fill(0)

    const ph = t.array('parent', parent.slice(), { label: 'parent[]：每个结点的父结点' })
    const rh = t.array('rank', rank.slice(), { label: 'rank[]：树高上界（按秩合并用）' })
    const pa = ph.a
    const ra = rh.a

    const idx = (i: number) => String(i)
    const hiNode = (i: number, st: 'active' | 'cmp' | 'ok' | 'pivot') => {
      ph.hi(i, st)
    }

    t.out(`并查集 · ${n} 个结点，初始各自为一个集合`)

    const find = (x: number, depth = 0): number => {
      t.line(1)
      t.vars({ x, px: Number(pa[x]) })
      hiNode(x, 'active')
      ph.ptr('x', x)
      if (Number(pa[x]) !== x) {
        t.line(2)
        t.cnt('find 调用')
        t.out(`find(${x})：parent[${x}] = ${pa[x]} ≠ ${x}，继续向上找`)
        const root = find(Number(pa[x]), depth + 1)
        t.line(3)
        // 递归返回后指针回到「当前正在压缩的结点」，而不是一直停在根上
        ph.ptr('x', x)
        hiNode(x, 'cmp')
        t.vars({ x, px: Number(pa[x]), root })
        if (Number(pa[x]) !== root) {
          ph.set(x, root)
          t.vars({ x, root, px: root })
          t.out(`  路径压缩：parent[${x}] 直接改为根 ${root}`)
        }
        hiNode(x, 'ok')
        t.vars({ x, root })
        return root
      }
      t.line(4)
      t.vars({ x, root: x })
      t.out(`find(${x}) 命中根 ${x}`)
      hiNode(x, 'pivot')
      return x
    }

    const doUnion = (a: number, b: number) => {
      t.line(6)
      t.out(`union(${a}, ${b})`)
      ph.unhi()
      let x = find(a)
      let y = find(b)
      t.line(7)
      t.vars({ ra: x, rb: y })
      if (x === y) {
        t.line(8)
        t.out(`  根相同（${x}），已在同一集合，忽略`)
        ph.unhi()
        return
      }
      if (Number(ra[x]) < Number(ra[y])) {
        t.line(9)
        const rx = Number(ra[x])
        const ry = Number(ra[y])
        const tmp = x
        x = y
        y = tmp
        t.vars({ a: x, b: y, 'rank[a]': Number(ra[x]), 'rank[b]': Number(ra[y]) })
        t.out(`  交换 a/b：原 rank 为 ${rx} < ${ry}，交换后 rank[a]=${ry}、rank[b]=${rx}，让 rank 大者 ${x} 当根`)
      }
      t.line(10)
      ph.set(y, x)
      t.vars({ ra: x, rb: y })
      t.out(`  parent[${y}] = ${x}`)
      if (Number(ra[x]) === Number(ra[y])) {
        t.line(11)
        rh.set(x, Number(ra[x]) + 1)
        t.vars({ ra: x, rank: Number(ra[x]) })
      }
      ph.unhi()
      rh.unhi()
    }

    const doQuery = (a: number, b: number) => {
      t.line(6)
      t.out(`query(${a}, ${b})`)
      ph.unhi()
      rh.unhi()
      const x = find(a)
      const y = find(b)
      t.line(7)
      t.vars({ ra: x, rb: y })
      if (x === y) {
        ph.hi(a, 'ok')
        ph.hi(b, 'ok')
        t.out(`  根相同（${x}），${a} 与 ${b} 连通`)
      } else {
        ph.hi(a, 'cmp')
        ph.hi(b, 'cmp')
        t.out(`  根不同（${a} 在 ${x}，${b} 在 ${y}），不连通`)
      }
      ph.unhi()
      rh.unhi()
    }

    const parseIdx = (s: string): number | null => {
      if (s.trim() === '') return null
      const v = Number(s)
      return Number.isInteger(v) && v >= 0 && v < n ? v : null
    }

    // 一组能体现「链式合并 + 路径压缩」的操作
    const defaultOps: [number, number][] = [
      [0, 1],
      [2, 3],
      [1, 3],
      [4, 5],
      [6, 7],
      [5, 7],
      [0, 7],
      [2, 6],
    ]
    if (customOps) {
      for (let k = 0; k < customOps.length; k++) {
        const tok = customOps[k]
        const raw = tok.join(' ')
        if (tok[0] === '?') {
          const a = parseIdx(tok[1] ?? '')
          const b = parseIdx(tok[2] ?? '')
          if (a === null || b === null) {
            t.out(`跳过指令「${raw}」：查询需两个 0~${n - 1} 的元素编号`)
            continue
          }
          doQuery(a, b)
        } else {
          const a = parseIdx(tok[0] ?? '')
          const b = parseIdx(tok[1] ?? '')
          if (a === null || b === null) {
            t.out(`跳过指令「${raw}」：合并需两个 0~${n - 1} 的元素编号`)
            continue
          }
          doUnion(a, b)
        }
      }
    } else {
      for (const [a, b] of defaultOps) {
        if (a >= n || b >= n) continue
        doUnion(a, b)
      }
    }

    ph.ptr('x', null)
    ph.unhi()
    rh.unhi()
    // 统计集合个数
    let groups = 0
    for (let i = 0; i < n; i++) if (Number(pa[i]) === i) groups++
    t.out(`最终 parent = [${pa.join(', ')}]`)
    t.out(`共 ${groups} 个连通块`)
    for (let i = 0; i < n; i++) if (Number(pa[i]) === i) ph.hi(i, 'ok')
  },
}
