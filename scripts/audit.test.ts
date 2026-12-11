/**
 * 全库审计：把「完整性 / 注释 / 可视化 / 代码行映射」变成可检查的断言
 * 运行：npx esbuild scripts/audit.test.ts --bundle --platform=node --format=esm --outfile=.tmp/a.mjs && node .tmp/a.mjs
 */
import { Tracer } from '../src/core/tracer'
import { ALGOS } from '../src/algos/index'
import { CATS } from '../src/algos/types'
import { SCENARIO, NO_SCALE } from '../src/algos/scenarios'
import { getPresetsForAlgo } from '../src/algos/presets'
import { runAlgoTrace } from '../src/core/runner'
import { buildTrace, filterTrace } from '../src/ui/trace'
import {
  UWDigraphSpec,
  BipartiteSpec,
  probesSpec,
  mazeSpec,
  hashSpec,
  kmpSpec,
  wordsSpec,
  processSpec,
  diskSpec,
} from '../src/algos/inputSpecs'

const CODE_MAX_WIDTH = 68 // 代码面板 520px / 11px 等宽 ≈ 68 字符容量，超过会被横向截断

interface Issue {
  algo: string
  kind: string
  detail: string
}
const issues: Issue[] = []
const warn = (algo: string, kind: string, detail: string) =>
  issues.push({ algo, kind, detail })

const ARR = [42, 17, 63, 8, 91, 25, 56, 33, 70, 12, 88, 5]

/* ---------------------------- 1. 逐项体检 ---------------------------- */

for (const a of ALGOS) {
  // 元信息完整
  if (!a.name || a.name.length < 2) warn(a.id, '元信息', 'name 缺失')
  if (!a.blurb || a.blurb.length < 8) warn(a.id, '元信息', `blurb 太短: "${a.blurb}"`)
  if (!a.code.length) warn(a.id, '元信息', 'code 为空')
  if (!a.complexity.time || !a.complexity.space)
    warn(a.id, '元信息', '复杂度缺失')
  if (!CATS.some((c) => c.id === a.cat)) warn(a.id, '分类', `未知分类 ${a.cat}`)
  if (!SCENARIO[a.id]) warn(a.id, '场景', '缺少真实场景锚点')

  // 考点批注
  if (!a.notes || a.notes.length < 2) warn(a.id, '注释', `考点仅 ${a.notes?.length ?? 0} 条`)
  for (const [i, n] of (a.notes ?? []).entries()) {
    if (n.body.length < 30) warn(a.id, '注释', `第 ${i + 1} 条考点正文过短`)
    if (!n.title) warn(a.id, '注释', `第 ${i + 1} 条考点缺标题`)
  }

  // 代码行宽度（会横向被截断）
  const tooWide = a.code
    .map((l, i) => ({ i: i + 1, w: l.length }))
    .filter((x) => x.w > CODE_MAX_WIDTH)
  if (tooWide.length)
    warn(
      a.id,
      '注释',
      `${tooWide.length} 行代码超过 ${CODE_MAX_WIDTH} 字符: ${tooWide
        .slice(0, 3)
        .map((x) => `L${x.i}(${x.w})`)
        .join(' ')}`,
    )

  // 必须有理论量级，供统计面板对照
  if (
    a.complexity.time !== '—' &&
    typeof a.theory !== 'function' &&
    !NO_SCALE.has(a.id)
  )
    warn(a.id, '统计', '缺少 theory(n)，统计面板无法画对照曲线')

  // 实跑：代码行映射 + 视图 + 事件
  const t = new Tracer()
  try {
    a.run(t, { arr: ARR.slice() })
  } catch (e) {
    warn(a.id, '运行', e instanceof Error ? e.message : String(e))
    continue
  }

  const lineEvs = t.events.filter((e) => e.k === 'line') as { n: number }[]
  if (lineEvs.length < 3) warn(a.id, '可视化', `代码行事件仅 ${lineEvs.length} 个（步骤太少）`)
  // 行号不只不能越界，也不能指向空行或孤立的右花括号——那都是映射错位的症状
  const isBlank = (ln: string) => {
    const t = ln.trim()
    return t === '' || t === '}' || t === '{' || t === '};'
  }
  const bad = lineEvs.filter((e) => e.n < 0 || e.n > a.code.length || isBlank(a.code[e.n - 1] ?? ''))
  if (bad.length)
    warn(
      a.id,
      '代码行映射',
      `${bad.length} 次 line() 越界或指向空行/花括号，例如第 ${bad[0].n} 行（内容：${(a.code[bad[0].n - 1] ?? '').trim().slice(0, 20) || '空'}）`,
    )

  if (t.specs.length === 0) warn(a.id, '可视化', '没有任何可视化视图，只有日志')

  // 日志里必须有讲解，不能只有代码行高亮
  const outs = t.events.filter((e) => e.k === 'out').length
  if (outs < 3) warn(a.id, '注释', `讲解日志仅 ${outs} 条`)

  // 变量快照：键数与值长要有节制（行尾内嵌空间有限），防止误埋整个数组
  for (const e of t.events) {
    if (e.k !== 'vars') continue
    const m = (e as { m: Record<string, string> }).m
    const keys = Object.keys(m)
    if (keys.length > 10) warn(a.id, '可视化', `vars 快照键数 ${keys.length} 超过 10：${keys.slice(0, 4).join(',')}`)
    for (const k of keys) {
      if (m[k].length > 40) {
        warn(a.id, '可视化', `vars[${k}] 值长 ${m[k].length} 超过 40（疑似埋了整个数组/对象）`)
        break // 同一条 vars 命中一次即跳到下一条事件
      }
    }
  }

  // 事件预算
  if (t.events.length > 120_000) warn(a.id, '性能', `事件数 ${t.events.length} 偏高`)
}

/* -------------------------- 2. 分类覆盖度体检 -------------------------- */

const byCat = new Map<string, number>()
for (const a of ALGOS) byCat.set(a.cat, (byCat.get(a.cat) ?? 0) + 1)
for (const c of CATS) {
  // custom 分类的算法是 App 里运行时注入的（用户代码），不在静态 ALGOS 里
  if (c.id === 'custom') continue
  if (!byCat.get(c.id)) warn(`分类:${c.id}`, '分类', `「${c.name}」下没有算法`)
}

// 分类归属抽查：这些 id 应该落在指定分类
const EXPECT_CAT: Record<string, string> = {
  quick: 'sort',
  merge: 'sort',
  heap: 'sort',
  countingSort: 'sort',
  radixSort: 'sort',
  binarySearch: 'search',
  hashChain: 'search',
  bracket: 'linear',
  reverseList: 'linear',
  inorder: 'tree',
  bst: 'tree',
  avl: 'tree',
  huffman: 'tree',
  unionfind: 'tree',
  dijkstra: 'graph',
  floyd: 'graph',
  dinic: 'graph',
  tarjan: 'graph',
  kmp: 'string',
  trie: 'string',
  monoStack: 'ds',
  segmentTree: 'ds',
  lowerBound: 'basic',
  fastPow: 'basic',
  knapsack: 'dp',
  lis: 'dp',
  nqueen: 'backtrack',
}
for (const [id, cat] of Object.entries(EXPECT_CAT)) {
  const a = ALGOS.find((x) => x.id === id)
  if (!a) {
    warn(id, '分类', '算法不存在（分类抽查表过期）')
    continue
  }
  if (a.cat !== cat) warn(id, '分类', `期望 ${cat}，实际 ${a.cat}`)
}

/* ------------------------- 2b. inputSpecs 解析器单测 ------------------------- */

// 防回归：专属输入区解析器的关键边界（同步纯函数，审计运行时顺带校验）
{
  const ok = (r: { ok: boolean }) => r.ok
  const f1 = UWDigraphSpec.parse('A B') // 带权图缺权重 → 拒绝（防幽灵边）
  failP0('带权图缺权重被拒绝', !ok(f1))
  const f2 = UWDigraphSpec.parse('') // 留空 → 内置示例（空 payload）
  failP0('留空回退内置示例', ok(f2) && Object.keys((f2 as { payload: Record<string, unknown> }).payload).length === 0)
  const f3 = UWDigraphSpec.parse('A B 3') // 正常带权边
  failP0('带权边正常解析', ok(f3))
  const f4 = BipartiteSpec.parse('L1 L2') // 同侧相连 → 拒绝
  failP0('二部图同侧边被拒绝', !ok(f4))
  const f5 = BipartiteSpec.parse('X R1') // 非 L/R 命名 → 拒绝
  failP0('二部图命名校验', !ok(f5))
  const f6 = probesSpec.parse('0 0\n200 200\n100 300') // 编号 P1/P2/P3（hint 与实现一致）
  const gotIds = (((f6 as { payload: { probes?: { id: string }[] } }).payload.probes) ?? []).map((p) => p.id)
  failP0(
    '探测点编号 P1/P2/P3',
    ok(f6) && JSON.stringify(gotIds) === JSON.stringify(['P1', 'P2', 'P3']),
    `got=${JSON.stringify(gotIds)}`,
  )
  const f7 = mazeSpec.parse('011\n01a\n000') // 非 0/1 字符 → 拒绝
  failP0('迷宫非 0/1 字符被拒绝', !f7.ok)
  const f8 = mazeSpec.parse('011\n011\n011\n011\n011\n011\n011\n011\n011\n011\n011\n011\n011\n011\n011\n011') // 超 15 行 → 拒绝
  failP0('迷宫尺寸上限被拒绝', !f8.ok)
  const f9 = hashSpec.parse('abc') // 短串 → 拒绝（stringHash 静默回退的根源）
  failP0('字符串哈希短串被拒绝', !f9.ok)
  const f10 = kmpSpec.parse('ababc') // 只有文本没有模式 → 拒绝
  failP0('KMP 缺模式串被拒绝', !f10.ok)
  const f11 = wordsSpec.parse('apple Apple1') // 非 a-z 词 → 拒绝
  failP0('Trie 词表非法字符被拒绝', !f11.ok)
  // 进程表 / 磁盘表：解析边界
  const p1 = processSpec.parse('q 2\n0 5 3\n1 3 1')
  failP0(
    '进程表解析（含时间片）',
    ok(p1) && (p1 as { payload: { quantum: number } }).payload.quantum === 2,
  )
  failP0('进程表 burst=0 被拒绝', !processSpec.parse('0 0').ok)
  failP0('进程表时间片超上限被拒绝', !processSpec.parse('q 9\n0 1').ok)
  const d1 = diskSpec.parse('53 R 98 183')
  failP0(
    '磁盘表首行方向后的磁道不丢失',
    ok(d1) &&
      (d1 as { payload: { tracks: number[] } }).payload.tracks.join(',') === '98,183',
  )
  failP0('磁盘表磁道越界被拒绝', !diskSpec.parse('53 R\n200').ok)
  failP0('磁盘表方向非法被拒绝', !diskSpec.parse('53 X\n10').ok)
}
function failP0(name: string, cond: boolean, extra = '') {
  if (!cond) warn('inputSpecs', '解析器', `${name} ${extra}—— 防回归断言失败`)
}

/* ------------------------- 2c. 调度类数值断言 ------------------------- */

/** 从事件流里累加寻道距离（svert 相邻顶点差） */
function seekTotal(def: (typeof ALGOS)[number], custom?: Record<string, unknown>): number {
  const t = new Tracer()
  def.run(t, { arr: [], custom })
  const vs = t.events.filter((e) => e.k === 'svert') as unknown as { track: number }[]
  let sum = 0
  for (let i = 1; i < vs.length; i++) sum += Math.abs(vs[i].track - vs[i - 1].track)
  return sum
}

{
  // 经典例题：head=53, dir=R, 请求 98 183 37 122 14 124 65 67
  const expectDisk: [string, number][] = [
    ['diskFcfs', 640],
    ['sstf', 236],
    ['scan', 331],
    ['cscan', 382],
    ['look', 299],
    ['clook', 322],
  ]
  for (const [id, want] of expectDisk) {
    const def = ALGOS.find((a) => a.id === id)
    if (!def) {
      warn(id, '数值回归', '算法不存在（期望值表过期）')
      continue
    }
    const got = seekTotal(def)
    if (got !== want) warn(id, '数值回归', `默认输入总寻道 ${got}，期望 ${want}`)
  }

  // 教材口径：另一侧没有请求时，SCAN 仍扫到端点、C-SCAN 仍回跳
  const oneSided = (id: string) => {
    const def = ALGOS.find((a) => a.id === id)
    return def ? seekTotal(def, { head: 10, dir: 'R', tracks: [50, 100] }) : -1
  }
  if (oneSided('scan') !== 189)
    warn('scan', '数值回归', `单侧请求应扫到 199（期望 189，实得 ${oneSided('scan')}）`)
  if (oneSided('cscan') !== 388)
    warn('cscan', '数值回归', `单侧请求应回跳到 0（期望 388，实得 ${oneSided('cscan')}）`)
}

{
  // 进程调度：默认 5 进程的甘特段顺序（教材调度顺序）
  const spans = (id: string) => {
    const def = ALGOS.find((a) => a.id === id)
    if (!def) return ''
    const t = new Tracer()
    def.run(t, { arr: [] })
    return (
      t.events.filter((e) => e.k === 'gspan') as unknown as {
        row: string
        from: number
        to: number
      }[]
    )
      .map((s) => `${s.row}[${s.from},${s.to})`)
      .join(' ')
  }
  const wantFcfs = 'P1[0,5) P2[5,8) P3[8,9) P4[9,13) P5[13,15)'
  const wantSjf = 'P1[0,5) P3[5,6) P5[6,8) P2[8,11) P4[11,15)'
  if (spans('fcfs') !== wantFcfs) warn('fcfs', '数值回归', `FCFS 甘特段：${spans('fcfs')}`)
  if (spans('sjf') !== wantSjf) warn('sjf', '数值回归', `SJF 甘特段：${spans('sjf')}`)
}

{
  // MLFQ：就绪队列必须是三行表格，且播放中真的往三行写入进程
  // （曾用一条 FIFO 混排，等于把「降级 / 高优先级先调度」画没了）
  const mlfq = ALGOS.find((a) => a.id === 'mlfq')
  if (!mlfq) warn('mlfq', '数值回归', '算法不存在（期望值表过期）')
  else {
    const t = new Tracer()
    mlfq.run(t, { arr: [] })
    const writes = t.events.filter((e) => e.k === 'cell' && e.v === 'ready') as unknown as {
      r: number
      val?: string | null
    }[]
    const filled = writes.filter((w) => typeof w.val === 'string' && (w.val as string).length > 0)
    const rows = [...new Set(filled.map((w) => w.r))].sort()
    if (filled.length < 5)
      warn('mlfq', '数值回归', `就绪队列表格只写入 ${filled.length} 次进程，期望至少 5 次`)
    if (rows.join(',') !== '0,1,2')
      warn('mlfq', '数值回归', `就绪队列应写入 Q0/Q1/Q2 三行，实际写入行 [${rows.join(',')}]`)
  }
}

/* ----------------------------- 3. 输出报告 ----------------------------- */

const ids = ALGOS.map((a) => a.id)
const dup = ids.filter((v, i) => ids.indexOf(v) !== i)
if (dup.length) warn('库', '唯一性', `重复 id: ${dup.join(', ')}`)

console.log(`\n共 ${ALGOS.length} 个算法，${CATS.length} 个分类\n`)
console.log('分类分布：')
for (const c of CATS) {
  const list = ALGOS.filter((a) => a.cat === c.id)
  console.log(`  ${c.name.padEnd(7, '　')} ${String(list.length).padStart(2)} 个  ${list.map((a) => a.name).join(' · ')}`)
}

/* —— 预设可运行性：预设是「一键演示」入口，点下去就报错等于功能失效 —— */
for (const def of ALGOS) {
  for (const p of getPresetsForAlgo(def)) {
    try {
      // arr 类预设的元素个数不得超过算法规模上限，否则会被 runAlgoTrace 静默截断，
      // 造成「舞台 n」与「输入面板当前有效」两个数字互相矛盾
      if (p.arr !== undefined && def.maxN !== undefined) {
        const given = p.arr.split(/\s+/).filter(Boolean).length
        if (given > def.maxN) {
          issues.push({
            algo: def.id,
            kind: '预设超出规模上限',
            detail: `${p.label}：${given} 个 > maxN ${def.maxN}，会被静默截断`,
          })
        }
      }
      const tr = runAlgoTrace({
        def,
        // 只有 mode==='custom' 时 input.ts 才会解析 customApplied（即 preset.arr），
        // 固定传 'random' 会让 p.arr 类预设实际跑随机数组，等于没测到
        mode: p.arr !== undefined ? 'custom' : 'random',
        n: 12,
        seed: 7,
        customApplied: p.arr ?? '',
        specText: p.spec ?? '',
        targetText: p.target ?? '',
      })
      if (tr.inputErr) {
        issues.push({ algo: def.id, kind: '预设输入无效', detail: `${p.label}：${tr.inputErr}` })
      } else if (tr.err) {
        issues.push({ algo: def.id, kind: '预设运行报错', detail: `${p.label}：${tr.err}` })
      }
    } catch (e) {
      issues.push({
        algo: def.id,
        kind: '预设运行抛出',
        detail: `${p.label}：${e instanceof Error ? e.message : String(e)}`,
      })
    }
  }
}

/* —— 执行日志投影：三档必须可区分，且 vars 行要能显示代码文本 —— */
for (const def of ALGOS) {
  try {
    const tr = runAlgoTrace({
      def,
      mode: 'random',
      n: 12,
      seed: 7,
      customApplied: '',
      specText: '',
    })
    const isCustom = def.id === 'custom'
    const all = buildTrace(tr.events, def.code, isCustom)
    const l1 = filterTrace(all, 1).length
    const l2 = filterTrace(all, 2).length
    const l3 = filterTrace(all, 3).length
    if (l1 > 0 && l1 === l2 && l2 === l3) {
      issues.push({ algo: def.id, kind: '日志三档无区分', detail: `L1 = L2 = L3 = ${l1}` })
    }
    const blank = all.filter((r) => r.kind === 'vars' && !r.text.trim()).length
    if (blank > 0) {
      issues.push({ algo: def.id, kind: '日志代码行为空', detail: `${blank} 条 vars 行缺少代码文本` })
    }
  } catch (e) {
    issues.push({
      algo: def.id,
      kind: '日志投影抛出',
      detail: e instanceof Error ? e.message : String(e),
    })
  }
}

if (issues.length === 0) {
  console.log('\n审计通过，没有发现问题\n')
  process.exit(0)
}

const grouped = new Map<string, Issue[]>()
for (const i of issues) {
  const arr = grouped.get(i.kind) ?? []
  arr.push(i)
  grouped.set(i.kind, arr)
}
console.log(`\n发现 ${issues.length} 个问题：`)
for (const [kind, list] of grouped) {
  console.log(`\n[${kind}] ${list.length} 项`)
  for (const i of list.slice(0, 12)) console.log(`  ${i.algo.padEnd(16)} ${i.detail}`)
  if (list.length > 12) console.log(`  … 另有 ${list.length - 12} 项`)
}
console.log('')
