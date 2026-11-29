import type { AlgoDef } from '../types'

const CODE = [
  'static int binarySearch(int[] a, int target) {',
  '    int lo = 0, hi = a.length - 1;',
  '    while (lo <= hi) {',
  '        int mid = (lo + hi) >>> 1;              // 等价 (lo+hi)/2，防溢出',
  '        if (a[mid] == target) return mid;       // 命中',
  '        else if (a[mid] < target) lo = mid + 1; // 去右半区',
  '        else hi = mid - 1;                      // 去左半区',
  '    }',
  '    return -1;                                  // 查找失败',
  '}',
]

export const binarySearch: AlgoDef = {
  id: 'binarySearch',
  name: '折半查找',
  cat: 'search',
  blurb: '有序表上的二分。每次砍掉一半候选区间，比较次数 ⌈log₂(n+1)⌉。',
  code: CODE,
  complexity: { time: 'O(log n)', space: 'O(1)', best: 'O(1)', worst: 'O(log n)' },
  theory: (n) => Math.log2(Math.max(2, n)),
  input: 'array',
  notes: [
    {
      title: '判定树与平均查找长度',
      body: '折半查找的判定树是一棵平衡二叉树。查找成功时 ASL = (n+1)/n · log₂(n+1) - 1 ≈ log₂(n+1) - 1；查找失败时的 ASL 由外部结点层数决定。',
      exam: '408 必考计算题：给 n 个元素，画判定树求 ASL成功 / ASL失败，注意外部结点有 n+1 个。',
    },
    {
      title: '只适用于顺序存储 + 有序',
      body: '需要随机访问 a[mid]，链表做不到；同时要求表按关键字有序。这是折半查找的两大前提。',
    },
    {
      title: '循环条件 lo <= hi',
      body: '写成 lo < hi 会漏掉最后一个元素。区间是闭区间 [lo, hi]，所以更新为 mid±1。',
    },
    {
      title: '时间复杂度为什么是 O(log n)',
      body: '每次区间长度减半，最多 ⌊log₂n⌋ + 1 次比较。n = 1000 时最多 10 次。',
    },
  ],
  run(t, { arr, target }) {
    const sorted = arr.slice().sort((x, y) => x - y)
    const h = t.array('main', sorted, { label: '有序表 a（已排序）' })
    const a = h.a
    const n = a.length
    const tg = target ?? Number(a[Math.floor(n / 2)] ?? 0)
    t.out(`折半查找 · n = ${n} · target = ${tg}`)
    if (n === 0) {
      t.out('n = 0：表为空，直接判定查找失败')
      return
    }

    let lo = 0
    let hi = n - 1
    t.line(2)
    t.vars({ lo, hi, target: tg })
    h.range([lo, hi])
    h.ptr('lo', lo)
    h.ptr('hi', hi)

    while (lo <= hi) {
      t.line(3)
      const mid = (lo + hi) >>> 1
      t.line(4)
      t.vars({ lo, hi, mid, aMid: Number(a[mid]), target: tg })
      h.ptr('mid', mid)
      h.hi(mid, 'cmp')
      t.cnt('比较')
      t.out(`区间 [${lo}, ${hi}] → mid = ${mid}，a[mid] = ${a[mid]}`)
      if (lo === 0 && mid === (arr.length - 1) >> 1) {
        t.quiz({
          q: '折半查找为什么要求「顺序存储」？链表行不行？',
          options: ['不行——链表无法 O(1) 定位中点', '行，只是慢一点', '只要数据有序就行'],
          answer: 0,
          hint: '链表找中点要 O(n)，折半的 O(log n) 就没了。',
        })
      }
      t.line(5)
      t.vars({ mid, aMid: Number(a[mid]), target: tg })
      if (Number(a[mid]) === tg) {
        h.hi(mid, 'ok')
        h.ptr('lo', null)
        h.ptr('hi', null)
        h.range(null)
        t.out(`命中！target 在下标 ${mid}，共比较 ${t.counts['比较'] ?? 0} 次`)
        return
      }
      t.line(6)
      if (Number(a[mid]) < tg) {
        lo = mid + 1
        h.ptr('lo', lo)
        t.vars({ lo, hi, mid, aMid: Number(a[mid]), target: tg }) // 先移动指针再拍快照
      } else {
        t.line(7)
        hi = mid - 1
        h.ptr('hi', hi)
        t.vars({ lo, hi, mid, aMid: Number(a[mid]), target: tg })
      }
      h.range(lo <= hi ? [lo, hi] : null)
      h.unhi()
    }
    t.line(9)
    t.vars({ lo, hi, target: tg })
    h.ptr('lo', null)
    h.ptr('hi', null)
    h.ptr('mid', null)
    t.out(`查找失败：${tg} 不在表中，共比较 ${t.counts['比较'] ?? 0} 次`)
  },
}
