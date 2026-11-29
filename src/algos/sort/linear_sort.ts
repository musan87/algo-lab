import type { AlgoDef } from '../types'

/* ------------------------------- 计数排序 ------------------------------- */

const CNT_CODE = [
  'int[] countingSort(int[] a, int maxV) {',
  '    int[] cnt = new int[maxV + 1];',
  '    for (int v : a) cnt[v]++;                 // ① 统计频次',
  '    for (int i = 1; i <= maxV; i++)',
  '        cnt[i] += cnt[i - 1];                 // ② 前缀和 → 每个值的结束位置',
  '    int[] out = new int[a.length];',
  '    for (int i = a.length - 1; i >= 0; i--)   // ③ 倒序回填保证稳定',
  '        out[--cnt[a[i]]] = a[i];',
  '    return out;                   // 实际使用时再 copy 回 a',
  '}',
]

export const countingSort: AlgoDef = {
  id: 'countingSort',
  name: '计数排序',
  cat: 'sort',
  blurb: '不比较大小，直接统计每个值出现几次再回填。O(n+k)，k 是值域。',
  code: CNT_CODE,
  complexity: { time: 'O(n + k)', space: 'O(n + k)' },
  // 实测口径：统计 n 次 + 前缀和 k 次 + 倒序回填 n 次 + 回写 n 次 ≈ 4n + k（k = 9）
  theory: (n) => 4 * n + 9,
  input: 'array',
  maxN: 10,
  notes: [
    {
      title: '为什么必须倒序回填',
      body: '倒序遍历原数组时，相同值的元素中后出现的会先被放到靠后的位置——这样它们的相对次序被保留，排序才稳定。正序回填会让相等元素逆序，变成不稳定排序。',
      exam: '408 高频：问「计数排序是否稳定」，答案取决于回填方向，教材实现是稳定版本。',
    },
    {
      title: '只适合值域小的整数',
      body: '要开 maxV+1 大小的计数数组。若数据是 {-10^9, 10^9}，k 直接爆炸。所以计数排序适合「年龄、成绩、RGB 值」这类小范围整数。',
    },
    {
      title: '和基数排序的关系',
      body: '基数排序就是「对每一位做一次稳定计数排序」，从低位到高位。所以计数排序的稳定性是基数排序正确性的前提。',
    },
  ],
  run(t, { arr }) {
    // 值域压到 0..9，否则计数数组有 100 列根本画不下；floor 防小数（custom 输入可含 3.5）当桶下标
    const a = arr
      .slice(0, Math.min(10, arr.length))
      .map((x) => Math.floor(Math.abs(Number(x))) % 10)
    const n = a.length
    const maxV = 9
    const h = t.array('a', a.slice(), { label: '原数组（为便于展示，值域压到 0..9）' })
    const cnt = new Array(maxV + 1).fill(0)
    const ch = t.array('cnt', cnt.slice(), { label: 'cnt[v]：值 v 出现的次数' })
    const outArr: (number | null)[] = new Array(n).fill(null)
    const oh = t.array('out', outArr.slice(), { label: 'out：排序结果（倒序回填）' })

    t.out(`计数排序 · n = ${n}，值域 0..${maxV}`)
    t.line(2) // 先落代码行，第 0 帧才能同时看到行高亮与变量快照
    t.vars({ n, maxV })
    for (let i = 0; i < n; i++) {
      t.line(3)
      cnt[a[i]]++
      ch.set(a[i], cnt[a[i]])
      t.vars({ i, v: a[i], 'cnt[v]': cnt[a[i]] })
      ch.hi(a[i], 'active') // 计数是「当前处理」，不是比较，别用 cmp
      h.hi(i, 'active')
      t.out(`统计 a[${i}] = ${a[i]} → cnt[${a[i]}] = ${cnt[a[i]]}`)
      h.unhi(i)
      ch.unhi()
    }

    for (let i = 1; i <= maxV; i++) {
      t.line(5)
      cnt[i] += cnt[i - 1]
      t.vars({ i, 'cnt[i]': cnt[i], 'cnt[i-1]': cnt[i - 1] })
      ch.set(i, cnt[i])
      ch.hi(i, 'ok')
      t.out(`前缀和：cnt[${i}] 累加后 = ${cnt[i]}（值 ≤ ${i} 的元素个数）`)
    }
    ch.unhi()

    t.quiz({
      q: '计数排序能成为「稳定排序」，关键靠哪一步？',
      options: [
        '倒序遍历原数组再回填（out[--cnt[v]]）',
        '用前缀和求出每个值的结束位置',
        '把值域压缩到 0..9',
      ],
      answer: 0,
      hint: '倒序遍历时，同值元素中后出现的会先落位到更靠后的下标，相对次序被保留；正序回填则会把相等元素的次序颠倒。',
    })

    for (let i = n - 1; i >= 0; i--) {
      t.line(7)
      const v = a[i]
      t.vars({ i, v })
      cnt[v]--
      ch.set(v, cnt[v]) // cnt 视图同步，否则停留在前缀和不动
      t.line(8)
      oh.set(cnt[v], v)
      t.vars({ i, v, pos: cnt[v] })
      oh.hi(cnt[v], 'ok')
      h.hi(i, 'active')
      t.out(`倒序取 a[${i}] = ${v}，落到 out[${cnt[v]}]`)
      h.unhi(i)
    }
    ch.unhi() // 回填阶段不再需要计数数组高亮，终帧保持干净
    t.line(9)
    t.out(`out = ${(oh.a as (number | null)[]).join(', ')}`)

    // 回写到原数组（真实实现里是 System.arraycopy(out, 0, a, 0, n)）
    const out = (oh.a as (number | null)[]).map((v) => Number(v))
    for (let i = 0; i < n; i++) {
      h.set(i, out[i])
      h.hi(i, 'ok')
    }
    t.out(`回写后原数组：${out.join(', ')}`)
    t.out('提示：正序回填会破坏稳定性——这是 408 常考的判断点')
  },
}

/* ------------------------------- 基数排序 ------------------------------- */

const RADIX_CODE = [
  'void radixSort(int[] a) {',
  '    int[] tmp = new int[a.length];',
  '    for (int exp = 1; exp <= maxVal; exp *= 10) {   // 个位、十位…',
  '        int[] cnt = new int[10];',
  '        for (int v : a) cnt[(v / exp) % 10]++;      // ① 按当前位计数',
  '        for (int i = 1; i < 10; i++) cnt[i] += cnt[i - 1];',
  '        for (int i = a.length - 1; i >= 0; i--) {   // ② 稳定地分配到桶',
  '            int d = (a[i] / exp) % 10;',
  '            tmp[--cnt[d]] = a[i];',
  '        }',
  '        for (int i = 0; i < a.length; i++) a[i] = tmp[i];  // ③ 收回',
  '    }',
  '}',
]

export const radixSort: AlgoDef = {
  id: 'radixSort',
  name: '基数排序',
  cat: 'sort',
  blurb: '按位从低到高，每轮做一次稳定分配与收集。O(d(n+r))，d 是位数。',
  code: RADIX_CODE,
  complexity: { time: 'O(d(n + r))', space: 'O(n + r)' },
  theory: (n) => n * 2.5,
  input: 'array',
  maxN: 10,
  notes: [
    {
      title: '为什么从低位开始',
      body: '低位先排、高位后排，后面的排序会覆盖前面的结果——但因为每轮都是稳定排序，前面排好的低位次序被保留下来，最终整体有序。反过来（高位先排）就必须递归分组，复杂度更高。',
      exam: '408 必考：给一组数写出基数排序每一趟的结果。务必从个位开始，且每趟内部稳定。',
    },
    {
      title: '每轮必须是稳定排序',
      body: '分配时倒序遍历原数组、按前缀和从后往前放，正是为了保证稳定。若用不稳定的分配，「12, 22」在个位轮会被打乱次序，高位轮就无法修正。',
    },
    {
      title: 'd 与 r 是什么',
      body: 'd = 最大值的位数，r = 基数（十进制是 10）。所以复杂度 O(d(n+r))。当 d 是常数（如 32 位整数固定 10 趟）时，近似 O(n)。',
    },
  ],
  run(t, { arr }) {
    // 先取整再取模：custom 输入可能是 3.5 这种小数，直接 % 100 会算出 3.5 这种桶下标
    const a = arr
      .slice(0, Math.min(10, arr.length))
      .map((x) => Number(x))
      .filter((x) => Number.isFinite(x))
      .map((x) => Math.floor(Math.abs(x)) % 100)
    const n = a.length
    const h = t.array('a', a.slice(), { label: '原数组（值域 0..99，两趟：个位 → 十位）' })
    const COLS = Math.max(4, n)
    const bh = t.matrix('buckets', 10, COLS, {
      label: '10 个桶：每轮按当前位的数字分配',
      rowLabels: Array.from({ length: 10 }, (_, i) => `${i}`),
      colLabels: [],
      fill: null,
    })
    const tmpAll: number[] = new Array(n).fill(0)
    const clearBuckets = () => {
      for (let r = 0; r < 10; r++) for (let c = 0; c < COLS; c++) bh.cell(r, c, null)
      bh.unhi() // 只清值不清高亮 → 上一轮的绿格会残留到终帧
    }

    t.out(`基数排序 · n = ${n}，值域 0..99`)

    for (const exp of [1, 10]) {
      t.line(3)
      t.vars({ exp, n })
      t.out(`—— 第 ${exp === 1 ? 1 : 2} 趟：按${exp === 1 ? '个' : '十'}位分配 ——`)
      clearBuckets()
      const cnt = new Array(10).fill(0)
      t.line(5)
      for (const v of a) cnt[Math.floor(v / exp) % 10]++
      t.line(6)
      for (let i = 1; i < 10; i++) cnt[i] += cnt[i - 1]

      // 倒序分配，保证稳定
      const pos = cnt.slice()
      const filled = new Array(10).fill(0)
      // 倒序遍历 → 同一数字组内先遇到的是原序靠后的；从桶的最右列往左放，桶内显示才是原序（稳定性可见）
      for (let i = n - 1; i >= 0; i--) {
        t.line(7)
        const d = Math.floor(a[i] / exp) % 10
        t.vars({ i, v: a[i], d })
        t.line(9)
        pos[d]--
        tmpAll[pos[d]] = a[i]
        t.vars({ d, pos: pos[d], v: a[i] })
        bh.cell(d, COLS - 1 - filled[d], a[i], 'ok')
        filled[d]++
        t.out(`  a[${i}] = ${a[i]}，${exp === 1 ? '个' : '十'}位是 ${d} → 放进桶 ${d}`)
      }

      t.line(11)
      for (let i = 0; i < n; i++) {
        a[i] = tmpAll[i]
        h.set(i, tmpAll[i])
        h.hi(i, 'active')
      }
      t.vars(n ? { exp, 'a[0]': a[0], 'a[n-1]': a[n - 1] } : { exp, n })
      h.unhi()
      t.out(`  收集回数组：${a.join(', ')}`)
      if (exp === 1) {
        t.quiz({
          q: '基数排序为什么必须「从低位到高位」分配-收集？',
          options: [
            '每轮都是稳定排序，低位排好的次序会被后面的高位轮保留下来',
            '从高位开始会造整数溢出',
            '低位数字更小，所以处理更快',
          ],
          answer: 0,
          hint: '低位先排、高位后排，且每轮稳定，低位的相对次序不会被高位轮破坏，最终整体有序。若高位先排，就必须递归分组再排低位，复杂度更高。',
        })
      }
    }

    bh.unhi() // 终帧不再保留上一趟桶里的 ok 高亮
    t.line(11)
    for (let i = 0; i < n; i++) h.hi(i, 'ok')
    t.out(`排序完成：${a.join(', ')}`)
  },
}
