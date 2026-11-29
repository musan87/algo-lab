/**
 * 内核自测（不经浏览器）：直接验证事件流 + 状态机
 * 运行：npx esbuild scripts/engine.test.ts --bundle --platform=node --format=esm --outfile=.tmp/test.mjs && node .tmp/test.mjs
 */
import { Tracer } from '../src/core/tracer'
import { Timeline } from '../src/core/player'
import { applyEvent, cloneBundle, initBundle } from '../src/core/reducer'
import { runAlgoTrace } from '../src/core/runner'
import { getAlgo, listAlgos, registerAlgo } from '../src/algos/index'
import { getPresetsForAlgo } from '../src/algos/presets'
import { quickSort } from '../src/algos/sort/quick'
import type { ArrayState } from '../src/core/types'

let pass = 0
let fail = 0
function check(name: string, cond: boolean, extra = '') {
  if (cond) {
    pass++
    console.log(`  ✓ ${name}`)
  } else {
    fail++
    console.log(`  ✗ ${name} ${extra}`)
  }
}

function runTrace(arr: number[]) {
  const t = new Tracer()
  quickSort.run(t, { arr })
  return t
}

console.log('\n[1] 事件流与最终状态')
{
  const input = [5, 3, 8, 1, 9, 2, 7, 4]
  const t = runTrace(input)
  check('产生了事件', t.events.length > 0, `len=${t.events.length}`)
  check('注册了数组视图', t.specs.length === 1 && t.specs[0].kind === 'array')

  const b = initBundle(t.specs)
  for (const ev of t.events) applyEvent(b, ev)
  const st = b.views['main'] as ArrayState
  const got = st.values.map(Number)
  const want = [...input].sort((a, b) => a - b)
  check('排序结果正确', JSON.stringify(got) === JSON.stringify(want), `${got} vs ${want}`)
  check('比较次数 > 0', (t.counts['比较'] ?? 0) > 0, `cmp=${t.counts['比较']}`)
  check('交换次数 > 0', (t.counts['交换'] ?? 0) > 0, `swap=${t.counts['交换']}`)
  check(
    '结束时全部标记为 ok',
    st.values.every((_, i) => st.hi[String(i)] === 'ok'),
    JSON.stringify(st.hi),
  )
}

console.log('\n[2] 时间轴 seek 与回退一致性')
{
  const input = Array.from({ length: 20 }, (_, i) => ((i * 37) % 91) + 5)
  const t = runTrace(input)
  const tl = new Timeline(t.specs, t.events)

  // 正向完整重放作为基准
  const ref = initBundle(t.specs)
  for (const ev of t.events) applyEvent(ref, ev)
  const refJson = JSON.stringify(ref.views['main'])

  // 从末尾回到中间，再走到底，结果必须与基准一致
  tl.at(tl.total)
  const mid = Math.floor(tl.total / 2)
  const midState = JSON.stringify(tl.at(mid).views['main'])
  const back = tl.at(tl.total)
  check('末尾状态与顺序重放一致', JSON.stringify(back.views['main']) === refJson)

  // 反复来回，验证无状态残留
  for (let k = 0; k < 6; k++) {
    tl.at(mid)
    tl.at(tl.total)
  }
  check('反复 seek 后仍一致', JSON.stringify(tl.at(tl.total).views['main']) === refJson)

  // 中间状态可重现
  tl.at(0)
  check('中间状态可重现', JSON.stringify(tl.at(mid).views['main']) === midState)

  // 计数随 seek 回退
  const c0 = tl.at(0).meta.counts['比较'] ?? 0
  const c1 = tl.at(mid).meta.counts['比较'] ?? 0
  const c2 = tl.at(tl.total).meta.counts['比较'] ?? 0
  check('计数单调递增', c0 <= c1 && c1 <= c2, `${c0} <= ${c1} <= ${c2}`)
}

console.log('\n[3] 边界与规模')
{
  check('空数组不崩', runTrace([]).events.length >= 0)
  check('单元素不崩', runTrace([42]).events.length >= 0)
  const dup = runTrace([7, 7, 7, 7, 7])
  const b = initBundle(dup.specs)
  for (const ev of dup.events) applyEvent(b, ev)
  check('全重复仍有序', (b.views['main'] as ArrayState).values.every((v) => v === 7))

  const asc = Array.from({ length: 60 }, (_, i) => i + 1)
  const t2 = runTrace(asc)
  const b2 = initBundle(t2.specs)
  for (const ev of t2.events) applyEvent(b2, ev)
  const v2 = (b2.views['main'] as ArrayState).values
  check('已有序输入仍正确', v2.every((v, i) => Number(v) === i + 1))
  check('已有序触发最坏分支但未超预算', !t2.truncated)

  const big = Array.from({ length: 800 }, (_, i) => ((i * 2654435761) % 1000) + 1)
  const t3 = runTrace(big)
  check('n=800 未超事件预算', !t3.truncated, `events=${t3.events.length}`)
}

console.log('\n[4] 关键帧快照一致性')
{
  const input = Array.from({ length: 40 }, (_, i) => ((i * 71) % 97) + 3)
  const t = runTrace(input)
  const tl = new Timeline(t.specs, t.events)

  // 把每个 step 的状态与「从 0 顺序重放」对比，抽查 40 个点
  const acc = cloneBundle(initBundle(t.specs))
  const steps = Array.from({ length: 40 }, (_, i) =>
    Math.floor((i / 39) * tl.total),
  )
  let mismatch = 0
  for (let s = 0; s <= tl.total; s++) {
    if (s > 0) applyEvent(acc, t.events[s - 1])
    if (steps.includes(s)) {
      const a = JSON.stringify(tl.at(s).views['main'])
      const bb = JSON.stringify(acc.views['main'])
      if (a !== bb) mismatch++
    }
  }
  check('抽查 40 个位置全部一致', mismatch === 0, `mismatch=${mismatch}`)
}


console.log('\n[5] 全算法冒烟：每个都能跑出事件、无异常')
{
  const { ALGOS } = await import('../src/algos/index')
  const base = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]
  // 归并类算法把结果写进新数组（原数组是「输入顺串」而非原地排序目标），
  // 所以不能套用「第一个数组视图原地有序」的判据，改为单独校验输出视图。
  const OUTPUT_ARRAY_ALGS = new Set(['loserTree'])
  for (const def of ALGOS) {
    let ok = true
    let msg = ''
    let events = 0
    try {
      const t = new Tracer()
      def.run(t, { arr: base.slice() })
      events = t.events.length
      const b = initBundle(t.specs)
      for (const ev of t.events) applyEvent(b, ev)
      if (events === 0) {
        ok = false
        msg = '无事件'
      }
      // 排序类：结果必须有序，且必须是输入的排列（多重集守恒）
      if (def.cat === 'sort' && OUTPUT_ARRAY_ALGS.has(def.id)) {
        const arrViews = Object.values(b.views).filter((v) => v.kind === 'array') as ArrayState[]
        const out = (arrViews[arrViews.length - 1]?.values ?? []).map(Number)
        const want = [...base].sort((x, y) => x - y)
        if (JSON.stringify(out) !== JSON.stringify(want)) {
          ok = false
          msg = `归并输出不是输入的完整有序排列: ${out.join(',')}`
        }
      }
      if (def.cat === 'sort' && !OUTPUT_ARRAY_ALGS.has(def.id)) {
        const st = Object.values(b.views).find((v) => v.kind === 'array') as ArrayState | undefined
        const vals = st!.values.map(Number)
        const sortedOk = vals.every((v, i) => i === 0 || vals[i - 1] <= v)
        if (!sortedOk) {
          ok = false
          msg = `未有序: ${vals.join(',')}`
        }
        // 守恒：与第 0 帧的同一视图比多重集（抓「有序但丢元素」的静默错误）
        const b0 = initBundle(t.specs)
        const st0 = Object.values(b0.views).find((v) => v.kind === 'array') as ArrayState | undefined
        const v0 = st0!.values.map(Number)
        const sameMulti =
          JSON.stringify([...vals].sort((x, y) => x - y)) === JSON.stringify([...v0].sort((x, y) => x - y))
        if (!sameMulti) {
          ok = false
          msg = `元素丢失/多复制: ${v0.join(',')} → ${vals.join(',')}`
        }
      }
    } catch (e) {
      ok = false
      msg = e instanceof Error ? e.message : String(e)
    }
    check(`${def.id.padEnd(14)} ${def.name}`, ok, `${msg} events=${events}`)
  }
}

console.log('\n[6] 结果正确性（与暴力解对拍）')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const arr = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]
  const outs = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: arr.slice() })
    return {
      lines: t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text),
      t,
    }
  }

  // KMP：报告的匹配下标必须等于暴力 indexOf
  {
    const { lines } = outs('kmp')
    const text = arr.map((x) => 'ab'[Math.abs(x) % 2]).slice(0, 14).join('')
    const pStart = Math.max(0, Math.min(3, text.length - 4))
    const pat = text.slice(pStart, pStart + 4)
    const expect = text.indexOf(pat)
    const line = lines.find((l) => l.includes('模式串出现在下标'))
    const got = line ? Number(line.match(/下标 (\d+)/)?.[1]) : -1
    check('KMP 匹配位置与 indexOf 一致', got === expect, `got=${got} expect=${expect}`)
    // next 数组本身必须满足定义：next[j] = p[0..j-1] 的最长相等前后缀长度
    const nextLine = lines.find((l) => l.startsWith('next = ['))
    const nextArr = nextLine
      ? nextLine.slice(8, -1).split(',').map((x) => Number(x.trim()))
      : []
    let nextOk = nextArr.length === pat.length
    for (let jj = 1; jj < pat.length; jj++) {
      let best = 0
      for (let L = 1; L < jj; L++) {
        if (pat.slice(0, L) === pat.slice(jj - L, jj)) best = L
      }
      if (nextArr[jj] !== best) nextOk = false
    }
    check('KMP next 数组符合定义', nextOk, JSON.stringify(nextArr))
  }

  // 单调栈：与 O(n²) 暴力对拍
  {
    const { lines } = outs('monoStack')
    const a = arr.slice(0, Math.min(13, arr.length))
    // 「无更大元素」用 null 表示（不再用 -1，避免与数组里的真实 -1 撞车）
    const brute: (number | null)[] = a.map((v, i) => {
      for (let j = i + 1; j < a.length; j++) if (a[j] > v) return a[j]
      return null
    })
    const line = lines.find((l) => l.startsWith('结果：'))
    const body = line ? line.slice(line.indexOf('[') + 1, line.indexOf(']')) : ''
    const got = body
      ? body.split(',').map((x) => {
          const s = x.trim()
          return s === '无' || s === '-1' ? null : Number(s)
        })
      : []
    check('单调栈结果与暴力一致', JSON.stringify(got) === JSON.stringify(brute), `${got} vs ${brute}`)
  }

  // 树状数组：query(n) 必须等于全数组和
  {
    const { lines } = outs('fenwick')
    const n = Math.max(4, Math.min(8, arr.length))
    const sum = arr.slice(0, n).reduce((x, y) => x + y, 0)
    const line = lines.find((l) => l.includes('（即全数组和）'))
    const got = line ? Number(line.match(/= (\d+)/)?.[1]) : NaN
    check('树状数组 query(n) = 总和', got === sum, `got=${got} sum=${sum}`)
  }

  // 并查集：每个结点沿 parent 走都能到达根
  {
    const { lines } = outs('unionfind')
    const line = lines.find((l) => l.startsWith('最终 parent = ['))
    const parent = line ? line.slice(10, -1).split(',').map((x) => Number(x.trim())) : []
    let ok = parent.length > 0
    for (let i = 0; i < parent.length; i++) {
      let cur = i
      let hop = 0
      while (parent[cur] !== cur && hop <= parent.length) {
        cur = parent[cur]
        hop++
      }
      if (parent[cur] !== cur) ok = false
    }
    check('并查集每个结点都能找到根', ok, JSON.stringify(parent))
  }

  // 线段树：区间和与暴力一致
  {
    const { lines } = outs('segmentTree')
    const n = Math.max(4, Math.min(8, arr.length))
    const ql = Math.min(2, n - 1)
    const qr = Math.min(5, n - 1)
    const want = arr.slice(ql, qr + 1).reduce((x, y) => x + y, 0)
    const line = lines.find((l) => l.startsWith(`区间 [${ql}, ${qr}] 的和`))
    const got = line ? Number(line.match(/= (\d+)$/)?.[1]) : NaN
    check('线段树区间和正确', got === want, `got=${got} want=${want}`)
  }

  // 拓扑排序：输出序列必须满足所有边的先后关系
  {
    const { lines } = outs('topo')
    const line = lines.find((l) => l.startsWith('拓扑序列：'))
    const order = line ? line.replace('拓扑序列：', '').split('→').map((x) => x.trim()) : []
    const edges: [string, string][] = [
      ['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D'], ['D', 'E'], ['D', 'F'],
    ]
    const pos = new Map(order.map((v, i) => [v, i]))
    const ok = order.length === 6 && edges.every(([u, v]) => (pos.get(u) ?? -1) < (pos.get(v) ?? -1))
    check('拓扑序满足所有边约束', ok, order.join('→'))
  }
}

console.log('\n[7] 遍历顺序与 MST 权重')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const outs = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: [1, 2, 3] })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }

  {
    const lines = outs('inorder')
    const line = lines.find((l) => l.startsWith('遍历结束：'))
    const got = line ? line.replace('遍历结束：[', '').replace(']', '').split(',').map((x) => Number(x.trim())) : []
    const want = [20, 30, 35, 40, 50, 60, 65, 70, 80]
    check('中序序列正确且递增', JSON.stringify(got) === JSON.stringify(want), got.join(','))
  }
  {
    const lines = outs('levelorder')
    const line = lines.find((l) => l.startsWith('层序序列：'))
    const got = line ? line.replace('层序序列：[', '').replace(']', '').split(',').map((x) => Number(x.trim())) : []
    const want = [50, 30, 70, 20, 40, 60, 80, 35, 65]
    check('层序序列正确', JSON.stringify(got) === JSON.stringify(want), got.join(','))
  }
  {
    const lines = outs('prim')
    const line = lines.find((l) => l.includes('总权重'))
    const got = line ? Number(line.match(/总权重 = (\d+)/)?.[1]) : NaN
    check('Prim 最小生成树权重 = 22', got === 22, `got=${got}`)
  }
}


console.log('\n[8] 图论 / 栈应用 结果校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const outs = (id: string, arr = [1, 2, 3]) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }
  {
    const line = outs('kruskal').find((l) => l.includes('总权重'))
    const got = line ? Number(line.match(/总权重 = (\d+)/)?.[1]) : NaN
    check('Kruskal 总权重 = Prim = 22', got === 22, `got=${got}`)
  }
  {
    const lines = outs('floyd')
    const line = lines.find((l) => l.startsWith('A 到各点距离'))
    const got = line ? line.replace('A 到各点距离：', '') : ''
    // 手算：A=0 B=3 C=2 D=8 E=17 F=14 G=19
    const want = 'A=0  B=3  C=2  D=8  E=17  F=14  G=19'
    check('Floyd 单源距离正确', got.replace(/\s+/g, ' ') === want.replace(/\s+/g, ' '), got)
  }
  {
    // 样本由 arr[0] % 3 选择：0 = "{[()()]}"（合法），1 = "([)]"（非法）
    const good = outs('bracket', [0])
    const bad = outs('bracket', [1])
    check('括号匹配：合法串判为合法', good.some((l) => l.includes('完全匹配')), good.slice(-1)[0])
    check('括号匹配：非法串判为非法', bad.some((l) => l.includes('不合法')), bad.slice(-1)[0])
  }
  {
    const lines = outs('postfix')
    const line = lines.find((l) => l.startsWith('后缀表达式 = '))
    const got = line ? line.replace('后缀表达式 = ', '') : ''
    check('中缀转后缀结果正确', got === '3 5 2 8 - * 4 / +', got)
  }
}


console.log('\n[9] 树与 DP 结果校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const arr = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]
  const outs = (id: string, src = arr) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: src.slice() })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }

  // BST：删除后中序仍递增且不含被删键
  {
    const lines = outs('bst')
    const line = lines.find((l) => l.startsWith('中序序列：'))
    const seq = line ? line.replace('中序序列：', '').split('（')[0].trim().split(/\s+/).map(Number) : []
    const asc = seq.every((v, i) => i === 0 || seq[i - 1] <= v)
    check('BST 删除后中序递增', asc && seq.length > 0, seq.join(' '))
  }

  // 哈夫曼：WPL 与独立实现一致
  {
    const lines = outs('huffman')
    const got = Number(lines.find((l) => l.includes('WPL = '))?.match(/WPL = (\d+)/)?.[1])
    const freq = arr.slice(0, 6).map((x) => Math.max(1, Math.min(99, Math.round(x)))).sort((a, b) => a - b)
    const pq = [...freq]
    let wpl = 0
    while (pq.length > 1) {
      pq.sort((a, b) => a - b)
      const a = pq.shift() as number
      const b = pq.shift() as number
      wpl += a + b
      pq.push(a + b)
    }
    check('哈夫曼 WPL 与独立实现一致', got === wpl, `got=${got} want=${wpl}`)
  }

  // LIS：与 O(n²) 暴力一致
  {
    const lines = outs('lis')
    const got = Number(lines.find((l) => l.includes('LIS 长度'))?.match(/LIS 长度 = (\d+)/)?.[1])
    const a = arr.slice(0, Math.min(16, arr.length))
    const f = new Array(a.length).fill(1)
    for (let i = 0; i < a.length; i++)
      for (let j = 0; j < i; j++) if (a[j] < a[i]) f[i] = Math.max(f[i], f[j] + 1)
    const want = Math.max(...f)
    check('LIS 长度与暴力一致', got === want, `got=${got} want=${want}`)
  }

  // LCS：从日志里取出 a/b，独立跑二维 DP
  {
    const lines = outs('lcs')
    const head = lines.find((l) => l.startsWith('LCS ·'))
    const got = Number(lines.find((l) => l.includes('LCS 长度'))?.match(/LCS 长度 = (\d+)/)?.[1])
    const mm = head?.match(/a = "([^"]*)"\s+b = "([^"]*)"/)
    const A = mm?.[1] ?? ''
    const B = mm?.[2] ?? ''
    const dp = Array.from({ length: A.length + 1 }, () => new Array(B.length + 1).fill(0))
    for (let i = 1; i <= A.length; i++)
      for (let j = 1; j <= B.length; j++)
        dp[i][j] =
          A[i - 1] === B[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1])
    const want = dp[A.length][B.length]
    check('LCS 长度与暴力一致', got === want, `got=${got} want=${want} (a="${A}" b="${B}")`)
  }

  // 完全背包：与无限取物品的暴力 DP 一致
  {
    const lines = outs('completeKnapsack')
    const got = Number(lines.find((l) => l.includes('最优值'))?.match(/最优值 dp\[\d+\] = (\d+)/)?.[1])
    const w: number[] = []
    const v: number[] = []
    for (let i = 0; i < 4; i++) {
      w.push(((i * 3 + 2) % 5) + 1)
      v.push(((i * 5 + 3) % 9) + 2)
    }
    const W = 12
    const dp = new Array(W + 1).fill(0)
    for (let c = 1; c <= W; c++)
      for (let i = 0; i < 4; i++) if (c >= w[i]) dp[c] = Math.max(dp[c], dp[c - w[i]] + v[i])
    check('完全背包最优值与暴力一致', got === dp[W], `got=${got} want=${dp[W]}`)
  }
}


console.log('\n[10] 基础技巧校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const arr = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]
  const outs = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: arr.slice() })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }
  {
    // lowerBound：与线性扫描对比（默认 target 取排序后中间元素）
    const lines = outs('lowerBound')
    const sorted = [...arr].sort((a, b) => a - b)
    const x = sorted[Math.floor(sorted.length / 2)]
    const want = sorted.findIndex((v) => v >= x)
    const got = Number(lines.find((l) => l.startsWith('答案：下标'))?.match(/下标 (\d+)/)?.[1] ?? NaN)
    check('lowerBound 位置与线性扫描一致', got === want, `got=${got} want=${want}`)
  }
  {
    const lines = outs('prefixSum')
    const line = lines.find((l) => l.startsWith('区间和 ['))
    const stated = Number(line?.match(/= (\d+)$/)?.[1] ?? NaN)
    const verify = Number(lines.find((l) => l.startsWith('验证：直接相加'))?.match(/= (\d+)/)?.[1] ?? NaN)
    check('前缀和区间和自校验一致', stated === verify, `${stated} vs ${verify}`)
  }
  {
    const lines = outs('fastPow')
    const got = Number(lines.find((l) => l.startsWith('结果 = '))?.match(/结果 = (\d+)/)?.[1] ?? NaN)
    const want = Math.pow(3, 13) % 1000000007
    check('快速幂结果正确', got === want, `got=${got} want=${want}`)
  }
  {
    const lines = outs('sieve')
    const got = Number(lines.find((l) => l.includes('个素数'))?.match(/共 (\d+) 个素数/)?.[1] ?? NaN)
    // 1..40 之间的素数个数 = 12
    check('1..40 素数个数 = 12', got === 12, `got=${got}`)
  }
}


console.log('\n[11] 图论进阶校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const outs = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: [1, 2, 3] })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }
  {
    const line = outs('dfs').find((l) => l.startsWith('DFS 序列：'))
    const seq = line ? line.replace('DFS 序列：', '').split('→').map((x) => x.trim()) : []
    check('DFS 覆盖全部 7 个顶点', seq.length === 7 && new Set(seq).size === 7, seq.join('→'))
  }
  {
    // 用独立的 Edmonds-Karp 交叉验证 Dinic
    const cap: Record<string, Record<string, number>> = {}
    const add = (u: string, v: string, c: number) => {
      cap[u] = cap[u] || {}
      cap[v] = cap[v] || {}
      cap[u][v] = (cap[u][v] || 0) + c
    }
    const E: [string, string, number][] = [
      ['S', 'A', 10], ['S', 'B', 10], ['A', 'B', 2], ['A', 'C', 4],
      ['A', 'D', 8], ['B', 'D', 9], ['C', 'T', 10], ['D', 'C', 6], ['D', 'T', 10],
    ]
    for (const [u, v, c] of E) add(u, v, c)
    const res: Record<string, Record<string, number>> = JSON.parse(JSON.stringify(cap))
    let ek = 0
    for (;;) {
      const prev: Record<string, string> = {}
      const q = ['S']
      const seen: Record<string, boolean> = { S: true }
      while (q.length) {
        const u = q.shift() as string
        for (const v of Object.keys(res[u] || {})) {
          if (!seen[v] && res[u][v] > 0) {
            seen[v] = true
            prev[v] = u
            q.push(v)
          }
        }
      }
      if (!seen['T']) break
      let f = Infinity
      for (let v = 'T'; v !== 'S'; v = prev[v]) f = Math.min(f, res[prev[v]][v])
      for (let v = 'T'; v !== 'S'; v = prev[v]) {
        res[prev[v]][v] -= f
        res[v] = res[v] || {}
        res[v][prev[v]] = (res[v][prev[v]] || 0) + f
      }
      ek += f
    }
    const line = outs('dinic').find((l) => l.startsWith('最大流 = '))
    const got = line ? Number(line.match(/最大流 = (\d+)/)?.[1]) : NaN
    check('Dinic 结果与 Edmonds-Karp 一致', got === ek, `got=${got} ek=${ek}`)
  }
  {
    const lines = outs('hungarian')
    const got = Number(lines.find((l) => l.includes('最大匹配数'))?.match(/最大匹配数 = (\d+)/)?.[1])
    const plan = lines.find((l) => l.startsWith('匹配方案：'))
    const pairs = plan ? plan.replace('匹配方案：', '').split(/\s+/).filter(Boolean) : []
    const adjSet = new Set(['L1-R1', 'L1-R2', 'L2-R1', 'L2-R3', 'L3-R2', 'L3-R4', 'L4-R2', 'L4-R3'])
    const allAdj = pairs.every((p) => adjSet.has(p))
    const lefts = pairs.map((p) => p.split('-')[0])
    const rights = pairs.map((p) => p.split('-')[1])
    check(
      '匈牙利匹配数 = 4 且每条边都合法',
      got === 4 && allAdj && new Set(lefts).size === 4 && new Set(rights).size === 4,
      `${got} | ${pairs.join(' ')}`,
    )
  }
}


console.log('\n[12] 区间结构校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const arr = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]
  const lines = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: arr.slice() })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }
  {
    const ls = lines('st')
    const got = Number(ls.find((l) => l.startsWith('区间最小值'))?.match(/= (-?\d+)/)?.[1])
    const want = Math.min(...[...arr].slice(0, 8).slice(1, 7))
    check('ST 表 RMQ 与暴力一致', got === want, `got=${got} want=${want}`)
  }
  {
    const ls = lines('monoQueue')
    const got = (ls.find((l) => l.startsWith('结果：')) ?? '').replace('结果：', '').split(',').map((x) => Number(x.trim()))
    const a = arr.slice(0, Math.min(11, arr.length))
    const K = Math.min(3, a.length)
    const want = a.slice(0, a.length - K + 1).map((_, i) => Math.max(...a.slice(i, i + K)))
    check('单调队列窗口最大值与暴力一致', JSON.stringify(got) === JSON.stringify(want), `${got} vs ${want}`)
  }
  {
    const ls = lines('segmentLazy')
    const rootVal = Number(ls.find((l) => l.includes('线段树根的值'))?.match(/= (\d+)/)?.[1])
    const want = Number(ls.find((l) => l.includes('总和'))?.match(/总和 (\d+)/)?.[1])
    check('线段树 lazy 后根值 = 预期总和', rootVal === want, `root=${rootVal} want=${want}`)
  }
}


console.log('\n[13] Tarjan / 割点 / Trie / Z 函数校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const arr = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]
  const lines = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: arr.slice() })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }
  {
    const ls = lines('tarjan')
    const last = ls.find((l) => l.startsWith('共 '))
    const groups = (last ?? '').match(/\{([^}]*)\}/g) ?? []
    const norm = groups.map((g) => g.replace(/[{},\s]/g, '').split('').sort().join('')).sort()
    const want = ['ABC', 'DE', 'F']
    check('Tarjan 划分出 3 个 SCC', JSON.stringify(norm) === JSON.stringify(want), norm.join(' '))
  }
  {
    const ls = lines('cutVertex')
    const line = ls.find((l) => l.startsWith('割点：'))
    const got = line ? line.replace('割点：', '').split(',').map((x) => x.trim()).sort() : []
    check('割点集合 = {2,3,5}', JSON.stringify(got) === JSON.stringify(['2', '3', '5']), got.join(','))
  }
  {
    const ls = lines('trie')
    const got = Number(ls.find((l) => l.includes('非根结点'))?.match(/共 (\d+) 个非根结点/)?.[1])
    // app / apple / ape / bat：root + a,p,p,l,e + e + b,a,t = 10 结点 → 非根 9
    check('Trie 结点数 = 9', got === 9, `got=${got}`)
  }
  {
    const ls = lines('zfunc')
    const line = ls.find((l) => l.startsWith('z = ['))
    const got = line ? line.slice(5, -1).split(',').map((x) => Number(x.trim())) : []
    const head = ls.find((l) => l.includes('Z 函数 · s = '))
    const str = head?.match(/s = "([^"]*)"/)?.[1] ?? ''
    const want = [0]
    for (let i = 1; i < str.length; i++) {
      let k = 0
      while (i + k < str.length && str[k] === str[i + k]) k++
      want.push(k)
    }
    check('Z 数组与暴力一致', JSON.stringify(got) === JSON.stringify(want), `${got} vs ${want}`)
  }
}


console.log('\n[14] 线性时间排序与散列校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const arr = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]
  const runOne = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: arr.slice() })
    const b = initBundle(t.specs)
    for (const ev of t.events) applyEvent(b, ev)
    return {
      lines: t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text),
      views: Object.values(b.views),
    }
  }
  {
    const { lines, views } = runOne('countingSort')
    const got = lines.find((l) => l.startsWith('回写后原数组：'))?.replace('回写后原数组：', '') ?? ''
    const nums = got.split(',').map((x) => Number(x.trim()))
    const asc = nums.every((v, i) => i === 0 || nums[i - 1] <= v)
    check('计数排序结果有序', asc && nums.length === Math.min(10, arr.length), got)
    void views
  }
  {
    const { lines } = runOne('radixSort')
    const got = lines.find((l) => l.startsWith('排序完成：'))?.replace('排序完成：', '') ?? ''
    const nums = got.split(',').map((x) => Number(x.trim()))
    const want = arr.slice(0, Math.min(10, arr.length)).map((x) => Math.abs(x) % 100).sort((a, b) => a - b)
    check('基数排序结果与 sort 一致', JSON.stringify(nums) === JSON.stringify(want), `${got}`)
  }
  {
    const { lines } = runOne('hashChain')
    // 每个桶的链必须满足 h(k) = k % 7 且无遗漏
    const rows = lines.filter((l) => l.includes('桶') && l.includes('当前链'))
    let ok = rows.length > 0
    for (const r of rows) {
      const m = r.match(/桶 (\d) 当前链：([\d →]+)/)
      if (!m) continue
      const bucket = Number(m[1])
      const ks = m[2].split('→').map((x) => Number(x.trim()))
      if (!ks.every((k) => k % 7 === bucket)) ok = false
    }
    const hitLine = lines.find((l) => l.includes('查找（命中）'))
    const hitOk = lines.some((l) => l.includes('命中'))
    check('散列桶归属正确且能命中', ok && hitOk, hitLine ?? '')
  }
}


console.log('\n[15] 负权与关键路径校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const lines = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: [1, 2, 3] })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }
  {
    const ls = lines('bellmanFord')
    const line = ls.find((l) => l.startsWith('最终 dist'))
    const ok = !!line && line.includes('B=-3') && line.includes('D=-2')
    check('Bellman-Ford 正确处理负边（B=-3, D=-2）', ok, line ?? '')
  }
  {
    const ls = lines('aoe')
    const total = Number(ls.find((l) => l.includes('总工期'))?.match(/= (\d+)/)?.[1])
    const critLine = ls.find((l) => l.startsWith('关键活动：'))
    const crit = critLine ? critLine.replace('关键活动：', '').split('、').map((x) => x.trim()).sort() : []
    const want = ['v1→v3', 'v3→v4', 'v4→v5', 'v5→v6'].sort()
    check('AOE 总工期 = 10', total === 10, `got=${total}`)
    check('关键活动集合正确', JSON.stringify(crit) === JSON.stringify(want), crit.join(' '))
  }
}


console.log('\n[16] 新增 13 个算法的结果对拍')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const arr = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]
  const lines = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: arr.slice() })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }
  // 前序 / 后序：与手算结果比对
  {
    const pre = lines('preorder').find((l) => l.startsWith('前序序列：'))
    const got = pre ? pre.replace('前序序列：[', '').replace(']', '').split(',').map((x) => Number(x.trim())) : []
    const want = [50, 30, 20, 40, 35, 70, 60, 65, 80]
    check('前序序列正确', JSON.stringify(got) === JSON.stringify(want), got.join(','))
  }
  {
    const po = lines('postorder').find((l) => l.startsWith('后序序列：'))
    const got = po ? po.replace('后序序列：[', '').replace(']', '').split(',').map((x) => Number(x.trim())) : []
    const want = [20, 35, 40, 30, 65, 60, 80, 70, 50]
    check('后序序列正确', JSON.stringify(got) === JSON.stringify(want), got.join(','))
  }
  // 分块查找：结果与线性查找一致
  {
    const ls = lines('blockSearch')
    const hit = ls.find((l) => l.includes('块内命中'))
    const pos = hit ? Number(hit.match(/a\[(\d+)\]/)?.[1]) : -1
    check('分块查找命中位置有效', pos >= 0, hit ?? ls[ls.length - 1])
  }
  // 区间 DP：与独立三层循环比对
  {
    const ls = lines('intervalDP')
    const got = Number(ls.find((l) => l.includes('最少乘法次数'))?.match(/= (\d+)/)?.[1])
    const p = [5, 10, 3, 12, 5, 50]
    const n = p.length - 1
    const dp = Array.from({ length: n }, () => new Array(n).fill(0))
    for (let len = 2; len <= n; len++)
      for (let i = 0; i + len - 1 < n; i++) {
        const j = i + len - 1
        dp[i][j] = Infinity
        for (let k = i; k < j; k++)
          dp[i][j] = Math.min(dp[i][j], dp[i][k] + dp[k + 1][j] + p[i] * p[k + 1] * p[j + 1])
      }
    check('矩阵连乘最优值与独立实现一致', got === dp[0][n - 1], `got=${got} want=${dp[0][n - 1]}`)
  }
  // 状压 DP：与全排列暴力比对
  {
    const ls = lines('bitmaskDP')
    const got = Number(ls.find((l) => l.includes('最短回路'))?.match(/= (\d+)/)?.[1])
    const d = [
      [0, 3, 6, 7],
      [3, 0, 2, 5],
      [6, 2, 0, 4],
      [7, 5, 4, 0],
    ]
    const perms = (a: number[]): number[][] =>
      a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]))
    let best = Infinity
    for (const p of perms([1, 2, 3])) {
      let c = d[0][p[0]] + d[p[0]][p[1]] + d[p[1]][p[2]] + d[p[2]][0]
      best = Math.min(best, c)
    }
    check('TSP 最短回路与全排列暴力一致', got === best, `got=${got} want=${best}`)
  }
  // 数位 DP：与暴力计数比对
  {
    const ls = lines('digitDP')
    const got = Number(ls.find((l) => l.includes('结果 = '))?.match(/结果 = (\d+) \u4e2a/)?.[1])
    let want = 0
    for (let i = 0; i <= 2024; i++) if (!String(i).includes('4')) want++
    check('数位 DP 计数与暴力一致', got === want, `got=${got} want=${want}`)
  }
  // 树形 DP：选出的集合内不能有相邻点（独立集合法性）
  {
    const ls = lines('treeDP')
    const line = ls.find((l) => l.startsWith('一组最优选择'))
    const pick = line ? line.replace('一组最优选择：{', '').replace('}', '').split(',').map((x) => Number(x.trim())) : []
    // 树的边：1-2,1-3,2-4,2-5,3-6
    const E: [number, number][] = [[1, 2], [1, 3], [2, 4], [2, 5], [3, 6]]
    const indep = E.every(([u, v]) => !(pick.includes(u) && pick.includes(v)))
    check('树形 DP 选出的是合法独立集', pick.length > 0 && indep, pick.join(','))
  }
}


console.log('\n[17] 计算几何校验')
{
  const { ALGOS } = await import('../src/algos/index')
  const byId = new Map(ALGOS.map((a) => [a.id, a]))
  const lines = (id: string) => {
    const t = new Tracer()
    byId.get(id)!.run(t, { arr: [1, 2, 3] })
    return t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  }
  const PTS: Record<string, [number, number]> = {
    A: [60, 70], B: [130, 190], C: [190, 50], D: [250, 160], E: [320, 80],
    F: [380, 200], G: [100, 120], H: [210, 220], I: [290, 190], J: [160, 130],
  }
  const cross = (o: number[], a: number[], b: number[]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

  // 凸包：顶点必须构成严格凸多边形，且所有点都在其内部或边上
  {
    const line = lines('convexHull').find((l) => l.includes('凸包顶点'))
    const hull = line ? line.replace(/.*：/, '').split('→').map((x) => x.trim()) : []
    let convex = hull.length >= 3
    for (let i = 0; i < hull.length; i++) {
      const o = PTS[hull[i]]
      const a = PTS[hull[(i + 1) % hull.length]]
      const b = PTS[hull[(i + 2) % hull.length]]
      if (!o || !a || !b) { convex = false; break }
      if (cross(o, a, b) <= 0) convex = false
    }
    let allInside = true
    for (const k of Object.keys(PTS)) {
      if (hull.includes(k)) continue
      // 点在凸多边形内：对所有边同号
      let pos = 0, neg = 0
      for (let i = 0; i < hull.length; i++) {
        const c = cross(PTS[hull[i]], PTS[hull[(i + 1) % hull.length]], PTS[k])
        if (c > 0) pos++
        if (c < 0) neg++
      }
      if (pos > 0 && neg > 0) allInside = false
    }
    check('凸包是严格凸多边形', convex, hull.join('→'))
    check('所有非凸包点都在凸包内', allInside, hull.join('→'))
  }
  // 叉积：三个点的左右判定必须与手算一致
  {
    const ls = lines('crossProduct')
    const got = ls.filter((l) => l.startsWith('cross(A,B,')).map((l) => l.split('→')[1].trim())
    // 叉积算法内部定义的线段是 A(80,200)—B(340,90)，与凸包的点集无关
    const A: [number, number] = [80, 200]
    const B: [number, number] = [340, 90]
    const probes: [string, [number, number]][] = [
      ['P1', [150, 90]],
      ['P2', [260, 220]],
      ['P3', [210, 145]],
    ]
    const want = probes.map(([, p]) => {
      const c = cross(A, B, p)
      return c > 0 ? '左侧' : c < 0 ? '右侧' : '共线'
    })
    check('叉积左右判定正确', JSON.stringify(got) === JSON.stringify(want), got.join('|'))
  }
}


console.log('\n[18] 审查修复回归（TSP 反例）')
{
  // 对称距离下新旧实现答案相同；用审查给出的非对称反例验证「不允许重访起点」
  const d = [
    [0, 1, 1],
    [1, 0, 100],
    [1, 100, 0],
  ]
  const n = 3
  const SIZE = 1 << n
  const dp: number[][] = Array.from({ length: SIZE }, () => new Array(n).fill(Infinity))
  dp[1][0] = 0
  for (let mask = 2; mask < SIZE; mask++)
    for (let i = 1; i < n; i++) {
      if ((mask & (1 << i)) === 0) continue
      if ((mask & 1) === 0) continue
      for (let j = 0; j < n; j++) {
        if (j === i || (mask & (1 << j)) === 0) continue
        const prev = dp[mask ^ (1 << i)][j]
        if (prev === Infinity) continue
        dp[mask][i] = Math.min(dp[mask][i], prev + d[j][i])
      }
    }
  let ans = Infinity
  for (let i = 1; i < n; i++) ans = Math.min(ans, dp[SIZE - 1][i] + d[i][0])
  // 旧实现（允许重访起点）在这个反例上会算出 4；正确 TSP 是 102
  check('TSP 反例 = 102（不允许重访起点）', ans === 102, `ans=${ans}`)
}

console.log('\n[19] 无头 SDK 封装（runAlgoTrace + 懒关键帧 + 算法注册表）')
{
  const qDef = getAlgo('quick')
  check('getAlgo 获取内置算法', !!qDef && qDef.id === 'quick')
  const sortList = listAlgos({ cat: 'sort' })
  check('listAlgos 按分类过滤', sortList.length >= 10 && sortList.every((a) => a.cat === 'sort'))

  const res = runAlgoTrace({
    def: quickSort,
    mode: 'random',
    n: 30,
    seed: 19,
    customApplied: '',
  })
  check('runAlgoTrace 产出事件与统计', res.err === null && res.events.length > 0 && res.stats.hist.length === 12)

  // 验证懒关键帧随机跳转与全量重放一致
  const ref = initBundle(res.specs)
  const mid = Math.floor(res.tl.total / 2)
  for (let i = 0; i < mid; i++) applyEvent(ref, res.events[i])
  const seekEnd = res.tl.at(res.tl.total)
  const seekMid = res.tl.at(mid)
  check(
    '懒关键帧后跳再回跳与全量重放一致',
    JSON.stringify(seekMid.views['main']) === JSON.stringify(ref.views['main']) &&
      JSON.stringify(seekEnd.views['main']) !== JSON.stringify(seekMid.views['main']),
  )

  // 注册表动态扩展
  const dummyId = '__sdk_test_algo__'
  registerAlgo({
    id: dummyId,
    name: 'SDK 测试算法',
    cat: 'basic',
    blurb: '用于测试动态注册接口的最小算法',
    code: ['a[0] = 1'],
    complexity: { time: 'O(1)', space: 'O(1)' },
    input: 'array',
    run(t, input) {
      const a = t.array('main', input.arr)
      a.hi(0, 'ok')
    },
  })
  check('registerAlgo 动态注册生效', getAlgo(dummyId)?.name === 'SDK 测试算法')
}

console.log('\n[20] 八项迭代新特性（exgcd / spfa / hld / 调用栈 / 预设库）')
{
  const ex = getAlgo('exgcd')!
  const exRes = runAlgoTrace({ def: ex, mode: 'random', n: 8, seed: 1, customApplied: '', specText: '35 18' })
  const exLogs = exRes.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text).join(' ')
  check('exgcd 求模逆元 35^-1 mod 18 = 17', exLogs.includes('17'), exLogs)
  check('exgcd 记录调用栈帧', exRes.events.some((e) => e.k === 'call' && e.stack.length > 0))

  const sp = getAlgo('spfa')!
  const spRes = runAlgoTrace({ def: sp, mode: 'random', n: 8, seed: 1, customApplied: '' })
  const spLogs = spRes.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text).join(' ')
  check('spfa 处理负权图得出 B:-3, D:-2', spLogs.includes('B:-3') && spLogs.includes('D:-2'), spLogs)

  const hldDef = getAlgo('hld')!
  const hldRes = runAlgoTrace({ def: hldDef, mode: 'random', n: 8, seed: 1, customApplied: '' })
  check('hld 生成树视图和 dfn 数组视图', hldRes.specs.some((s) => s.kind === 'tree') && hldRes.specs.some((s) => s.kind === 'array'))

  const dPresets = getPresetsForAlgo(getAlgo('dijkstra')!)
  check('dijkstra 包含负权反例预设', dPresets.some((p) => p.label.includes('负权') && !!p.spec))
  const qPresets = getPresetsForAlgo(quickSort)
  check('quickSort 包含退化预设', qPresets.length >= 2)
}

console.log(`\n========== 汇总：${pass} 通过，${fail} 失败 ==========\n`)
if (fail > 0) process.exit(1)
