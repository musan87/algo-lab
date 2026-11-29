import type { AlgoDef } from '../types'

/* ------------------------------- 归并排序 ------------------------------- */

const MERGE_CODE = [
  'static void mergeSort(int[] a, int lo, int hi) {',
  '    if (lo >= hi) return;',
  '    int mid = (lo + hi) / 2;',
  '    mergeSort(a, lo, mid);          // 左半有序',
  '    mergeSort(a, mid + 1, hi);      // 右半有序',
  '    merge(a, lo, mid, hi);          // 合并两段',
  '}',
  'static void merge(int[] a, int lo, int mid, int hi) {',
  '    int[] tmp = a.clone();          // 拷贝辅助空间',
  '    int i = lo, j = mid + 1, k = lo;',
  '    while (i <= mid && j <= hi) {',
  '        if (tmp[i] <= tmp[j]) a[k++] = tmp[i++];',
  '        else                  a[k++] = tmp[j++];',
  '    }',
  '    while (i <= mid) a[k++] = tmp[i++];',
  '    while (j <= hi)  a[k++] = tmp[j++];',
  '}',
]

export const mergeSort: AlgoDef = {
  id: 'merge',
  name: '归并排序',
  cat: 'sort',
  blurb: '分治：先分别排好左右两段，再线性合并。稳定，但需要 O(n) 辅助空间。',
  code: MERGE_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)', best: 'O(n log n)', worst: 'O(n log n)' },
  theory: (n) => n * Math.log2(Math.max(2, n)),
  input: 'array',
  notes: [
    {
      title: '唯一「稳定 + O(n log n) + 与初始状态无关」的排序',
      body: '比较次数严格为 O(n log n)，不受输入是否有序影响；相等时取左边（tmp[i] <= tmp[j]）保证稳定。',
      exam: '408 高频：要求「稳定且时间 O(n log n)」时，归并是唯一答案（快排/堆排不稳定）。',
    },
    {
      title: '空间复杂度 O(n) 的来源',
      body: '合并时需要与原数组等长的辅助数组 tmp。递归栈另有 O(log n)，但被 O(n) 支配。',
    },
    {
      title: '二路归并 vs 多路归并',
      body: '外部排序用 k 路归并减少 I/O 趟数；趟数 = ⌈log_k m⌉，m 为初始归并段个数。',
      exam: '408 外部排序必考：归并趟数、败者树、置换-选择排序。',
    },
  ],
  run(t, { arr }) {
    const max = Math.max(1, ...arr.map(Number))
    const h = t.array('main', arr.slice(), { label: '主数组 a', max })
    const aux = t.array('aux', arr.map(() => null), {
      label: '辅助数组 tmp（合并时的快照）',
      max,
      showIndex: false,
    })
    const a = h.a
    const n = a.length
    t.out(`归并排序 · n = ${n}`)

    let quizzed = false
    const merge = (lo: number, mid: number, hi: number) => {
      h.range([lo, hi]) // 递归返回后 range 停在子区间里，必须恢复，否则合并段被灰暗
      t.line(8)
      t.vars({ lo, mid, hi })
      t.line(9)
      // tmp = a.clone()：先整体快照到 aux 视图，后续只读快照、写回 a
      for (let x = lo; x <= hi; x++) aux.set(x, a[x])
      const snap: number[] = []
      for (let x = lo; x <= hi; x++) snap.push(Number(a[x]))
      t.out(`合并 [${lo}, ${mid}] 与 [${mid + 1}, ${hi}]（读 tmp，写回 a）`)
      t.line(10)
      let i = lo
      let j = mid + 1
      let k = lo
      t.vars({ i, j, k })
      // 指针挂在 aux（快照）上：i/j 读的是 tmp，k 才是往 a 里写的位置
      aux.ptr('i', i)
      aux.ptr('j', j)
      h.ptr('k', k)
      while (i <= mid && j <= hi) {
        t.line(11)
        t.cnt('比较')
        const vi = snap[i - lo]
        const vj = snap[j - lo]
        t.vars({ i, j, k, 'tmp[i]': vi, 'tmp[j]': vj })
        aux.hi([i, j], 'cmp')
        if (!quizzed) {
          quizzed = true
          t.quiz({
            q: '合并两段有序序列时，遇到相等元素为什么必须取「左边那段」的（tmp[i] <= tmp[j]）？',
            options: [
              '左边那段在原数组中本就更靠前，取左边才能保持相等元素的相对次序',
              '取右边可以减少比较次数',
              '相等时取哪边都不影响稳定性',
            ],
            answer: 0,
            hint: '稳定 = 相等元素相对次序不变。左段元素在原序列里位置更靠前，<= 时先取左边，它们的先后关系才不会被颠倒。',
          })
        }
        if (vi <= vj) {
          t.line(12)
          h.set(k, vi)
          t.vars({ k, 'a[k]': vi })
          i++
        } else {
          t.line(13)
          h.set(k, vj)
          t.vars({ k, 'a[k]': vj })
          j++
        }
        h.hi(k, 'active')
        k++
        aux.unhi()
        h.unhi(k - 1)
        aux.ptr('i', i <= mid ? i : null)
        aux.ptr('j', j <= hi ? j : null)
        h.ptr('k', k <= hi ? k : null)
      }
      // 尾部归并：另一段已空，逐个搬完。每步都要发事件，否则后半段画面会静止
      while (i <= mid) {
        t.line(15)
        const v = snap[i - lo]
        aux.hi(i, 'active')
        aux.ptr('i', i)
        h.set(k, v)
        h.hi(k, 'active')
        t.vars({ i, k, 'tmp[i]': v })
        i++
        k++
        aux.unhi(i - 1)
        h.unhi(k - 1)
      }
      while (j <= hi) {
        t.line(16)
        const v = snap[j - lo]
        aux.hi(j, 'active')
        aux.ptr('j', j)
        h.set(k, v)
        h.hi(k, 'active')
        t.vars({ j, k, 'tmp[j]': v })
        j++
        k++
        aux.unhi(j - 1)
        h.unhi(k - 1)
      }
      aux.ptr('i', null)
      aux.ptr('j', null)
      h.ptr('k', null)
      aux.unhi()
      // 区间限定清理：全局 unhi 会把其他段已就位的 ok 一并抹掉
      h.unhi(Array.from({ length: hi - lo + 1 }, (_, x) => lo + x))
      for (let x = lo; x <= hi; x++) h.hi(x, 'ok')
    }

    const sort = (lo: number, hi: number) => {
      t.pushFrame(`msort(${lo}, ${hi})`)
      try {
        t.line(1)
        t.vars({ lo, hi })
        h.range([lo, hi])
        if (lo >= hi) {
          t.line(2)
          if (lo === hi) h.hi(lo, 'ok')
          return
        }
        t.line(3)
        const mid = (lo + hi) >> 1
        t.vars({ lo, mid, hi })
        t.line(4)
        sort(lo, mid)
        t.line(5)
        sort(mid + 1, hi)
        t.line(6)
        merge(lo, mid, hi)
      } finally {
        t.popFrame()
      }
    }

    sort(0, n - 1)
    h.range(null)
    for (let k = 0; k < n; k++) h.hi(k, 'ok')
    t.out('排序完成')
  },
}

/* ------------------------------- 堆排序 -------------------------------- */

const HEAP_CODE = [
  'static void heapSort(int[] a) {',
  '    int n = a.length;',
  '    for (int i = n / 2 - 1; i >= 0; i--)',
  '        siftDown(a, i, n);            // 自底向上建大根堆',
  '    for (int i = n - 1; i > 0; i--) {',
  '        swap(a, 0, i);                // 堆顶最大值换到末尾',
  '        siftDown(a, 0, i);            // 剩下部分重新成堆',
  '    }',
  '}',
  'static void siftDown(int[] a, int i, int n) {',
  '    while (true) {',
  '        int l = 2*i + 1, r = 2*i + 2, max = i;',
  '        if (l < n && a[l] > a[max]) max = l;',
  '        if (r < n && a[r] > a[max]) max = r;',
  '        if (max == i) break;          // 父节点最大 → 堆性质满足',
  '        swap(a, i, max);',
  '        i = max;',
  '    }',
  '}',
]

export const heapSort: AlgoDef = {
  id: 'heap',
  name: '堆排序',
  cat: 'sort',
  blurb: '把数组看成完全二叉树，先建大根堆，再反复取堆顶。O(n log n)、原地、不稳定。',
  code: HEAP_CODE,
  complexity: { time: 'O(n log n)', space: 'O(1)', best: 'O(n log n)', worst: 'O(n log n)' },
  theory: (n) => 2 * n * Math.log2(Math.max(2, n)),
  input: 'array',
  notes: [
    {
      title: '建堆为什么是 O(n) 而不是 O(n log n)',
      body: '自底向上建堆时，高度为 h 的节点有约 n/2^(h+1) 个，每个下沉代价 O(h)，求和 Σ h·n/2^(h+1) = O(n)。',
      exam: '408 选择题常考「堆排序建初始堆的时间复杂度」——答案是 O(n)。',
    },
    {
      title: '下标关系（从 0 开始存）',
      body: '父 = ⌊(i-1)/2⌋，左孩子 = 2i+1，右孩子 = 2i+2。若从 1 开始存，则父 = ⌊i/2⌋，孩子 = 2i / 2i+1。考试两种写法都出现过，看清下标起点。',
    },
    {
      title: '不稳定 + 原地',
      body: '堆顶与末尾交换是长距离交换，会打乱相等元素次序。空间 O(1)，这是它相对归并的优势。',
      exam: '「空间 O(1) 且时间 O(n log n)」→ 堆排序（快排平均是 O(n log n) 但最坏 O(n²)）。',
    },
    {
      title: '插入与删除',
      body: '大根堆插入：放到末尾后「上浮」；删除堆顶：用末尾元素补位后「下沉」。两者都是 O(log n)。',
    },
  ],
  run(t, { arr }) {
    const max0 = Math.max(1, ...arr.map(Number))
    const h = t.array('main', arr.slice(), { label: '数组（层序存储）', max: max0 })
    const th = t.tree('heap', { label: '堆的完全二叉树形态' })
    const a = h.a
    const n = a.length
    if (n === 0) return

    // 叶子先建、父节点后建：每节点一条事件，避免建树把动画淹没
    const ids: number[] = new Array(n)
    for (let i = n - 1; i >= 0; i--) {
      const l = 2 * i + 1 < n ? ids[2 * i + 1] : null
      const r = 2 * i + 2 < n ? ids[2 * i + 2] : null
      ids[i] = th.node(a[i], { left: l, right: r }) as number
    }
    th.root(ids[0])

    const hiBoth = (i: number, st: 'active' | 'cmp' | 'swap' | 'ok' | 'pivot') => {
      h.hi(i, st)
      th.hi(ids[i], st)
    }
    // 只清堆区 [0, size) 的高亮：区间外已就位的元素绿色自然保留，事件量 O(size)
    const unhiBoth = (size: number) => {
      h.unhi(Array.from({ length: size }, (_, k) => k))
      th.unhi(Array.from({ length: size }, (_, k) => ids[k]))
    }
    const sw = (i: number, j: number) => {
      h.swap(i, j)
      th.setVal(ids[i], a[i])
      th.setVal(ids[j], a[j])
      hiBoth(i, 'swap')
      hiBoth(j, 'swap')
    }

    const siftDown = (start: number, size: number) => {
      let i = start
      t.line(10)
      t.vars({ i, n: size })
      t.line(11)
      while (true) {
        t.line(12)
        const l = 2 * i + 1
        const r = 2 * i + 2
        let mx = i
        t.vars({ i, l, r, max: mx })
        hiBoth(i, 'active')
        if (l < size) {
          t.line(13)
          hiBoth(l, 'cmp')
          t.cnt('比较')
          t.vars({ l, max: mx, 'a[l]': a[l], 'a[max]': a[mx] })
          if (Number(a[l]) > Number(a[mx])) mx = l
        }
        if (r < size) {
          t.line(14)
          hiBoth(r, 'cmp')
          t.cnt('比较')
          t.vars({ r, max: mx, 'a[r]': a[r], 'a[max]': a[mx] })
          if (Number(a[r]) > Number(a[mx])) mx = r
        }
        t.line(15)
        if (mx === i) {
          hiBoth(i, 'active') // 堆性质暂满足但尚未最终就位，瞬态用 active
          break
        }
        t.line(16)
        sw(i, mx)
        t.vars({ i, max: mx, 'a[i]': a[i], 'a[max]': a[mx] })
        i = mx
        unhiBoth(size)
      }
    }

    t.out(`堆排序 · n = ${n} · 建大根堆`)
    for (let i = (n >> 1) - 1; i >= 0; i--) {
      t.line(3)
      t.vars({ i, n })
      t.line(4)
      siftDown(i, n)
      unhiBoth(n)
    }
    t.out('初始堆建立完成：堆顶即全局最大值')
    t.quiz({
      q: 'n 个元素「自底向上」建大根堆的时间复杂度是？',
      options: ['O(n)：越靠近叶子的结点越多，但它们下沉得越浅', 'O(n log n)：n 个结点每个下沉 O(log n)', 'O(log n)'],
      answer: 0,
      hint: '高度 h 的结点约 n/2^(h+1) 个、每个下沉代价 O(h)，求和 Σh·n/2^(h+1) 收敛到 O(n)。O(n log n) 是「逐个插入建堆」的代价。',
    })
    unhiBoth(n)
    hiBoth(0, 'active') // 堆顶是「即将取出的最大值」，不是基准

    for (let i = n - 1; i > 0; i--) {
      t.line(5)
      t.vars({ i, n })
      t.line(6)
      sw(0, i)
      t.vars({ i, top: a[i] })
      t.out(`把堆顶 ${a[i]} 换到下标 ${i}，剩余 ${i} 个元素重新调整`)
      unhiBoth(i + 1)
      h.hi(i, 'ok')
      th.hi(ids[i], 'ok')
      t.line(7)
      siftDown(0, i)
      unhiBoth(i)
      h.hi(i, 'ok')
      th.hi(ids[i], 'ok')
    }
    h.hi(0, 'ok')
    th.hi(ids[0], 'ok')
    t.out('排序完成：数组升序，树形结构已不再是堆')
  },
}
