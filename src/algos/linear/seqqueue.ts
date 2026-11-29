import type { AlgoDef } from '../types'
import { opsSpec } from '../inputSpecs'

/* ------------------------------- 顺序表增删 ------------------------------ */

const SEQ_CODE = [
  'void insert(int i, int x) {',
  '    if (size == MAX) throw new RuntimeException("表满");',
  '    for (int j = size; j > i; j--)    // 从后往前挪，避免覆盖',
  '        a[j] = a[j - 1];',
  '    a[i] = x;',
  '    size++;',
  '}',
  'void erase(int i) {',
  '    for (int j = i; j < size - 1; j++)  // 从前往后挪',
  '        a[j] = a[j + 1];',
  '    size--;',
  '}',
]

export const seqList: AlgoDef = {
  id: 'seqList',
  name: '顺序表插入与删除',
  cat: 'linear',
  blurb: '插入要后移、删除要前移。移动元素的平均次数是 n/2，这就是它 O(n) 的由来。',
  code: SEQ_CODE,
  complexity: { time: 'O(n)', space: 'O(1)' },
  theory: (n) => n / 2,
  input: 'array',
  maxN: 10,
  notes: [
    {
      title: '插入为什么必须从后往前挪',
      body: '若从前往后挪，a[i] 会被 a[i-1] 覆盖掉，后面就全错了。删除同理必须从前往后挪。这个方向搞反是手写代码最常见的错。',
      exam: '408 高频计算：在长度为 n 的表中等概率插入，平均移动 n/2 次；删除平均移动 (n−1)/2 次。记住这个数能秒杀选择题。',
    },
    {
      title: '顺序表 vs 链表的选择',
      body: '顺序表：随机访问 O(1)，插删 O(n)，空间连续需预分配（满了要么报满、要么扩容搬移）。链表：插删 O(1)（已知位置），访问 O(n)，空间离散可动态增长。',
    },
  ],
  run(t, { arr }) {
    const MAX = 10
    const init = arr.slice(0, 6).map(Number)
    const a: (number | null)[] = [...init, ...new Array(MAX - init.length).fill(null)]
    const h = t.array('a', a.slice(), { label: `顺序表（容量 MAX = ${MAX}）` })
    let size = init.length
    const setSize = () => {
      for (let i = 0; i < MAX; i++) h.hi(i, i < size ? 'ok' : 'dim')
    }

    t.out(`顺序表 · 当前长度 ${size}，容量 ${MAX}`)
    setSize()

    const insPos = Math.min(2, Math.max(0, size - 1)) // 规模小时收缩，避免空洞
    const insVal = 77
    t.line(1)
    t.vars({ i: insPos, x: insVal, size })
    t.line(2)
    t.out(`在下标 ${insPos} 插入 ${insVal}`)
    for (let j = size; j > insPos; j--) {
      t.line(4)
      t.vars({ j, i: insPos, x: insVal, size })
      h.set(j, h.a[j - 1])
      h.hi(j, 'swap')
      t.cnt('移动')
      t.out(`  a[${j}] ← a[${j - 1}] = ${h.a[j]}`)
    }
    t.line(5)
    h.set(insPos, insVal)
    h.hi(insPos, 'ok')
    size++
    t.vars({ i: insPos, x: insVal, size })
    t.line(6)
    setSize()
    t.out(`插入完成，长度 ${size}，共移动 ${size - 1 - insPos} 个元素`)

    const delPos = Math.min(4, size - 1) // 插入后 size 已 +1，删除位置随长度收缩
    t.line(8)
    t.vars({ i: delPos, size })
    t.out(`删除下标 ${delPos} 的元素 ${h.a[delPos]}`)
    for (let j = delPos; j < size - 1; j++) {
      t.line(10)
      t.vars({ j, i: delPos, size })
      h.set(j, h.a[j + 1])
      h.hi(j, 'swap')
      t.cnt('移动')
      t.out(`  a[${j}] ← a[${j + 1}] = ${h.a[j]}`)
    }
    t.line(11)
    h.set(size - 1, null)
    size--
    t.vars({ i: delPos, size })
    setSize()
    t.out(`删除完成，长度 ${size}`)
    t.out('结论：插入平均移动 n/2 次，删除平均移动 (n-1)/2 次')
  },
}

/* -------------------------------- 循环队列 ------------------------------- */

const CQ_CODE = [
  'boolean enqueue(int x) {',
  '    if (size == M) return false;        // 队满',
  '    a[tail] = x;',
  '    tail = (tail + 1) % M;              // 取模实现「循环」',
  '    size++;',
  '    return true;',
  '}',
  'int dequeue() {',
  '    int v = a[head];',
  '    a[head] = 0;                        // 逻辑上清空',
  '    head = (head + 1) % M;',
  '    size--;',
  '    return v;',
  '}',
]

export const circularQueue: AlgoDef = {
  id: 'circularQueue',
  name: '循环队列',
  cat: 'linear',
  blurb: '用取模让 head / tail 在数组里绕圈。判满用 size 计数，就不必牺牲一个空位。',
  code: CQ_CODE,
  complexity: { time: 'O(1)', space: 'O(M)' },
  theory: () => 1,
  input: 'scale',
  inputSpec: opsSpec(
    '每行一条指令：`+x` 入队（如 +5），`-` 出队。容量上限 6。留空使用内置示例。',
    '+3\n+8\n+1\n-\n+9\n+4\n-\n+7',
    24,
  ),
  notes: [
    {
      title: '为什么普通数组队列会「假溢出」',
      body: '顺序队列里 tail 一直往后走，出队却不释放前面的空间。当 tail 到达 MAX 时队列看起来满了，实际前面还有空位——这叫假溢出。取模回绕解决它。',
      exam: '408 必考循环队列的判空判满条件。牺牲一个单元：队满 (tail+1)%M == head；用 size 计数：size == M 即满。看清题目用哪种约定。',
    },
    {
      title: '队头队尾指针的含义',
      body: 'head 指向队首元素，tail 指向下一个可写位置。出队 head 前进，入队 tail 前进，两者都在模 M 意义下走。',
    },
    {
      title: '实际用途',
      body: '生产者-消费者缓冲、串口收发缓冲、环形日志（只留最近 N 条）、滑动窗口。溢出时覆盖最旧数据就是「环形日志」的写法。',
    },
  ],
  run(t, input) {
    const customOps = input?.custom?.ops as string[][] | undefined
    const M = 6
    const a = new Array(M).fill(0)
    const h = t.array('a', a.slice(), { label: `循环队列（容量 M = ${M}）` })
    let head = 0
    let tail = 0
    let size = 0
    const show = () => {
      for (let i = 0; i < M; i++) h.hi(i, i >= 0 && size > 0 && ((i - head + M) % M) < size ? 'ok' : 'dim')
      h.ptr('head', size > 0 ? head : null)
      h.ptr('tail', size < M ? tail : null)
    }

    t.out(`循环队列 · M = ${M}，head = tail = 0，空`)
    show()

    type Op = { k: 'en'; v: number } | { k: 'de' }
    const ops: Op[] = []
    if (customOps) {
      for (const tok of customOps) {
        const lead = tok[0] ?? ''
        if (lead === '-' || lead === 'deq' || lead === 'dequeue') {
          ops.push({ k: 'de' })
        } else if (lead === '+') {
          const v = Number(tok[1])
          if (!Number.isFinite(v)) {
            t.out(`跳过指令「${tok.join(' ')}」：+ 后需跟一个数字（如 +5）`)
            continue
          }
          ops.push({ k: 'en', v })
        } else if (/^\+\d+$/.test(lead)) {
          ops.push({ k: 'en', v: Number(lead.slice(1)) })
        } else if (/^-?\d+$/.test(lead)) {
          // 裸数字按入队处理，容错更友好
          ops.push({ k: 'en', v: Number(lead) })
        } else {
          t.out(`跳过指令「${tok.join(' ')}」：仅支持 +x 入队、- 出队`)
        }
      }
    } else {
      const plan: (number | 'de')[] = [10, 20, 30, 40, 'de', 'de', 50, 60, 70, 80, 'de', 90]
      for (const item of plan) ops.push(item === 'de' ? { k: 'de' } : { k: 'en', v: item })
    }

    for (const op of ops) {
      if (op.k === 'en') {
        const val = op.v
        t.line(1)
        t.vars({ x: val, size })
        t.line(2)
        if (size === M) {
          t.out(`入队 ${val} 失败：队满（size == M）`)
          continue
        }
        t.line(3)
        t.vars({ x: val, tail, size })
        h.set(tail, val)
        h.hi(tail, 'swap')
        t.cnt('入队')
        t.out(`入队 ${val} → a[${tail}]`)
        t.line(4)
        const old = tail
        tail = (tail + 1) % M
        t.vars({ x: val, tail, size })
        t.out(`  tail: ${old} → ${tail}${tail < old ? '（回绕到 0）' : ''}`)
        t.line(5)
        size++
        t.vars({ head, tail, size })
      } else {
        t.line(8)
        if (size === 0) {
          t.out('出队失败：队空')
          continue
        }
        t.line(9)
        const v = Number(h.a[head])
        t.vars({ v, head, size })
        t.out(`出队 ${v} ← a[${head}]`)
        t.line(10)
        h.set(head, 0)
        t.line(11)
        const old = head
        head = (head + 1) % M
        t.vars({ v, head, size })
        t.out(`  head: ${old} → ${head}${head < old ? '（回绕到 0）' : ''}`)
        t.line(12)
        size--
        t.vars({ head, tail, size })
        t.cnt('出队')
      }
      show()
      t.out(`  当前 size = ${size}，队列内容 [${Array.from({ length: size }, (_, k) => h.a[(head + k) % M]).join(', ')}]`)
    }
    t.out('提示：若用「牺牲一个单元」判满，则队满条件是 (tail+1)%M == head，容量实际只剩 M-1')
  },
}
