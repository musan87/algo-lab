import type { AlgoDef } from '../types'
import type { FsmEdge, FsmNode } from '../../core/types'
import { tupleSpec } from '../inputSpecs'

/* ------------------------------ 取石子博弈 ------------------------------ */

const NIM_CODE = [
  'boolean[] win(int n) {',
  '    boolean[] w = new boolean[n + 1];',
  '    w[0] = false;                       // 没石子可取 → 先手输',
  '    for (int x = 1; x <= n; x++) {',
  '        w[x] = false;',
  '        for (int k = 1; k <= 3; k++) {  // 可以取 1~3 颗',
  '            if (x >= k && !w[x - k]) {  // 有一步走到必败态 → 我必胜',
  '                w[x] = true;',
  '                break;',
  '            }',
  '        }',
  '    }',
  '    return w;',
  '}',
]

export const stoneGame: AlgoDef = {
  id: 'stoneGame',
  name: '取石子博弈（P/N 状态）',
  cat: 'dp',
  blurb: '一堆石子，每次取 1~3 颗，取最后一颗者胜。状态只有「必胜/必败」两种，转移是「能不能走到必败态」。',
  code: NIM_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  theory: (n) => n * 3,
  input: 'scale',
  inputSpec: tupleSpec(['石子数 N'], '7', [[1, 20]]),
  notes: [
    {
      title: '必胜态与必败态的定义',
      body: '必败态（P）：无论怎么走都会把对手送进必胜态。必胜态（N）：存在一步能把对手送进必败态。所以递推是「只要有一个后继是 P，当前就是 N」。',
      exam: '博弈论入门。本题答案是「石子数 % 4 != 0 则先手必胜」——因为每次取 1~3，4 是必败周期。这类题先手算小规模找规律，再用归纳证明。',
    },
    {
      title: 'SG 函数的一般化',
      body: 'SG(x) = mex{ SG(后继) }。SG = 0 就是必败态。多个独立游戏可以用 SG 值异或合并（Nim 和），这是组合博弈论的核心工具。',
    },
    {
      title: '状态转移图的意义',
      body: '博弈就是一状态机：结点是局面，边是一次合法操作。DP 就是在有向无环图上做「能否到达终局」的递推。看清图就能看清所有博弈题。',
    },
  ],
  run(t, input) {
    const N = (input?.custom?.args as number[] | undefined)?.[0] ?? 7
    // 结点多时压缩横向间距，避免整行被缩得看不清（N ≤ 8 时保持原 66px 布局）
    const gap = Math.max(50, Math.min(66, Math.floor(720 / N)))
    const nodes: FsmNode[] = []
    for (let x = 0; x <= N; x++) {
      nodes.push({ id: `s${x}`, label: `${x}`, x: 46 + x * gap, y: 110 })
    }
    const edges: FsmEdge[] = []
    for (let x = 1; x <= N; x++) {
      for (let k = 1; k <= 3; k++) {
        if (x - k >= 0) edges.push({ from: `s${x}`, to: `s${x - k}`, label: `-${k}` })
      }
    }
    const g = t.fsm('g', nodes, edges, {
      label: `取石子状态转移图（每次取 1~3 颗，共 ${N} 颗）`,
    })

    const win = new Array(N + 1).fill(false)
    t.out(`取石子 · ${N} 颗，取最后一颗者胜`)
    t.line(3)
    g.mark('s0', 'dim') // 必败态是计算结果，与 s4/s8 统一用 dim，不用 err
    g.note('0 颗：先手无子可取 → 必败')
    t.out('状态 0 是必败态（P）')

    for (let x = 1; x <= N; x++) {
      t.line(4)
      t.vars({ x })
      t.line(5)
      g.cur(`s${x}`)
      t.out(`—— 分析 ${x} 颗 ——`)
      let found = false
      for (let k = 1; k <= 3; k++) {
        if (x < k) continue
        t.line(7)
        t.vars({ x, k, succ: x - k })
        g.edge(`s${x}`, `s${x - k}`, 'cmp')
        t.cnt('查看后继')
        if (!win[x - k]) {
          found = true
          t.line(8) // 只有真正命中「走到必败态」才高亮赋值行
          g.edge(`s${x}`, `s${x - k}`, 'ok')
          t.vars({ x, k, w: true })
          t.out(`  取 ${k} 颗后对手面对 ${x - k}（必败）→ 我必胜`)
          break
        }
        t.out(`  取 ${k} 颗后对手面对 ${x - k}（必胜）→ 换一步`)
      }
      win[x] = found
      t.vars({ x, w: found })
      g.note(`${x} 颗：${found ? '必胜 N' : '必败 P'}`)
      t.out(`  ${x} 颗是${found ? '必胜态（N）' : '必败态（P）'}`)
      // 查看后继时打的 cmp 边必须撤掉，否则旧边的橙色一路堆到终帧；
      // unmark 会连状态色一起清，所以随后按已算出的结论重涂一遍
      g.unmark()
      g.mark('s0', 'dim')
      for (let y = 1; y <= x; y++) g.mark(`s${y}`, win[y] ? 'ok' : 'dim')
    }

    g.cur(null)
    const lose = win.map((w, i) => (w ? -1 : i)).filter((i) => i >= 0)
    t.out(`必败态：${lose.join(', ')}（都是 4 的倍数）`)
    t.out(`${N} 颗是${win[N] ? '必胜态：先手有策略' : '必败态：后手必胜'}`)
    t.out('规律：石子数 % 4 == 0 时先手必败')
  },
}

/* ------------------------------ 交替子序列 ------------------------------ */

const WIGGLE_CODE = [
  'int wiggle(int[] a) {',
  '    int up = 1, down = 1;              // 以「上升/下降」结尾的最长长度',
  '    for (int i = 1; i < a.length; i++) {',
  '        if (a[i] > a[i-1]) up   = down + 1;   // 处于 DOWN 才能接上升',
  '        else if (a[i] < a[i-1]) down = up + 1; // 处于 UP 才能接下降',
  '        // 相等时两个状态都不变',
  '    }',
  '    return Math.max(up, down);',
  '}',
]

export const wiggleSeq: AlgoDef = {
  id: 'wiggle',
  name: '交替子序列（状态机 DP）',
  cat: 'dp',
  blurb: '只需记住「上一个方向」，两个状态互相转移。相等时原地自环——这就是状态机的自环语义。',
  code: WIGGLE_CODE,
  complexity: { time: 'O(n)', space: 'O(1)' },
  theory: (n) => n,
  input: 'array',
  maxN: 9,
  notes: [
    {
      title: '状态怎么定',
      body: '只关心「最后一步是上升还是下降」，所以两个状态足够：UP 表示当前子序列以「上一步上升」结尾，DOWN 表示以「下降」结尾。新元素比前一个大，就只能在 DOWN 后面接。',
      exam: '状态机 DP 的标准套路：先问「下一步只依赖什么」，能依赖的信息越少，状态数越少。LIS 要 O(n) 状态因为依赖具体结尾值，而交替只要方向。',
    },
    {
      title: '为什么相等时不变',
      body: '若 a[i] == a[i−1]，加入它既不构成上升也不构成下降，对长度没有贡献，等于「状态自环」。在状态转移图上就是原地打转的那条边。',
    },
    {
      title: '子序列 vs 子数组',
      body: '本题求子序列（可不连续），所以能跳着接。若要求连续交替子数组，则需要在 a[i] 与 a[i−1] 相等时把两个状态都重置为 1。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, 9).map(Number)
    const nodes: FsmNode[] = [
      { id: 'UP', label: 'UP' },
      { id: 'DOWN', label: 'DOWN' },
    ]
    const edges: FsmEdge[] = [
      { from: 'UP', to: 'UP', label: '↑ 自环' },
      { from: 'DOWN', to: 'DOWN', label: '↓ 自环' },
      { from: 'DOWN', to: 'UP', label: '上升' },
      { from: 'UP', to: 'DOWN', label: '下降' },
    ]
    const g = t.fsm('g', nodes, edges, { label: '两个状态：以「上升 / 下降」结尾' })
    const h = t.array('a', a.slice(), { label: '序列 a' })

    let up = 1
    let down = 1
    g.cur('UP') // 初始只标「当前状态」，不直接给 'ok'（还没有算出任何结论）
    g.note(`init up=1 down=1`)

    t.out(`交替子序列 · a = [${a.join(', ')}]`)
    for (let i = 1; i < a.length; i++) {
      t.line(3)
      t.vars({ i, up, down })
      h.ptr('i', i)
      h.hi([i - 1, i], 'cmp')
      t.cnt('比较')
      if (a[i] > a[i - 1]) {
        t.line(4)
        g.cur('UP')
        g.edge('DOWN', 'UP', 'ok')
        up = down + 1
        t.vars({ i, up })
        g.note(`a[${i}]↑ up=${up}`)
        t.out(`a[${i}] = ${a[i]} > ${a[i - 1]} → 只能在 DOWN 后接：up = down+1 = ${up}`)
      } else if (a[i] < a[i - 1]) {
        t.line(5)
        g.cur('DOWN')
        g.edge('UP', 'DOWN', 'ok')
        down = up + 1
        t.vars({ i, down })
        g.note(`a[${i}]↓ down=${down}`)
        t.out(`a[${i}] = ${a[i]} < ${a[i - 1]} → 只能在 UP 后接：down = up+1 = ${down}`)
      } else {
        t.line(6)
        g.edge('UP', 'UP', 'cmp')
        g.edge('DOWN', 'DOWN', 'cmp')
        g.note(`a[${i}] 相等，状态不变`)
        t.out(`a[${i}] 与前一项相等 → 两状态都自环，长度不变`)
      }
      g.unmark() // 清掉本轮转移边/状态高亮，否则永久堆积
      h.unhi()
    }
    t.line(8)
    t.vars({ up, down, ans: Math.max(up, down) })
    h.ptr('i', null)
    t.out(`最长交替子序列长度 = max(${up}, ${down}) = ${Math.max(up, down)}`)
  },
}
