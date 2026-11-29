import type { AlgoDef } from '../types'

/* ------------------------------- 冒泡排序 ------------------------------- */

const BUBBLE_CODE = [
  'static void bubbleSort(int[] a) {',
  '    for (int i = 0; i < a.length - 1; i++) {',
  '        boolean swapped = false;             // 本趟是否发生交换',
  '        for (int j = 0; j < a.length - 1 - i; j++) {',
  '            if (a[j] > a[j + 1]) {           // 逆序则交换',
  '                swap(a, j, j + 1);',
  '                swapped = true;',
  '            }',
  '        }',
  '        if (!swapped) break;                 // 整趟无交换 → 已有序',
  '    }',
  '}',
]

export const bubbleSort: AlgoDef = {
  id: 'bubble',
  name: '冒泡排序',
  cat: 'sort',
  blurb: '相邻逆序就交换，每趟把一个最大值「冒」到末尾。稳定、原地。',
  code: BUBBLE_CODE,
  complexity: { time: 'O(n²)', space: 'O(1)', best: 'O(n)', worst: 'O(n²)' },
  theory: (n) => (n * (n - 1)) / 2,
  input: 'array',
  notes: [
    {
      title: '最好情况 O(n) 的前提',
      body: '序列已有序时，第一趟没有任何交换，靠 swapped 标志直接跳出，只需 n-1 次比较。若去掉这个标志，即使有序也要跑满 n(n-1)/2 次。',
      exam: '408 常问「对已有序序列哪个排序最快」：冒泡/插入可到 O(n)，选择/归并/堆排不会退化到 O(n)。',
    },
    {
      title: '每趟结束都能确定一个最终位置',
      body: '第 i 趟结束后，末尾 i+1 个元素已就位，所以内层循环上界是 n-1-i。',
    },
    {
      title: '稳定性：稳定',
      body: '只有 a[j] > a[j+1] 才交换，相等不交换，相对次序不变。',
    },
  ],
  run(t, { arr }) {
    const h = t.array('main', arr.slice(), { label: '待排序序列' })
    const a = h.a
    const n = a.length
    t.out(`冒泡排序 · n = ${n}`)
    for (let i = 0; i < n - 1; i++) {
      t.line(2)
      t.vars({ i, n })
      let swapped = false
      h.range([0, n - 1 - i])
      for (let j = 0; j < n - 1 - i; j++) {
        t.line(4)
        t.vars({ i, j })
        h.ptr('j', j)
        t.line(5)
        t.vars({ j, 'a[j]': a[j], 'a[j+1]': a[j + 1] })
        h.cmp(j, j + 1)
        if (Number(a[j]) > Number(a[j + 1])) {
          t.line(6)
          h.swap(j, j + 1)
          swapped = true // 先更新标志再拍快照，否则快照永远是上一轮的 false
          t.vars({ j, 'a[j]': a[j], 'a[j+1]': a[j + 1], swapped })
        }
        h.unhi([j, j + 1]) // 清掉本对的比较高亮，未排序前缀不再越跑越黄
      }
      t.line(10)
      t.vars({ i, swapped })
      h.ptr('j', null)
      h.hi(n - 1 - i, 'ok')
      t.out(`第 ${i + 1} 趟结束：a[${n - 1 - i}] = ${a[n - 1 - i]} 已就位`)
      if (i === 0) {
        t.quiz({
          q: '对「已经有序」的序列，带 swapped 标志的冒泡排序要做多少次比较？',
          options: ['n−1 次：第一趟没有任何交换，直接跳出', 'n(n−1)/2 次：必须跑满所有趟', 'n log n 次'],
          answer: 0,
          hint: '有序时第一趟只做 n−1 次比较且零交换，swapped 保持 false 触发 break。去掉这个标志才会退化成 n(n−1)/2。',
        })
      }
      if (!swapped) {
        for (let k = 0; k < n; k++) h.hi(k, 'ok')
        t.out('整趟无交换 → 序列已有序，提前结束')
        break
      }
    }
    h.range(null)
    for (let k = 0; k < n; k++) h.hi(k, 'ok')
    t.out('排序完成')
  },
}

/* ------------------------------- 选择排序 ------------------------------- */

const SELECT_CODE = [
  'static void selectionSort(int[] a) {',
  '    for (int i = 0; i < a.length - 1; i++) {',
  '        int min = i;                      // 假定 i 是最小值',
  '        for (int j = i + 1; j < a.length; j++) {',
  '            if (a[j] < a[min]) min = j;   // 记录更小的下标',
  '        }',
  '        if (min != i) swap(a, i, min);    // 只交换一次',
  '    }',
  '}',
]

export const selectionSort: AlgoDef = {
  id: 'selection',
  name: '选择排序',
  cat: 'sort',
  blurb: '每趟在无序区选出最小值，与无序区首元素交换。交换次数最少（≤ n-1），但不稳定。',
  code: SELECT_CODE,
  complexity: { time: 'O(n²)', space: 'O(1)', best: 'O(n²)', worst: 'O(n²)' },
  theory: (n) => (n * (n - 1)) / 2,
  input: 'array',
  notes: [
    {
      title: '比较次数固定为 n(n-1)/2',
      body: '无论输入是否有序，都要扫描整个无序区，所以最好、最坏、平均全是 O(n²)，不存在提前退出。',
      exam: '这是它和冒泡/插入的核心差别：只有「比较次数与初始状态无关」的排序，才无法在有序输入下提速。',
    },
    {
      title: '为什么不稳定',
      body: '例：[5a, 5b, 2]。第一趟 min 指向 2，与 i=0 的 5a 交换，得到 [2, 5b, 5a]，两个 5 的相对次序反了。',
      exam: '408 选择题经典坑：稳定排序集合 = {冒泡, 插入, 归并, 基数}。',
    },
    {
      title: '移动次数最少',
      body: '最多 n-1 次交换（3(n-1) 次移动），在「元素很大、移动昂贵」的场景有优势。',
    },
  ],
  run(t, { arr }) {
    const h = t.array('main', arr.slice(), { label: '待排序序列' })
    const a = h.a
    const n = a.length
    t.out(`选择排序 · n = ${n}`)
    for (let i = 0; i < n - 1; i++) {
      t.line(2)
      t.vars({ i, n })
      let min = i
      h.range([i, n - 1])
      h.ptr('i', i)
      h.ptr('min', min)
      h.hi(i, 'active')
      for (let j = i + 1; j < n; j++) {
        t.line(4)
        t.vars({ i, j, min })
        h.ptr('j', j)
        t.line(5)
        h.cmp(j, min)
        t.vars({ j, min, 'a[j]': a[j], 'a[min]': a[min] })
        if (Number(a[j]) < Number(a[min])) {
          const prevMin = min // 先记住旧 min：更新后 unhi([j, min]) 会变成 unhi([j, j])，旧 min 的 cmp 就漏了
          min = j
          h.ptr('min', min)
          t.vars({ min, 'a[min]': a[min] })
          h.unhi([j, prevMin])
        } else {
          h.unhi([j, min])
        }
      }
      t.line(7)
      if (min !== i) {
        h.swap(i, min)
        t.vars({ i, min, 'a[i]': a[i] })
        t.out(`第 ${i + 1} 趟：最小值 ${a[i]} 从下标 ${min} 换到 ${i}`)
      }
      h.unhi()
      for (let k = 0; k <= i; k++) h.hi(k, 'ok') // 重铺已就位段，否则全被 unhi 抹掉
      h.ptr('j', null)
      h.ptr('min', null)
      if (i === 0) {
        t.quiz({
          q: '选择排序对「已经有序」的数组，比较次数是多少？',
          options: ['仍是 n(n−1)/2 次', 'n−1 次', '0 次'],
          answer: 0,
          hint: '每趟都要扫完整个无序区才能确定最小值，没有提前退出机制。比较次数只由 n 决定，与初始有序度无关。',
        })
      }
    }
    h.ptr('i', null)
    h.range(null)
    for (let k = 0; k < n; k++) h.hi(k, 'ok')
    t.out('排序完成')
  },
}

/* ------------------------------- 插入排序 ------------------------------- */

const INSERT_CODE = [
  'static void insertionSort(int[] a) {',
  '    for (int i = 1; i < a.length; i++) {',
  '        int key = a[i];                  // 待插入元素',
  '        int j = i - 1;',
  '        while (j >= 0 && a[j] > key) {   // 从后往前找位置',
  '            a[j + 1] = a[j];             // 大的元素后移',
  '            j--;',
  '        }',
  '        a[j + 1] = key;                  // 插入空位',
  '    }',
  '}',
]

export const insertionSort: AlgoDef = {
  id: 'insertion',
  name: '直接插入排序',
  cat: 'sort',
  blurb: '把当前元素插入到前面已有序的子序列中。近乎有序时极快，是希尔排序的基础。',
  code: INSERT_CODE,
  complexity: { time: 'O(n²)', space: 'O(1)', best: 'O(n)', worst: 'O(n²)' },
  theory: (n) => (n * (n - 1)) / 4,
  input: 'array',
  notes: [
    {
      title: '最好 O(n)、最坏 O(n²)',
      body: '已有序时每个元素只比较 1 次、不移动，共 n-1 次比较；逆序时第 i 个元素要比较 i 次并移动 i 次，总计约 n²/2。',
      exam: '「对基本有序的序列，哪个排序最快」——直接插入（以及冒泡）是标准答案。',
    },
    {
      title: '稳定性：稳定',
      body: '循环条件是 a[j] > key 而非 >=，相等时停止后移，等值元素相对次序不变。',
    },
    {
      title: '折半插入排序',
      body: '用折半查找确定插入位置，比较次数降到 O(n log n)，但移动次数仍是 O(n²)，总时间仍为 O(n²)。',
      exam: '408 高频：折半插入只减少比较次数，不减少移动次数，时间复杂度不变。',
    },
  ],
  run(t, { arr }) {
    const h = t.array('main', arr.slice(), { label: '待排序序列' })
    const a = h.a
    const n = a.length
    t.out(`直接插入排序 · n = ${n}`)
    if (n) h.hi(0, 'ok')
    for (let i = 1; i < n; i++) {
      t.line(2)
      t.vars({ i, n })
      const key = Number(a[i])
      t.line(3)
      t.vars({ i, key })
      h.hi(i, 'active') // 取出的 key 是「当前处理元素」，不是基准
      h.ptr('key', i)
      t.out(`取出 key = ${key}，在前面 ${i} 个有序元素中找位置`)
      let j = i - 1
      t.line(4)
      t.vars({ i, j, key })
      while (j >= 0) {
        t.line(5)
        h.ptr('j', j)
        // key 已取出，a[i] 会被后移覆盖，因此直接与 key 比较
        t.cnt('比较')
        h.hi(j, 'cmp')
        t.vars({ j, key, 'a[j]': a[j] })
        if (Number(a[j]) <= key) break
        t.line(6)
        h.set(j + 1, a[j])
        t.vars({ j, moved: a[j + 1] })
        j--
      }
      t.line(9)
      h.set(j + 1, key)
      t.vars({ j, pos: j + 1, key })
      h.unhi()
      for (let k = 0; k <= i; k++) h.hi(k, 'ok')
      h.ptr('j', null)
      h.ptr('key', null)
      if (i === 1) {
        t.quiz({
          q: '折半插入排序把「查找插入位置」的比较次数降到 O(n log n)，它的时间复杂度是？',
          options: ['仍是 O(n²)：元素后移的移动次数没变', '降为 O(n log n)', '降为 O(n)'],
          answer: 0,
          hint: '折半只优化了「找位置」的比较，插入时整体后移的移动次数依旧是 O(n²)，瓶颈没变，所以总时间仍是 O(n²)。',
        })
      }
    }
    for (let k = 0; k < n; k++) h.hi(k, 'ok')
    t.out('排序完成')
  },
}
