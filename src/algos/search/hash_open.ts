import type { AlgoDef } from '../types'
import type { ArrayH } from '../../core/tracer'

/** 默认表长：11 是 4k+3 形的质数，±i² 能覆盖全部槽位（教材标准配置） */
const DEFAULT_M = 11

const CODE = [
  'void insert(int k) {',
  '    int h0 = k % M, i = 0;',
  '    while (true) {',
  '        int pos = (h0 + d(i)) % M;      // 线性：d(i)=i；平方：d(i)=±i²',
  '        probed++;',
  '        if (table[pos] == EMPTY) {',
  '            table[pos] = k;             // 探到空位就落座',
  '            break;',
  '        }',
  '        if (table[pos] == k) break;     // 已存在，不重复插入',
  '        i++;',
  '    }',
  '}',
  'boolean search(int k) {',
  '    int h0 = k % M;',
  '    for (int i = 0; i < M; i++) {',
  '        int pos = (h0 + d(i)) % M;',
  '        if (table[pos] == EMPTY) return false;   // 探到空位 → 查找失败',
  '        if (table[pos] == k) return true;        // 命中',
  '    }',
  '    return false;',
  '}',
]

type Cell = number | null
type Mode = 'lin' | 'quad'

/** 平方探测偏移序列：0, +1², −1², +2², −2², …（正负交替） */
/** 试除判素：M ≤ 19，足够快 */
const isPrime = (n: number): boolean => {
  if (n < 2) return false
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false
  return true
}

const quadOff = (i: number) => {
  if (i === 0) return 0
  const j = Math.ceil(i / 2)
  return i % 2 === 1 ? j * j : -(j * j)
}

const mod = (x: number, m: number) => ((x % m) + m) % m

/** 连续占用段（环形：首尾相接的槽算同一片），只用于聚集现象的讲解 */
const longestRun = (tbl: Cell[], M: number) => {
  const gap = tbl.findIndex((v) => v === null)
  if (gap < 0) return { len: M, from: 0, to: M - 1 }
  let best = 0
  let cur = 0
  let bestEnd = gap
  for (let s = 0; s < M; s++) {
    const i = (gap + s) % M
    if (tbl[i] !== null) {
      cur++
      if (cur > best) {
        best = cur
        bestEnd = i
      }
    } else cur = 0
  }
  return { len: best, from: mod(bestEnd - best + 1, M), to: bestEnd }
}

export const openAddressHash: AlgoDef = {
  id: 'hashOpen',
  name: '散列表（开放定址法）',
  cat: 'search',
  blurb: '同一组关键字、同一张表长，左右并排看线性探测与平方探测：谁把元素挤成一串，一眼可见。',
  code: CODE,
  complexity: { time: 'O(1) 平均 / O(n) 最坏（α→1 时退化）', space: 'O(M)' },
  // 对照曲线：n 个关键字的总探测次数 ≈ n·(1 + α/2)，α = n/M（M = 11）
  theory: (n) => Math.round(n * (1 + n / 22)),
  input: 'array',
  noCompare: true,
  maxN: 12,
  // 表长与关键字一起给：只给表长会让「输入面板只剩一个 M 输入框」，
  // 原本的数组模式/自定义数组控件被 inputSpec 分支整个挡住（审计实锤）
  inputSpec: {
    kind: 'table',
    hint: '第一行填表长 M（7~19，教材要求 M 为 4k+3 形质数，如 7 / 11 / 19）；第二行起填关键字（空格或逗号分隔，最多 10 个，自动取模去重）。留空使用内置示例。',
    placeholder: '11\n14 27 40 53 5 18 31 66 79 92',
    parse: (text) => {
      const lines = text.trim().split('\n').filter((l) => l.trim())
      if (!lines.length) return { ok: true, payload: {} }
      const m = Number(lines[0].trim().split(/[\s,]+/)[0])
      if (!Number.isInteger(m) || m < 7 || m > 19)
        return { ok: false, err: '第一行表长 M 必须是 7~19 的整数' }
      const rawKeys = lines.slice(1).join(' ').split(/[\s,]+/).filter(Boolean)
      if (!rawKeys.length) return { ok: false, err: '第二行起至少要有 1 个关键字（要恢复内置示例请清空全部输入）' }
      const nums = rawKeys.map(Number)
      if (nums.some((x) => !Number.isFinite(x))) return { ok: false, err: '关键字里混入了非数字' }
      const uniq: number[] = []
      for (const k of nums.map((x) => Math.abs(Math.trunc(x)) % 100)) if (!uniq.includes(k)) uniq.push(k)
      if (uniq.length > 10) return { ok: false, err: '关键字最多 10 个（再多装填因子过高，演示反而失真）' }
      return { ok: true, payload: { m, keys: uniq } }
    },
  },
  notes: [
    {
      title: '线性探测的 ASL 公式（408 常考）',
      body: '装填因子 α = n / M。线性探测：ASL成功 ≈ ½(1 + 1/(1−α))，ASL失败 ≈ ½(1 + 1/(1−α)²)。α 从 0.5 涨到 0.9，ASL成功从 1.5 涨到 5.5，失败更是从 2.5 涨到 50 —— 所以 α 一般控制在 0.75 以下。',
      exam: '考场解法：逐个关键字数出「比较次数」（从 h0 起第一次探测算 1 次），求和除以 n → ASL成功；对每个 h = 0…M−1 数出「探测到空位为止的次数」（空位那一次也算），求和除以 M → ASL失败。',
    },
    {
      title: '平方探测为什么能减轻聚集，却可能覆盖不到全表',
      body: '平方探测的 d(i) = 0, +1², −1², +2², −2²…，把同一 h0 的关键字快速甩开，避免线性探测那种「连成一片」的一次聚集。但 ±i² mod M 只走遍一部分槽位：只有 M 是 4k+3 形的质数（如 7、11、19）时才能探测到全部 M 个槽；反例 M = 13（≡1 mod 4）只能覆盖 (M+1)/2 = 7 个槽，探测序列会提前循环、剩下的空槽永远探不到。',
      exam: '判断题高频：「平方探测法一定能找到表中所有空位」是错的，缺了「表长为 4k+3 的质数」这一前提。本演示默认 M = 11 正是为了覆盖全表；把表长改成 13 就会看到探测序列提前循环。',
    },
    {
      title: '删除为什么必须用「墓碑」',
      body: '开放定址法的查找靠「探到空位就判定不存在」。若把 5 直接置空，而 5 后面还挡着同一探测链上的 8，查找 8 时会先撞到这个假空位而误判失败 → 探测链被切断。所以删除只做标记（墓碑 / DELETED）：查找时把墓碑当作「占用但不等」继续往下探，插入时可以复用墓碑。',
      exam: '墓碑越积越多会让 ASL 悄悄变大，实际实现要定期「重散列」；这也是开放定址法不如链地址法好删除的原因。',
    },
    {
      title: '一次聚集 vs 二次聚集',
      body: '线性探测：不同 h0 的关键字也会互相抢位，形成连续占用块（一次聚集），块越长抢位越凶。平方探测消除了这种跨 h0 的干扰，但 h0 相同的关键字仍走完全相同的探测序列，这叫二次聚集 —— 所以平方探测只是「减轻」而非「消除」聚集。',
    },
  ],
  run(t, input) {
    /* ---------------- 输入整理：关键字去重取前 10，表长优先取用户输入 ---------------- */
    const customKeys = input.custom?.keys as number[] | undefined
    const src = (customKeys?.length ? customKeys : (input.arr ?? []))
      .map((x) => Number(x))
      .filter((x) => Number.isFinite(x))
      // 槽号必须是整数：小数 / 负数先取整再取模，否则 (h + i) % M 会算出 6.700000000000003 这种槽号
      .map((x) => Math.abs(Math.trunc(x)) % 100)
    const keys: number[] = []
    for (const v of src) {
      if (!keys.includes(v)) keys.push(v)
      if (keys.length >= 10) break
    }
    const argM = input.custom?.m as number | undefined
    const M = Number.isFinite(argM) ? Math.max(5, Math.min(19, Math.round(argM as number))) : DEFAULT_M
    const dropped: number[] = []
    // 开放定址法要求 α < 1：挤不进的关键字直接摘掉，否则探测会永远找不到空位
    while (keys.length >= M) dropped.push(keys.pop() as number)

    t.out(`开放定址散列表 · 表长 M = ${M} · 待插入 ${keys.length} 个关键字（左右两表同一组关键字）`)
    if (!keys.length) {
      t.out('没有可用的关键字（输入为空或表长过小），无法演示')
      return
    }
    if (dropped.length) t.out(`注意：α 必须 < 1，关键字 ${dropped.join('、')} 超出容量被舍去（请加大表长 M）`)

    const n = keys.length
    const alpha = n / M

    /* --------------------------------- 视图 --------------------------------- */
    const linT: Cell[] = Array(M).fill(null)
    const quadT: Cell[] = Array(M).fill(null)
    const linV = t.array('lin', Array(M).fill(null), {
      label: `线性探测 h_i = (h + i) % ${M}（槽号 0…${M - 1}）`,
      showIndex: true,
      max: 99,
    })
    const quadV = t.array('quad', Array(M).fill(null), {
      label: `平方探测 h_i = (h ± i²) % ${M}（正负交替）`,
      showIndex: true,
      max: 99,
    })
    const keyV = t.array('keys', keys, {
      label: '待插入关键字序列（指针 = 正在插入的那个）',
      showIndex: true,
      max: 99,
    })
    t.out(`装填因子 α = n/M = ${n}/${M} ≈ ${alpha.toFixed(2)}；空位在数组视图里显示为空白矮条`)

    const linCost: number[] = []
    const quadCost: number[] = []
    const linPos: number[] = []
    const quadFall: number[] = []

    /* ------------------------------ 一次插入 ------------------------------ */
    const insertKey = (mode: Mode, k: number, h0: number, view: ArrayH, tbl: Cell[]) => {
      const nm = mode === 'lin' ? '线性' : '平方'
      view.unhi()
      view.ptr('探测', null)
      t.line(2) // h0 / i 初始化
      t.vars({ 表: nm, key: k, h0, i: 0 })
      let cost = 0
      let placed = -1
      let fell = false
      let cycled = false
      const seen = new Set<number>()
      // 最多走 M 步（一个完整周期）：±i² 在 M ≠ 4k+3 时只覆盖部分槽，
      // 遇到重复槽位不能立刻 break（那样只是提前退出，日志会与 quadCover 自相矛盾），
      // 要把 M 步走完、确认序列循环后才判定「无空位」。
      for (let i = 0; i < M; i++) {
        const pos = mod(h0 + (mode === 'lin' ? i : quadOff(i)), M)
        if (seen.has(pos)) {
          // 只报「开始循环」，不抢报覆盖数——后面还有未走过的新槽，
          // 真实覆盖数要等 M 步走完（seen.size 才是最终值，首次重复时只走了约 (M+1)/2）
          if (!cycled) t.out(`  ${nm}：探测序列在槽 ${pos} 处开始循环，走完剩余步数再统计实际覆盖`)
          cycled = true
          cost++ // 重复槽同样花了一次探测：失败查找的 ASL 按真实探测次数计
          continue
        }
        seen.add(pos)
        cost++
        t.line(4)
        t.vars({ 表: nm, i, pos })
        t.line(5)
        t.cnt('探测')
        t.cnt(mode === 'lin' ? '线性探测' : '平方探测')
        view.ptr('探测', pos)
        const cur = tbl[pos] ?? null
        if (cur === null) {
          t.line(6)
          t.vars({ 表: nm, i, pos, 槽: '空位' })
          view.hi(pos, 'ok')
          t.out(`  ${nm} 第 ${cost} 次探测 → 槽 ${pos} 是空位，落座（该关键字共探测 ${cost} 次）`)
          t.line(7)
          tbl[pos] = k
          view.set(pos, k)
          t.line(8)
          view.unhi()
          view.hi(pos, 'active')
          view.ptr('探测', null)
          placed = pos
          break
        }
        t.line(10)
        if (cur === k) {
          view.hi(pos, 'ok')
          t.out(`  ${nm}：槽 ${pos} 里已经是 ${k}，重复关键字，跳过`)
          placed = pos
          break
        }
        t.line(11)
        view.hi(pos, 'cmp')
        t.vars({ 表: nm, i, pos, 冲突: cur })
        t.out(`  ${nm} 第 ${cost} 次探测 → 槽 ${pos} 被 ${cur} 占着，冲突，继续探`)
      }
      if (placed < 0) {
        // 完整周期走完仍无空位：M 不满足 4k+3，±i² 覆盖不到剩余的槽 → 兜底放进最近空槽
        let p = mod(h0 + 1, M)
        for (let s = 0; s < M; s++) {
          if (tbl[p] === null) break
          p = mod(p + 1, M)
        }
        if (cycled) t.out(`  ${nm}：±i² 在 M = ${M} 下只覆盖 ${seen.size}/${M} 个槽，序列提前循环后仍未找到空位`)
        else t.out(`  ${nm}：走满 ${M} 步完整探测序列（覆盖 ${seen.size}/${M} 个槽）仍未找到空位`)
        if (tbl[p] === null) {
          t.out(`  ${nm}：兜底放进最近的空槽 ${p}（真实考题请取 M = 4k+3 的质数，如 11、19）`)
          tbl[p] = k
          view.set(p, k)
          view.unhi()
          view.hi(p, 'swap')
          view.ptr('探测', null)
          placed = p
          fell = true
        } else {
          t.out(`  ${nm}：整张表已满，${k} 无法插入（α 必须 < 1）`)
        }
      }
      return { cost, placed, fell }
    }

    /* ------------------------------ 主循环 ------------------------------ */
    for (let ki = 0; ki < n; ki++) {
      const k = keys[ki]
      const h0 = k % M
      keyV.hi(ki, 'active')
      keyV.ptr('当前', ki)
      t.out(`── 第 ${ki + 1}/${n} 个关键字 ${k}：h0 = ${k} % ${M} = ${h0}`)
      const a = insertKey('lin', k, h0, linV, linT)
      linCost.push(a.cost)
      linPos.push(a.placed)
      const b = insertKey('quad', k, h0, quadV, quadT)
      quadCost.push(b.cost)
      if (b.fell) quadFall.push(k)
      keyV.hi(ki, 'ok')
      t.out(`  本轮对比：线性探测 ${a.cost} 次 → 槽 ${a.placed}；平方探测 ${b.cost} 次 → 槽 ${b.placed}`)
    }
    keyV.ptr('当前', null)
    keyV.unhi()

    /* ---------------------------- ASL 实测计算 ---------------------------- */
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
    // 失败查找：从 h 出发沿该表的探测序列最多走 M 步，数到「空位」为止（空位那一次也算一次探测）
    const failProbe = (h: number, tbl: Cell[], mode: Mode) => {
      const seen = new Set<number>()
      let c = 0
      for (let i = 0; i < M; i++) {
        const pos = mod(h + (mode === 'lin' ? i : quadOff(i)), M)
        if (seen.has(pos)) continue // 序列已循环，重复槽不再计次；走满 M 步后判定失败
        seen.add(pos)
        c++
        if (tbl[pos] === null) return c
      }
      return c
    }
    const linF = Array.from({ length: M }, (_, h) => failProbe(h, linT, 'lin'))
    const quadF = Array.from({ length: M }, (_, h) => failProbe(h, quadT, 'quad'))
    const quadCover = new Set(Array.from({ length: M }, (_, i) => mod(quadOff(i), M))).size

    const linSuccSum = sum(linCost)
    const quadSuccSum = sum(quadCost)
    const linSuccAsl = linSuccSum / n
    const quadSuccAsl = quadSuccSum / n
    const linFailAsl = sum(linF) / M
    const quadFailAsl = sum(quadF) / M

    /* ---------------------------- 结尾：可手算结论 ---------------------------- */
    t.out(`════════ 结论（可照着手算核对） ════════`)
    t.out(`n = ${n}，M = ${M}，α = ${n}/${M} ≈ ${alpha.toFixed(3)}`)
    t.out(`线性探测 · 各关键字探测次数：${linCost.join(' + ')} = ${linSuccSum}`)
    t.out(`线性探测 · ASL成功 = ${linSuccSum}/${n} = ${linSuccAsl.toFixed(2)}`)
    t.out(`线性探测 · 各 h 的失败探测次数：${linF.join(' + ')} = ${sum(linF)}`)
    t.out(`线性探测 · ASL失败 = ${sum(linF)}/${M} = ${linFailAsl.toFixed(2)}`)
    t.out(`平方探测 · 各关键字探测次数：${quadCost.join(' + ')} = ${quadSuccSum}`)
    t.out(`平方探测 · ASL成功 = ${quadSuccSum}/${n} = ${quadSuccAsl.toFixed(2)}`)
    t.out(`平方探测 · 各 h 的失败探测次数：${quadF.join(' + ')} = ${sum(quadF)}`)
    t.out(`平方探测 · ASL失败 = ${sum(quadF)}/${M} = ${quadFailAsl.toFixed(2)}`)

    const linRun = longestRun(linT, M)
    const quadRun = longestRun(quadT, M)
    const span = (r: { from: number; to: number }) =>
      r.from <= r.to ? `槽 ${r.from}…${r.to}` : `槽 ${r.from}…${M - 1} + 槽 0…${r.to}（首尾相接）`
    const runCmp =
      linRun.len > quadRun.len
        ? '平方探测把这一片拆短了'
        : linRun.len === quadRun.len
          ? '本例两者聚集程度相当'
          : '本例平方表反而更挤（h0 相同的关键字仍走同一条序列 = 二次聚集）'
    t.out(`聚集对比：线性表最长连续占用段 ${span(linRun)}，共 ${linRun.len} 个槽连成一片；平方表最长 ${quadRun.len} 个 —— ${runCmp}`)
    if (alpha > 0.85)
      t.out(`（α = ${alpha.toFixed(2)} 已接近 1，两张表都几乎填满，连续占用段自然都长；真正拉开差距的是探测次数，见上面 ASL 两行）`)
    if (linRun.len >= 3) {
      // 找一个 h0 落在聚集区内、却被挤到区外的关键字：这就是「一次聚集」的直接受害者
      let victim = -1
      for (let i = 0; i < n; i++) {
        const h = keys[i] % M
        const inRun = linRun.from <= linRun.to ? h >= linRun.from && h <= linRun.to : h >= linRun.from || h <= linRun.to
        if (inRun && linCost[i] > 1 && (victim < 0 || linCost[i] > linCost[victim])) victim = i
      }
      if (victim >= 0 && linCost[victim] >= 3)
        t.out(
          `一次聚集实证：h = ${keys[victim] % M} 这一带已被 ${linRun.len} 个槽连成一片，关键字 ${keys[victim]} 只能绕着整片区域往后挤，探测 ${linCost[victim]} 次才落到槽 ${linPos[victim]}`,
        )
      else
        t.out(
          `一次聚集实证：${span(linRun)} 这 ${linRun.len} 个槽连成一片，落在区内的 h 只能一路往后挤；聚集最贵的地方是失败查找 —— 从区内任一 h 出发都要探到空位才停，ASL失败 = ${linFailAsl.toFixed(2)}`,
        )
    }
    if (quadFall.length)
      t.out(
        `平方探测的代价：M = ${M} 时 ±i² 只覆盖 ${quadCover}/${M} 个槽，关键字 ${quadFall.join('、')} 的探测序列提前循环，只能兜底放位（M 取 4k+3 的质数如 11、19 才覆盖全表）`,
      )
    else if (quadCover === M)
      // 「4k+3 形质数」是数学结论，不能反着从 quadCover === M 推回去：
      // M = 14 时 ±i² 同样覆盖全部 14 槽，但它是偶合数
      t.out(
        M % 4 === 3 && isPrime(M)
          ? `平方探测：M = ${M} 是 4k+3 形的质数，±i² 覆盖全部 ${M} 个槽，所有关键字都按标准序列落位`
          : `平方探测：M = ${M}（非 4k+3 形质数）时本例 ±i² 恰好覆盖全部 ${M} 个槽；这不是数学保证，换一组关键字就可能提前循环`,
      )
    else
      t.out(`平方探测：M = ${M} 时 ±i² 覆盖 ${quadCover}/${M} 个槽，本例恰好都按标准序列落位（关键字再挤一点就可能提前循环）`)

    // 二次聚集：h0 相同的关键字在平方探测里仍走同一条序列
    const groups = new Map<number, number[]>()
    for (const k of keys) {
      const h = k % M
      groups.set(h, [...(groups.get(h) ?? []), k])
    }
    const shared = [...groups.entries()].filter(([, ks]) => ks.length > 1).sort((a, b) => b[1].length - a[1].length)[0]
    if (shared)
      t.out(
        `二次聚集：h0 = ${shared[0]} 上挤了 ${shared[1].length} 个关键字（${shared[1].join('、')}），它们在平方表里仍走同一条 0, +1², −1²… 序列互相顶位，只是把「抢整片区域」缩小成「抢同一条链」`,
      )
    else t.out(`本例没有两个关键字落在同一 h0，平方表的二次聚集没有机会出现（换成同余的关键字即可看到）`)

    const fSucc = 0.5 * (1 + 1 / (1 - alpha))
    const fFail = 0.5 * (1 + 1 / (1 - alpha) ** 2)
    const cmpTxt = (real: number, theory: number) =>
      real > theory + 0.05 ? '实测偏大' : real < theory - 0.05 ? '实测偏小' : '与公式吻合'
    t.out(
      `教材近似式（M 越大、关键字越随机才越准）：线性 ASL成功 ≈ ½(1+1/(1−α)) = ${fSucc.toFixed(2)}，ASL失败 ≈ ½(1+1/(1−α)²) = ${fFail.toFixed(2)}`,
    )
    t.out(
      `本表演示实测：ASL成功 ${linSuccAsl.toFixed(2)}（${cmpTxt(linSuccAsl, fSucc)}），ASL失败 ${linFailAsl.toFixed(2)}（${cmpTxt(linFailAsl, fFail)}）—— 小表 + 具体关键字分布会明显偏离期望值`,
    )

    const dSucc = quadSuccAsl - linSuccAsl
    if (Math.abs(dSucc) < 0.005) {
      t.out(`本例两表 ASL成功 恰好相同（都是 ${linSuccAsl.toFixed(2)}）：冲突既少又对称，两种探测都没被迫多走一步`)
      if (Math.abs(linFailAsl - quadFailAsl) > 0.005)
        t.out(`但 ASL失败 仍有差别：线性 ${linFailAsl.toFixed(2)} vs 平方 ${quadFailAsl.toFixed(2)} —— 失败要一路走到空位，聚集区越长越吃亏`)
      else t.out(`ASL失败 也相同（都是 ${linFailAsl.toFixed(2)}）：本例的冲突结构对两种探测完全等价`)
    } else if (dSucc < 0) {
      t.out(
        `本例 ASL成功：平方 ${quadSuccAsl.toFixed(2)} < 线性 ${linSuccAsl.toFixed(2)} —— 平方探测把挤成一串的元素打散了，这正是它抑制一次聚集的收益`,
      )
    } else {
      t.out(
        `本例 ASL成功：线性 ${linSuccAsl.toFixed(2)} < 平方 ${quadSuccAsl.toFixed(2)} —— 本例冲突太少，平方探测的跳跃反而多绕了路；让几个关键字同余（相差 M 的倍数）就能看到它扳回来`,
      )
    }

    // 收尾：清掉最后一次探测的 cmp，两表只保留「落位 = ok」的终态
    linV.unhi()
    quadV.unhi()
    for (let i = 0; i < M; i++) {
      if (linT[i] !== null) linV.hi(i, 'ok')
      if (quadT[i] !== null) quadV.hi(i, 'ok')
    }

    t.quiz({
      q: '同一组关键字、同一表长下，平方探测相比线性探测最主要的优势是什么？',
      options: [
        '减轻一次聚集：元素不再连成一片互相抢位',
        '完全不产生冲突，ASL 恒为 1',
        '可以随意删除元素而不需要墓碑',
      ],
      answer: 0,
      hint: '平方探测消除了跨 h0 的连锁抢占，但 h0 相同的关键字仍走同一条探测序列（二次聚集），也无法省掉墓碑。',
    })
  },
}
