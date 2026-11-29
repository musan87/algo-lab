import type { AlgoDef } from '../types'

const CODE = [
  'static void quickSort(int[] a, int lo, int hi) {',
  '    if (lo >= hi) return;              // 区间长度 ≤ 1，天然有序',
  '    int p = partition(a, lo, hi);      // 基准归位，返回其下标',
  '    quickSort(a, lo, p - 1);           // 递归左半',
  '    quickSort(a, p + 1, hi);           // 递归右半',
  '}',
  '',
  'static int partition(int[] a, int lo, int hi) {',
  '    int pivot = a[hi];                 // 取末元素为基准',
  '    int i = lo;                        // i：小于区的下一个空位',
  '    for (int j = lo; j < hi; j++) {',
  '        if (a[j] < pivot) {            // 发现更小的元素',
  '            swap(a, i, j);             // 换到小于区末尾',
  '            i++;',
  '        }',
  '    }',
  '    swap(a, i, hi);                    // 基准归位到 i',
  '    return i;',
  '}',
]

export const quickSort: AlgoDef = {
  id: 'quick',
  name: '快速排序',
  cat: 'sort',
  blurb: '分治 + 划分。平均 O(n log n)，最坏 O(n²)，不稳定，原地。',
  code: CODE,
  complexity: { time: 'O(n log n)', space: 'O(log n)', best: 'O(n log n)', worst: 'O(n²)' },
  theory: (n) => n * Math.log2(Math.max(2, n)),
  input: 'array',
  notes: [
    {
      title: '为什么最坏是 O(n²)',
      body:
        '每次划分只能分出 1 个和 n-1 个时（已有序或逆序，且取末元素为基准），递归深度 n，每层代价 O(n)，总计 O(n²)。',
      exam: '2019 年 408 真题：对已排好序的序列用快排（取首元素为基准），比较次数为 O(n²)。',
    },
    {
      title: '稳定性：不稳定',
      body: '划分过程中的长距离交换（尤其 swap(a, i, hi) 那一手）会把相等元素甩到彼此前后，相对次序无法保证。想稳定就用归并。',
      exam: '常与「稳定排序有哪些」一起考：冒泡、插入、归并、基数稳定；选择、快排、堆排、希尔不稳定。',
    },
    {
      title: '空间复杂度 O(log n)',
      body: '递归栈深度。平均 log n，最坏 n（退化为链）。这也是它与归并排序的关键差异：归并要 O(n) 辅助空间。',
    },
    {
      title: '一趟划分的结果',
      body:
        'Lomuto 划分（本实现）结束后：基准左边全部 < 基准，右边全部 ≥ 基准，且基准落在最终位置上。Hoare 双向划分一趟后基准不一定归位。',
      exam: '408 常考「一趟快速排序后序列是什么样」，注意区分 Lomuto 与 Hoare 两种写法。',
    },
  ],
  run(t, { arr }) {
    const h = t.array('main', arr.slice(), { label: '待排序序列' })
    const a = h.a

    t.out(`快速排序 · n = ${arr.length} · 基准取区间末元素`)

    const qs = (lo: number, hi: number, depth: number) => {
      t.pushFrame(`qsort(${lo}, ${hi})`)
      try {
        t.line(1)
        t.vars({ lo, hi, depth })
        h.range([lo, hi])
        if (lo > hi) {
          h.range(null)
          return
        }
        if (lo === hi) {
          t.line(2)
          t.vars({ lo })
          h.hi(lo, 'ok')
          t.out(`[${lo}] 只剩一个元素 ${a[lo]}，天然有序`)
          h.range(null)
          return
        }
        t.line(3)
        const p = partition(lo, hi, depth)
        t.line(4)
        t.vars({ lo, hi, p })
        if (p - 1 >= lo) qs(lo, p - 1, depth + 1)
        t.line(5)
        if (p + 1 <= hi) qs(p + 1, hi, depth + 1)
        h.range(null)
      } finally {
        t.popFrame()
      }
    }

    const partition = (lo: number, hi: number, depth: number): number => {
      t.line(9) // int pivot = a[hi];
      const pivot = Number(a[hi])
      t.vars({ lo, hi, pivot })
      h.hi(hi, 'pivot')
      h.ptr('基准', hi)
      t.out(`划分 [${lo}, ${hi}]，基准 = a[${hi}] = ${pivot}`)

      t.line(10)
      let i = lo
      h.ptr('i', i)

      for (let j = lo; j < hi; j++) {
        t.line(11)
        t.vars({ i, j, pivot })
        h.ptr('j', j)
        t.line(12)
        const smaller = Number(a[j]) < pivot
        t.vars({ j, 'a[j]': a[j], pivot })
        h.cmp(j, j) // 计数 + 只高亮 j，不动基准柱的紫色
        if (smaller) {
          t.line(13)
          const moved = a[j]
          if (i !== j) {
            h.swap(i, j)
            t.vars({ i, j, 'a[i]': a[i] })
            t.out(`a[${j}] = ${moved} < ${pivot} → 换到位置 ${i}`)
          }
          t.line(14)
          i++
          h.ptr('i', i)
          t.vars({ i })
        }
        // 每轮清掉本轮比较/交换的高亮（i 已自增，被交换的旧位置是 i-1）。
        // 保护：i-1 < lo 时那是上一轮已归位的基准（ok 绿），不能抹；
        // i 本身不该出现在列表里——i === hi 时它就是当前基准柱（pivot 紫）
        const stale = [j]
        if (i - 1 >= lo) stale.push(i - 1)
        h.unhi(stale)
      }

      t.line(17)
      if (i !== hi) h.swap(i, hi)
      t.line(18)
      t.vars({ p: i, pivot })
      // 只清本划分区间的高亮：区间外已归位的基准绿色自然保留，且事件量 O(range)
      h.unhi(Array.from({ length: hi - lo + 1 }, (_, k) => lo + k))
      h.hi(i, 'ok')
      h.ptr('基准', null)
      h.ptr('i', null)
      h.ptr('j', null)
      t.out(`基准 ${pivot} 归位到下标 ${i}`)
      if (lo === 0 && hi === a.length - 1) {
        t.quiz({
          q: '此时基准左边、右边的元素，分别是相对它大还是小？接下来要怎么做？',
          options: ['左小右大；对左右两个区间各递归一次', '已经全部有序，直接结束', '左右都无序；把整个数组重新快排'],
          answer: 0,
          hint: '划分保证左边 ≤ pivot ≤ 右边，但两侧内部无序——所以分别递归。',
        })
      }
      return i
    }

    qs(0, arr.length - 1, 0)

    h.unhi()
    h.range(null)
    for (let k = 0; k < a.length; k++) h.hi(k, 'ok')
    t.out(`排序完成：${a.slice(0, 24).join(' ')}${a.length > 24 ? ' …' : ''}`)
  },
}
