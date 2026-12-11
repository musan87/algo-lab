import type { AlgoDef } from '../types'
import type { Tracer } from '../../core/tracer'
import { diskSpec, type DiskInput } from '../inputSpecs'

const MAX_TRACK = 199

/** 轨迹顶点：起点 / 服务到的磁道 / 折返点 / 回跳点 */
interface Vert {
  track: number
  label?: string
  turn?: boolean
  jump?: boolean
}

const DEFAULT: DiskInput = {
  head: 53,
  dir: 'R',
  tracks: [98, 183, 37, 122, 14, 124, 65, 67],
}

function readDisk(input: { custom?: Record<string, unknown> }): DiskInput {
  // SDK / registerAlgo 入口可能绕过 inputSpec 直接传 custom，这里再做一次边界收敛
  const rawHead = Number(input.custom?.head)
  const head =
    Number.isInteger(rawHead) && rawHead >= 0 && rawHead <= MAX_TRACK ? rawHead : DEFAULT.head
  const dir = input.custom?.dir === 'L' ? 'L' : 'R'
  const raw = input.custom?.tracks
  const tracks = Array.isArray(raw)
    ? raw.filter((t): t is number => Number.isInteger(t as number) && (t as number) >= 0 && (t as number) <= MAX_TRACK)
    : []
  return { head, dir, tracks: tracks.length ? tracks : [...DEFAULT.tracks] }
}

/* ------------------------------ 模拟层 ------------------------------ */

function simFcfs(d: DiskInput): Vert[] {
  return [{ track: d.head, label: '起点' }, ...d.tracks.map((t) => ({ track: t }))]
}

function simSstf(d: DiskInput): Vert[] {
  const rest = [...d.tracks]
  const verts: Vert[] = [{ track: d.head, label: '起点' }]
  let pos = d.head
  while (rest.length) {
    let k = 0
    for (let i = 1; i < rest.length; i++) {
      const a = Math.abs(rest[i] - pos)
      const b = Math.abs(rest[k] - pos)
      if (a < b || (a === b && rest[i] < rest[k])) k = i
    }
    pos = rest[k]
    verts.push({ track: pos })
    rest.splice(k, 1)
  }
  return verts
}

/** SCAN / LOOK：先扫 dir 方向，再折返扫另一侧；toEnd=true 时补端点空程 */
function simSweep(d: DiskInput, toEnd: boolean): Vert[] {
  const up = d.tracks.filter((t) => t >= d.head).sort((a, b) => a - b)
  const down = d.tracks.filter((t) => t < d.head).sort((a, b) => b - a)
  const first = d.dir === 'R' ? up : down
  const second = d.dir === 'R' ? down : up
  const verts: Vert[] = [{ track: d.head, label: '起点' }]
  for (const t of first) verts.push({ track: t })
  if (toEnd) {
    // 教材口径：SCAN 一定会扫到端点（即使另一侧已无请求），这段空程计入总寻道
    const end = d.dir === 'R' ? MAX_TRACK : 0
    if (verts[verts.length - 1].track !== end) verts.push({ track: end, label: '折返', turn: true })
  }
  for (const t of second) verts.push({ track: t })
  return verts
}

/** C-SCAN / C-LOOK：单向扫完回跳，另一侧从回跳点同向继续 */
function simCircular(d: DiskInput, toEnd: boolean): Vert[] {
  const up = d.tracks.filter((t) => t >= d.head).sort((a, b) => a - b)
  const down = d.tracks.filter((t) => t < d.head).sort((a, b) => b - a)
  const first = d.dir === 'R' ? up : down
  // 回跳后同向服务：dir=R 时左侧从 0 侧升序，dir=L 时右侧从 199 侧降序
  const back = d.dir === 'R' ? [...down].reverse() : [...up].reverse()
  const verts: Vert[] = [{ track: d.head, label: '起点' }]
  for (const t of first) verts.push({ track: t })
  if (toEnd) {
    // 教材口径：扫到端点 + 回跳到另一端，两段空程都计入总寻道
    const end = d.dir === 'R' ? MAX_TRACK : 0
    const other = d.dir === 'R' ? 0 : MAX_TRACK
    if (verts[verts.length - 1].track !== end) verts.push({ track: end, label: '折返', turn: true })
    if (verts[verts.length - 1].track !== other)
      verts.push({ track: other, label: '回跳', turn: true, jump: true })
    for (const t of back) verts.push({ track: t })
    return verts
  }
  // C-LOOK：没有剩余请求就不回跳（不做空程）
  if (back.length) {
    // 回跳点本身就是一次服务（到最小请求就开始服务）
    verts.push({ track: back[0], label: '回跳', jump: true })
    for (const t of back.slice(1)) verts.push({ track: t })
  }
  return verts
}

/* ------------------------------ 回放层 ------------------------------ */

interface PlayOpts {
  lines: { serve: number; turn: number; end: number }
  title?: string
}

function playDisk(t: Tracer, d: DiskInput, verts: Vert[], opts: PlayOpts) {
  const seek = t.seek('seek', MAX_TRACK, {
    label: '寻道轨迹（纵轴 = 磁道）',
    title: opts.title ?? '折线 = 磁头移动；方块 = 折返点；虚线 = 回跳',
    /* 预先声明顶点总数：横轴比例固定，播放时折线不会左右抖动 */
    count: verts.length,
  })

  const rows = Math.max(1, verts.length - 1)
  // 服务序号只数「真正的服务」，折返 / 回跳行单独标记
  let seq = 0
  const rowLabels = Array.from({ length: rows }, (_, i) =>
    verts[i + 1]?.turn ? '折返' : String(++seq),
  )
  const m = t.matrix('stat', rows, 4, {
    label: '寻道结果（移动 = 与上一次停靠点的磁道差；累计 = 总寻道）',
    rowLabels,
    colLabels: ['磁道', '移动', '累计', '类型'],
    values: Array.from({ length: rows }, () => ['—', '—', '—', '—']),
  })

  t.out(`起始磁头 ${d.head}（方向 ${d.dir}），请求：${d.tracks.join(' ')}`)
  seek.vert(d.head, { label: '起点' })
  seek.cur(0)

  let prev = d.head
  let cum = 0
  for (let i = 1; i < verts.length; i++) {
    const v = verts[i]
    const dist = Math.abs(v.track - prev)
    cum += dist
    t.line(v.turn ? opts.lines.turn : opts.lines.serve)
    t.cnt('磁道移动', dist)
    if (!v.turn) t.cnt('服务次数')
    seek.vert(v.track, { label: v.label, turn: v.turn, jump: v.jump })
    seek.cur(i)
    m.cell(i - 1, 0, v.track, v.turn ? 'dim' : 'ok')
    m.cell(i - 1, 1, dist, v.turn ? 'dim' : 'ok')
    m.cell(i - 1, 2, cum, v.turn ? 'dim' : 'ok')
    m.cell(i - 1, 3, v.turn ? (v.label ?? '折返') : '服务', v.turn ? 'dim' : 'ok')
    prev = v.track
    t.out(`${v.turn ? (v.label ?? '折返') + ' ' : '服务 '}t${v.track}：移动 ${dist}，累计 ${cum}`)
  }

  t.line(opts.lines.end)
  const services = verts.slice(1).filter((v) => !v.turn).length
  t.out(
    `共 ${services} 次服务：总寻道 ${cum}，平均 ${(cum / Math.max(1, services)).toFixed(1)}`,
  )
}

/* ------------------------------ 六个算法 ------------------------------ */

const FCFS_CODE = [
  'void fcfs(int head, int[] q) {',
  '    int pos = head, total = 0;',
  '    for (int t : q) {',
  '        total += abs(t - pos);    // 本次移动距离',
  '        pos = t;                  // 磁头移到请求磁道',
  '        serve(t);',
  '    }',
  '    print(total);',
  '}',
]

export const diskFcfs: AlgoDef = {
  id: 'diskFcfs',
  name: 'FCFS 磁盘调度',
  cat: 'os',
  blurb: '按请求到达顺序移动磁头，先来先服务。实现最简单、不会饥饿，但磁头来回大跨度移动，总寻道通常最长。',
  code: FCFS_CODE,
  complexity: { time: 'O(n)', space: 'O(1)' },
  input: 'scale',
  inputSpec: diskSpec,
  notes: [
    {
      title: '公平但寻道多',
      body: '按请求到达顺序服务，每个请求都会被响应，不会出现饥饿。代价是磁头在磁盘两端来回大跨度移动，总寻道长度通常是几种策略里最大的——这正是 SSTF 与扫描类算法要解决的问题。',
      exam: '408 常给一组磁道序列，要求算 FCFS 的总寻道长度与平均寻道长度（平均 = 总寻道 ÷ 请求数）。',
    },
    {
      title: '为什么还保留它',
      body: '实现最简单、调度开销最小；在请求很少、分布比较均匀时，它和其它策略的差距不明显，而复杂策略本身的计算开销反而更显眼。',
    },
  ],
  run(t, input) {
    const d = readDisk(input)
    playDisk(t, d, simFcfs(d), { lines: { serve: 6, turn: 6, end: 8 } })
  },
}

const SSTF_CODE = [
  'void sstf(int head, int[] q) {',
  '    List<Integer> rest = new ArrayList<>(q);',
  '    int pos = head, total = 0;',
  '    while (!rest.isEmpty()) {',
  '        int k = nearest(rest, pos);   // 距磁头最近',
  '        int t = rest.remove(k);',
  '        total += abs(t - pos);',
  '        pos = t; serve(t);',
  '    }',
  '    print(total);',
  '}',
]

export const sstf: AlgoDef = {
  id: 'sstf',
  name: '最短寻道时间优先（SSTF）',
  cat: 'os',
  blurb: '每次挑离磁头最近的请求，单步代价最小。总寻道通常优于 FCFS，但只是局部最优，远端请求可能被饿死。',
  code: SSTF_CODE,
  complexity: { time: 'O(n²)', space: 'O(n)' },
  input: 'scale',
  inputSpec: diskSpec,
  notes: [
    {
      title: '贪心只是局部最优',
      body: '每一步都选最近的请求，看起来最优，但可能把磁头引向一侧后又要长途折返。极端情况下（两端交替请求）SSTF 的总寻道甚至会超过 FCFS，而且始终没人访问的远端请求会被无限推迟。',
      exam: '408 常问「SSTF 的平均寻道比 FCFS 小吗」「SSTF 会不会饥饿」——答案：通常更小但不保证最优，且会饥饿。',
    },
    {
      title: '与扫描类算法的区别',
      body: 'SSTF 只看距离、不看方向，磁头可能在中间地带来回摆动；SCAN 强制沿一个方向扫到底再回头，用一点单步代价换来「不会来回摆」的稳定性。',
    },
  ],
  run(t, input) {
    const d = readDisk(input)
    playDisk(t, d, simSstf(d), { lines: { serve: 8, turn: 8, end: 10 } })
  },
}

const SCAN_CODE = [
  'void scan(int head, int dir, int[] q) {',
  '    for (int t : side(q, head, dir)) {   // 先扫当前方向',
  '        moveServe(t);',
  '    }',
  '    moveTo(dir > 0 ? 199 : 0);            // 扫到端点',
  '    for (int t : other(q, head, dir)) {   // 反向继续',
  '        moveServe(t);',
  '    }',
  '    print(total);',
  '}',
]

export const scan: AlgoDef = {
  id: 'scan',
  name: '扫描算法（SCAN / 电梯）',
  cat: 'os',
  blurb: '磁头沿当前方向一路扫到端点，沿途服务所有请求，再反向扫回来。像电梯一样往返，不会饥饿。',
  code: SCAN_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: diskSpec,
  notes: [
    {
      title: '为什么叫电梯算法',
      body: '磁头像电梯一样沿一个方向一直走，沿途遇到请求就停，走到端点（0 或 199）再掉头。因为方向不变，任何请求的等待时间都有上界，不会像 SSTF 那样被无限推迟。',
      exam: '408 必考题型：给定初始磁头位置与方向，写出服务顺序并算总寻道；注意「扫到端点」的空程要计入总移动距离。',
    },
    {
      title: '两端请求等待不均',
      body: '刚被磁头越过的请求要等磁头扫完整个来回才能被服务，而前面刚经过的请求几乎立刻被服务。这种「两端不均」正是 C-SCAN 要修正的问题。',
    },
  ],
  run(t, input) {
    const d = readDisk(input)
    playDisk(t, d, simSweep(d, true), { lines: { serve: 3, turn: 5, end: 9 } })
  },
}

const CSCAN_CODE = [
  'void cscan(int head, int dir, int[] q) {',
  '    for (int t : side(q, head, dir)) {',
  '        moveServe(t);                     // 单方向服务',
  '    }',
  '    moveTo(dir > 0 ? 199 : 0);            // 扫到端点',
  '    jumpTo(dir > 0 ? 0 : 199);            // 回跳，不服务',
  '    for (int t : back(q, head, dir)) {',
  '        moveServe(t);                     // 从另一端继续',
  '    }',
  '    print(total);',
  '}',
]

export const cscan: AlgoDef = {
  id: 'cscan',
  name: '循环扫描（C-SCAN）',
  cat: 'os',
  blurb: '只朝一个方向服务，扫到端点后直接回跳到另一端继续。等待时间比 SCAN 更均匀，代价是固定的回跳空程。',
  code: CSCAN_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: diskSpec,
  notes: [
    {
      title: '单向服务换来公平',
      body: '磁头扫到端点后不做反向服务，而是直接回跳到另一端，再沿同一方向继续。这样每个磁道的等待时间大致相同，不像 SCAN 那样「刚错过的请求要等一整圈」。',
      exam: '408 常考 C-SCAN 的服务顺序：回跳段不服务任何请求，但磁头移动距离通常要计入总寻道。',
    },
    {
      title: '回跳的代价',
      body: '每次都要走完「端点到端点」的回跳空程，负载轻时这段空程占比很高。实际系统多用 LOOK / C-LOOK 来省掉它。',
    },
  ],
  run(t, input) {
    const d = readDisk(input)
    playDisk(t, d, simCircular(d, true), { lines: { serve: 3, turn: 6, end: 10 } })
  },
}

const LOOK_CODE = [
  'void look(int head, int dir, int[] q) {',
  '    for (int t : side(q, head, dir)) {',
  '        moveServe(t);                     // 单向服务',
  '    }',
  '    for (int t : other(q, head, dir)) {   // 到最远请求就折返',
  '        moveServe(t);',
  '    }',
  '    print(total);',
  '}',
]

export const look: AlgoDef = {
  id: 'look',
  name: 'LOOK 调度',
  cat: 'os',
  blurb: '和 SCAN 一样单向扫描，但只扫到该方向最后一个请求就折返，省掉端点的空程。',
  code: LOOK_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: diskSpec,
  notes: [
    {
      title: '不到端点就折返',
      body: '磁头先「看一眼」这个方向还有没有更远的请求，没有了就立刻掉头。因为省掉了 SCAN 那段从最远请求到端点的空程，总寻道通常更短。',
      exam: 'LOOK 常作为 SCAN 的改进出现：两者服务顺序相同，差别只在折返位置——SCAN 在端点，LOOK 在最远请求。',
    },
    {
      title: '为什么实际系统更爱用',
      body: '现实中几乎没有「请求恰好落在 199 号磁道」的情况，走到底再折返纯属浪费；LOOK 用同样的公平性拿到更短的寻道距离，因此更常用。',
    },
  ],
  run(t, input) {
    const d = readDisk(input)
    playDisk(t, d, simSweep(d, false), { lines: { serve: 3, turn: 6, end: 8 } })
  },
}

const CLOOK_CODE = [
  'void clook(int head, int dir, int[] q) {',
  '    for (int t : side(q, head, dir)) {',
  '        moveServe(t);                     // 单向服务',
  '    }',
  '    jumpTo(back(q, head, dir).first());   // 回跳到最小请求',
  '    for (int t : back(q, head, dir)) {',
  '        moveServe(t);                     // 从最小请求继续',
  '    }',
  '    print(total);',
  '}',
]

export const clook: AlgoDef = {
  id: 'clook',
  name: 'C-LOOK 调度',
  cat: 'os',
  blurb: 'LOOK 的循环版：单向服务到最远请求后，直接回跳到另一侧最小的请求继续，兼顾公平与无空程。',
  code: CLOOK_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: diskSpec,
  notes: [
    {
      title: '回跳点是最小请求',
      body: 'C-SCAN 回跳到固定的 0 号磁道，C-LOOK 则回跳到「另一侧最小的请求」，省掉从 0 到第一个请求的空程。服务方向仍然只有单向，所以等待时间依然均匀。',
      exam: 'C-LOOK 常作为「C-SCAN 的改进」出现，关键是看清回跳点取的是最小请求而不是 0。',
    },
    {
      title: '所有 C 系算法的共同代价',
      body: '回跳本身不服务任何请求，却要跨越大半个磁道范围。请求越稀疏，这段空程在总寻道里的占比越高——这也是为什么实际系统还要结合缓存与请求合并。',
    },
  ],
  run(t, input) {
    const d = readDisk(input)
    playDisk(t, d, simCircular(d, false), { lines: { serve: 3, turn: 6, end: 9 } })
  },
}
