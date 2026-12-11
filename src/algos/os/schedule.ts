import type { AlgoDef } from '../types'
import type { Tracer } from '../../core/tracer'
import { processSpec, type ProcInput } from '../inputSpecs'

/* ------------------------------ 公共模拟层 ------------------------------ */

const DEFAULT_PROCS: ProcInput[] = [
  { id: 'P1', arrive: 0, burst: 5, prio: 3 },
  { id: 'P2', arrive: 1, burst: 3, prio: 1 },
  { id: 'P3', arrive: 2, burst: 1, prio: 2 },
  { id: 'P4', arrive: 4, burst: 4, prio: 4 },
  { id: 'P5', arrive: 6, burst: 2, prio: 2 },
]

/** 一段连续占用：谁、从哪个时刻、到哪个时刻（不含） */
interface Seg {
  id: string
  from: number
  to: number
  /** 多级反馈队列专用：所属队列级别 */
  level?: number
}

interface QOp {
  t: number
  k: 'push' | 'pop'
  id: string
  /** 多级反馈队列专用：操作发生在哪一级队列 */
  level?: number
}

interface Sim {
  total: number
  segments: Seg[]
  startedAt: Map<string, number>
  finishedAt: Map<string, number>
  qops: QOp[]
}

function readInput(input: { custom?: Record<string, unknown> }): {
  procs: ProcInput[]
  quantum: number
} {
  // SDK / registerAlgo 入口可能绕过 inputSpec 直接传 custom：脏数据（非整数、burst=0、NaN）
  // 会算出 NaN 周转并在甘特图上画出非法坐标，这里先收敛再回退到内置示例
  const raw = input.custom?.procs
  const valid = Array.isArray(raw)
    ? (raw as ProcInput[]).filter(
        (p) =>
          !!p &&
          typeof p.id === 'string' &&
          Number.isInteger(p.arrive) &&
          p.arrive >= 0 &&
          Number.isInteger(p.burst) &&
          p.burst >= 1 &&
          Number.isInteger(p.prio) &&
          p.prio >= 1 &&
          p.prio <= 9,
      )
    : []
  // 重复 id 会让「已完成数 < 进程数」永远不成立，靠 guard 兜底后输出错误统计
  const seen = new Set<string>()
  const procs = valid.filter((p) => {
    if (seen.has(p.id)) return false
    seen.add(p.id)
    return true
  })
  const q = Number(input.custom?.quantum ?? 0)
  return {
    procs: procs.length ? procs : DEFAULT_PROCS.map((p) => ({ ...p })),
    quantum: Number.isInteger(q) && q >= 1 && q <= 8 ? q : 0,
  }
}

/** 非抢占模拟：choose 决定「已到达但未完成」里先跑谁 */
function simNonPreemptive(procs: ProcInput[], choose: (ready: ProcInput[]) => ProcInput): Sim {
  const done = new Set<string>()
  const startedAt = new Map<string, number>()
  const finishedAt = new Map<string, number>()
  const segments: Seg[] = []
  let t = 0
  let guard = 0

  while (done.size < procs.length && guard++ < 400) {
    const ready = procs.filter((p) => p.arrive <= t && !done.has(p.id))
    if (!ready.length) {
      const next = Math.min(...procs.filter((p) => !done.has(p.id)).map((p) => p.arrive))
      t = Math.max(t + 1, next)
      continue
    }
    const p = choose(ready)
    startedAt.set(p.id, t)
    segments.push({ id: p.id, from: t, to: t + p.burst })
    t += p.burst
    finishedAt.set(p.id, t)
    done.add(p.id)
  }
  return { total: t, segments, startedAt, finishedAt, qops: [] }
}

/** 时间片轮转：固定时间片 + FIFO 就绪队列 */
function simRoundRobin(procs: ProcInput[], q: number): Sim {
  const sorted = [...procs].sort((a, b) => a.arrive - b.arrive || a.id.localeCompare(b.id))
  const arrived = new Set<string>()
  const queue: string[] = []
  const left = new Map(procs.map((p) => [p.id, p.burst]))
  const startedAt = new Map<string, number>()
  const finishedAt = new Map<string, number>()
  const segments: Seg[] = []
  const qops: QOp[] = []
  let t = 0
  let guard = 0

  const enqueue = (upto: number) => {
    for (const p of sorted) {
      if (arrived.has(p.id) || p.arrive > upto) continue
      arrived.add(p.id)
      queue.push(p.id)
      qops.push({ t: Math.max(t, p.arrive), k: 'push', id: p.id })
    }
  }

  while (finishedAt.size < procs.length && guard++ < 400) {
    enqueue(t)
    if (!queue.length) {
      const next = sorted.find((p) => !arrived.has(p.id))
      if (!next) break
      t = Math.max(t + 1, next.arrive)
      continue
    }
    const id = queue.shift() as string
    qops.push({ t, k: 'pop', id })
    if (!startedAt.has(id)) startedAt.set(id, t)
    const run = Math.min(q, left.get(id) as number)
    segments.push({ id, from: t, to: t + run })
    t += run
    left.set(id, (left.get(id) as number) - run)
    if (left.get(id) === 0) finishedAt.set(id, t)
    enqueue(t)
    if ((left.get(id) as number) > 0) {
      queue.push(id)
      qops.push({ t, k: 'push', id })
    }
  }
  return { total: t, segments, startedAt, finishedAt, qops }
}

/** 多级反馈队列：levels 个队列，时间片逐级翻倍，用完即降级 */
function simMlfq(procs: ProcInput[], quanta: number[]): Sim {
  const sorted = [...procs].sort((a, b) => a.arrive - b.arrive || a.id.localeCompare(b.id))
  const levels = quanta.length
  const arrived = new Set<string>()
  const queues: string[][] = Array.from({ length: levels }, () => [])
  const left = new Map(procs.map((p) => [p.id, p.burst]))
  const startedAt = new Map<string, number>()
  const finishedAt = new Map<string, number>()
  const segments: Seg[] = []
  const qops: QOp[] = []
  let t = 0
  let guard = 0

  const enqueue = (upto: number) => {
    for (const p of sorted) {
      if (arrived.has(p.id) || p.arrive > upto) continue
      arrived.add(p.id)
      queues[0].push(p.id)
      qops.push({ t: Math.max(t, p.arrive), k: 'push', id: p.id, level: 0 })
    }
  }

  while (finishedAt.size < procs.length && guard++ < 400) {
    enqueue(t)
    const lv = queues.findIndex((qq) => qq.length > 0)
    if (lv < 0) {
      const next = sorted.find((p) => !arrived.has(p.id))
      if (!next) break
      t = Math.max(t + 1, next.arrive)
      continue
    }
    const id = queues[lv].shift() as string
    qops.push({ t, k: 'pop', id, level: lv })
    if (!startedAt.has(id)) startedAt.set(id, t)
    const run = Math.min(quanta[lv], left.get(id) as number)
    segments.push({ id, from: t, to: t + run, level: lv })
    t += run
    left.set(id, (left.get(id) as number) - run)
    if (left.get(id) === 0) finishedAt.set(id, t)
    enqueue(t)
    if ((left.get(id) as number) > 0) {
      const nl = Math.min(lv + 1, levels - 1)
      queues[nl].push(id)
      qops.push({ t, k: 'push', id, level: nl })
    }
  }
  return { total: t, segments, startedAt, finishedAt, qops }
}

/* ------------------------------ 动画回放层 ------------------------------ */

interface PlayOpts {
  /** 伪代码里可供停靠的行号（1 基）：取任务 / 运行一个时间片 / 进程完成 */
  lines: { pick: number; run: number; done: number; idle?: number }
  /** 是否额外显示就绪队列视图（RR = 单条 FIFO；MLFQ = 三级队列） */
  queue?: 'fifo' | 'levels'
  /** 色块内文字（MLFQ 用来标注当前级别） */
  barLabel?: (seg: Seg) => string
}

function playSim(t: Tracer, procs: ProcInput[], sim: Sim, opts: PlayOpts) {
  const g = t.gantt(
    'g',
    procs.map((p) => ({ id: p.id, label: p.id })),
    {
      label: '调度甘特图（横轴 = 时刻）',
      ticks: Math.max(1, sim.total),
      title: '每行一个进程；色块 = 该进程占用 CPU 的区间',
    },
  )
  const q =
    opts.queue === 'fifo'
      ? t.sq('ready', 'queue', { label: '就绪队列', title: '队首 ← 队尾' })
      : null
  // MLFQ 的教学重点是「三个独立队列 + 高优先级空了才调度低优先级」，
  // 用一条 FIFO 混排会把这条规则画反，所以这里用三行表格分别展示
  const LEVELS = 3
  const QCOLS = 8
  const qm =
    opts.queue === 'levels'
      ? t.matrix('ready', LEVELS, QCOLS, {
          label: '就绪队列（Q0 最高 → Q2 最低；高优先级队列全空才调度下一级）',
          rowLabels: ['Q0', 'Q1', 'Q2'],
          colLabels: Array.from({ length: QCOLS }, (_, i) => String(i + 1)),
          values: Array.from({ length: LEVELS }, () => Array.from({ length: QCOLS }, () => '')),
        })
      : null
  const qs: string[][] = Array.from({ length: LEVELS }, () => [])
  const syncQ = () => {
    if (!qm) return
    for (let r = 0; r < LEVELS; r++) {
      for (let c = 0; c < QCOLS; c++) {
        const v = qs[r][c]
        qm.cell(r, c, v ?? '', v ? 'ok' : undefined)
      }
    }
  }
  const m = t.matrix('stat', procs.length, 6, {
    label: '调度结果（周转 = 完成 − 到达；带权周转 = 周转 ÷ 运行）',
    rowLabels: procs.map((p) => p.id),
    colLabels: ['到达', '运行', '开始', '完成', '周转', '带权'],
    values: procs.map((p) => [p.arrive, p.burst, '—', '—', '—', '—']),
  })

  t.out(
    `进程表：${procs
      .map((p) => `${p.id}(到${p.arrive}/运${p.burst}/优${p.prio})`)
      .join(' ')}`,
  )

  // 队列操作按时刻顺序回放：同一时刻内的先后即模拟时的先后
  let opIdx = 0
  const flush = (upto: number) => {
    while (opIdx < sim.qops.length && sim.qops[opIdx].t <= upto) {
      const op = sim.qops[opIdx++]
      if (q) {
        if (op.k === 'push') q.push(op.id)
        else q.shift()
        continue
      }
      if (qm) {
        const lv = Math.max(0, Math.min(LEVELS - 1, op.level ?? 0))
        if (op.k === 'push') qs[lv].push(op.id)
        else qs[lv].shift()
        syncQ()
      }
    }
  }

  let prevEnd = 0
  for (const seg of sim.segments) {
    if (seg.from > prevEnd) {
      t.line(opts.lines.idle ?? opts.lines.pick)
      t.out(`t=${prevEnd}~${seg.from - 1}：CPU 空闲，没有就绪进程`)
      for (let x = prevEnd; x < seg.from; x++) g.cur(x + 1)
    }
    flush(seg.from)

    const p = procs.find((x) => x.id === seg.id) as ProcInput
    t.line(opts.lines.pick)
    t.out(`t=${seg.from}：调度 ${seg.id}（到达 ${p.arrive}，共需 ${p.burst}）`)
    g.row(seg.id, 'active')
    g.span(seg.id, seg.from, seg.to, opts.barLabel ? opts.barLabel(seg) : seg.id)

    for (let x = seg.from; x < seg.to; x++) {
      flush(x)
      t.line(opts.lines.run)
      t.cnt('时钟周期')
      g.cur(x + 1)
    }
    prevEnd = seg.to

    if (sim.finishedAt.get(seg.id) === seg.to) {
      t.line(opts.lines.done)
      const st = sim.startedAt.get(seg.id) ?? seg.from
      const tat = seg.to - p.arrive
      const i = procs.findIndex((x) => x.id === seg.id)
      m.cell(i, 2, st, 'ok')
      m.cell(i, 3, seg.to, 'ok')
      m.cell(i, 4, tat, 'ok')
      m.cell(i, 5, (tat / p.burst).toFixed(2), 'ok')
      t.out(`${seg.id} 完成于 t=${seg.to}：周转 ${tat}，带权 ${(tat / p.burst).toFixed(2)}`)
      g.row(seg.id, 'ok')
    } else {
      g.row(seg.id, 'visit')
    }
  }

  if (prevEnd < sim.total) {
    t.out(`t=${prevEnd}~${sim.total - 1}：CPU 空闲`)
    g.cur(sim.total)
  }

  const tatSum = procs.reduce((s, p) => s + ((sim.finishedAt.get(p.id) ?? 0) - p.arrive), 0)
  const wSum = procs.reduce(
    (s, p) => s + ((sim.finishedAt.get(p.id) ?? 0) - p.arrive) / p.burst,
    0,
  )
  t.out(
    `平均周转 ${(tatSum / procs.length).toFixed(2)}，平均带权周转 ${(wSum / procs.length).toFixed(
      2,
    )}（越小越好）`,
  )
}

/* ------------------------------- 先进先出 ------------------------------- */

const FCFS_CODE = [
  'void fcfs(Proc[] p, int n) {',
  '    sortByArrive(p);            // 按到达时间排队',
  '    int t = 0, done = 0;',
  '    while (done < n) {',
  '        int i = nextArrived(p, t);  // 队首已到达者',
  '        if (i < 0) { t++; continue; }',
  '        run(p[i], t);           // 非抢占：一次跑完',
  '        t += p[i].burst;',
  '        p[i].finish = t; done++;',
  '    }',
  '    printStats(p);',
  '}',
]

export const fcfs: AlgoDef = {
  id: 'fcfs',
  name: '先进先出调度（FCFS）',
  cat: 'os',
  blurb: '按到达先后排队，先来先服务。实现最简单，但一个长作业会把后面的短作业一起拖住（护航效应）。',
  code: FCFS_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: processSpec,
  notes: [
    {
      title: '护航效应（convoy effect）',
      body: '一个运行时间很长的作业排在队首时，后面所有短作业都要陪跑：平均等待时间被长作业拉高，CPU 与 I/O 设备也容易空转。这是 FCFS 最著名的缺点，也是 SJF 出现的动机。',
      exam: '408 常考「FCFS 有利于长作业、不利于短作业」「对 CPU 繁忙型有利、对 I/O 繁忙型不利」。',
    },
    {
      title: '为什么不能抢占',
      body: 'FCFS 是非抢占式的：一旦 CPU 分给某个进程，就让它一直跑到结束或主动阻塞。实现简单、调度开销小，但响应时间没有上界，不适合交互式系统。',
    },
  ],
  run(t, input) {
    const { procs } = readInput(input)
    // ready 是每轮 filter 出来的新数组，原地排序安全；比较器与 RR / MLFQ 保持一致
    const sim = simNonPreemptive(
      procs,
      (ready) => ready.sort((a, b) => a.arrive - b.arrive || a.id.localeCompare(b.id))[0],
    )
    playSim(t, procs, sim, { lines: { pick: 5, run: 7, done: 9 } })
  },
}

/* ------------------------------ 短进程优先 ------------------------------ */

const SJF_CODE = [
  'void sjf(Proc[] p, int n) {',
  '    int t = 0, done = 0;',
  '    while (done < n) {',
  '        int i = shortestArrived(p, t);  // 已到达中运行最短',
  '        if (i < 0) { t++; continue; }',
  '        run(p[i], t);           // 非抢占：一次跑完',
  '        t += p[i].burst;',
  '        p[i].finish = t; done++;',
  '    }',
  '    printStats(p);',
  '}',
]

export const sjf: AlgoDef = {
  id: 'sjf',
  name: '短进程优先调度（SJF）',
  cat: 'os',
  blurb: '每次从已到达的进程里挑运行时间最短的跑完。平均周转时间最小，但长进程可能被一直插队饿死。',
  code: SJF_CODE,
  complexity: { time: 'O(n²)', space: 'O(n)' },
  input: 'scale',
  inputSpec: processSpec,
  notes: [
    {
      title: '平均等待时间最小',
      body: '在所有非抢占调度里，SJF 的平均等待时间与平均周转时间最小：短作业先做，长作业的等待被压缩。可用交换论证证明——把相邻的短作业提前不会让任何人等待更久。',
    },
    {
      title: '饥饿与「运行时间从哪来」',
      body: '如果短作业源源不断到达，长作业可能永远轮不到 CPU（饥饿）。另外进程的运行时间只能预测，实际系统常用指数平均估计下一次 CPU 区间长度。',
    },
  ],
  run(t, input) {
    const { procs } = readInput(input)
    const sim = simNonPreemptive(procs, (ready) =>
      ready.reduce((a, b) => (b.burst < a.burst || (b.burst === a.burst && b.arrive < a.arrive) ? b : a)),
    )
    playSim(t, procs, sim, { lines: { pick: 4, run: 6, done: 8 } })
  },
}

/* ----------------------------- 静态优先级 ----------------------------- */

const PRIO_CODE = [
  'void priority(Proc[] p, int n) {',
  '    int t = 0, done = 0;',
  '    while (done < n) {',
  '        int i = highestArrived(p, t);  // 优先级数最小者',
  '        if (i < 0) { t++; continue; }',
  '        run(p[i], t);           // 静态优先级：非抢占',
  '        t += p[i].burst;',
  '        p[i].finish = t; done++;',
  '    }',
  '    printStats(p);',
  '}',
]

export const prioritySched: AlgoDef = {
  id: 'prio',
  name: '静态优先级调度',
  cat: 'os',
  blurb: '每次挑优先级最高（数字最小）的已到达进程，非抢占跑完。语义灵活，但低优先级进程可能长期饥饿。',
  code: PRIO_CODE,
  complexity: { time: 'O(n²)', space: 'O(n)' },
  input: 'scale',
  inputSpec: processSpec,
  notes: [
    {
      title: '静态优先级：谁的数字小谁先',
      body: '优先级用整数表示，数字越小优先级越高（408 教材惯例）。「静态」指进程整个生命周期内优先级不变，实现简单、开销小，但低优先级进程可能永远等不到 CPU。',
    },
    {
      title: '和 SJF 的关系',
      body: '如果把「优先级」定义为「预计运行时间的倒数」，静态优先级调度就退化成 SJF。区别只在语义：SJF 优化平均周转，优先级的来源可以是紧迫程度、用户等级或实时性要求。',
    },
  ],
  run(t, input) {
    const { procs } = readInput(input)
    const sim = simNonPreemptive(procs, (ready) =>
      ready.reduce((a, b) => (b.prio < a.prio || (b.prio === a.prio && b.arrive < a.arrive) ? b : a)),
    )
    playSim(t, procs, sim, { lines: { pick: 4, run: 6, done: 8 } })
  },
}

/* ------------------------------ 时间片轮转 ------------------------------ */

const RR_CODE = [
  'void rr(Proc[] p, int n, int q) {',
  '    Queue<Integer> ready = new ArrayDeque<>();',
  '    int t = 0, done = 0;',
  '    while (done < n) {',
  '        enqueueArrived(p, ready, t); // 新到达的进队尾',
  '        if (ready.isEmpty()) { t++; continue; }',
  '        int i = ready.poll();        // 取队首',
  '        int run = min(q, p[i].left);',
  '        runFor(p[i], t, run);        // 最多跑一个时间片',
  '        t += run; p[i].left -= run;',
  '        enqueueArrived(p, ready, t); // 期间到达的先进队',
  '        if (p[i].left > 0) ready.add(i); // 没跑完回队尾',
  '        else { p[i].finish = t; done++; }',
  '    }',
  '    printStats(p);',
  '}',
]

export const roundRobin: AlgoDef = {
  id: 'rr',
  name: '时间片轮转调度（RR）',
  cat: 'os',
  blurb: '每个进程最多连跑一个时间片，没跑完就回队尾。响应时间有上界，是分时系统的基础调度策略。',
  code: RR_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: processSpec,
  notes: [
    {
      title: '时间片 q 怎么选',
      body: 'q 太大退化成 FCFS：每个进程一次跑完，响应时间被拉长；q 太小则 CPU 大量时间花在上下文切换上。经验值是让 q 略大于一次典型交互的 CPU 区间（十几到几十毫秒）。',
      exam: '408 常问：时间片过大 / 过小分别带来什么问题；以及 RR 的平均周转时间一定比 SJF 长吗。',
    },
    {
      title: '公平性与响应时间上界',
      body: '就绪队列 FIFO + 固定时间片，保证 n 个进程里每个最多等 (n−1)·q 就轮到自己，因此 RR 天生适合分时系统。它不保证最短周转时间，但给出响应时间的上界。',
    },
  ],
  run(t, input) {
    const { procs, quantum } = readInput(input)
    const q = quantum || 2
    const sim = simRoundRobin(procs, q)
    t.out(`时间片 q = ${q}（输入首行写「q ${q}」可改）`)
    playSim(t, procs, sim, { lines: { pick: 7, run: 9, done: 13 }, queue: 'fifo' })
  },
}

/* --------------------------- 多级反馈队列 --------------------------- */

const MLFQ_CODE = [
  'void mlfq(Proc[] p, int n) {',
  '    int[] q = {1, 2, 4};         // 三级队列的时间片',
  '    Queue[] ready = new Queue[3];',
  '    int t = 0, done = 0;',
  '    while (done < n) {',
  '        arriveToQ0(p, ready, t); // 新进程进最高级',
  '        int lv = topNonEmpty(ready);',
  '        if (lv < 0) { t++; continue; }',
  '        int i = ready[lv].poll();',
  '        int run = min(q[lv], p[i].left);',
  '        runFor(p[i], t, run);',
  '        t += run; p[i].left -= run;',
  '        arriveToQ0(p, ready, t);',
  '        if (p[i].left > 0) ready[min(lv + 1, 2)].add(i); // 降级',
  '        else { p[i].finish = t; done++; }',
  '    }',
  '    printStats(p);',
  '}',
]

export const mlfq: AlgoDef = {
  id: 'mlfq',
  name: '多级反馈队列调度（MLFQ）',
  cat: 'os',
  blurb: '三级队列、时间片逐级翻倍：短作业在高级队列里很快跑完，长作业用完时间片就降级，兼顾响应与吞吐。',
  code: MLFQ_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: processSpec,
  notes: [
    {
      title: '三条核心规则',
      body: '新进程进入最高优先级队列（时间片最短）；用完整个时间片仍未结束就降一级（时间片翻倍）；只有高优先级队列为空时才调度低优先级队列。短作业在高优先级队列很快完成，长作业自动下沉。',
      exam: '408 常考的「多级反馈队列」三问：队列数与时间片设置、进程如何升降级、为什么它能兼顾响应时间与吞吐量。',
    },
    {
      title: '为什么叫「反馈」',
      body: '队列级别由进程的实际行为反馈决定：CPU 密集的进程不断用完时间片被降级，I/O 密集或交互进程频繁让出 CPU 而留在高级队列。这样无需预知运行时间，也能逼近 SJF 的效果。',
    },
  ],
  run(t, input) {
    const { procs, quantum } = readInput(input)
    const quanta = [1, 2, 4]
    const sim = simMlfq(procs, quanta)
    t.out(`固定三级时间片：Q0 = ${quanta[0]}，Q1 = ${quanta[1]}，Q2 = ${quanta[2]}`)
    if (quantum) t.out(`MLFQ 使用固定的 1 / 2 / 4，输入的时间片 q=${quantum} 对它不生效`)
    playSim(t, procs, sim, {
      lines: { pick: 9, run: 11, done: 15 },
      queue: 'levels',
      barLabel: (seg) => `${seg.id}·Q${seg.level ?? 0}`,
    })
  },
}
