import type { AlgoDef } from '../types'

const CODE = [
  'void shellSort(int[] a) {',
  '    for (int gap = a.length / 2; gap > 0; gap /= 2) {   // 增量每次折半',
  '        for (int i = gap; i < a.length; i++) {',
  '            int key = a[i];',
  '            int j = i;',
  '            while (j >= gap && a[j - gap] > key) {      // 组内直接插入',
  '                a[j] = a[j - gap];',
  '                j -= gap;',
  '            }',
  '            a[j] = key;',
  '        }',
  '    }',
  '}',
]

export const shellSort: AlgoDef = {
  id: 'shell',
  name: '希尔排序',
  cat: 'sort',
  blurb: '按增量分组做插入排序，增量逐步折半。让元素大步长接近目标位置，最后 gap=1 时几乎有序。',
  code: CODE,
  complexity: { time: 'O(n^1.3)~O(n²)', space: 'O(1)', best: 'O(n log n)', worst: 'O(n²)' },
  theory: (n) => n * Math.log2(Math.max(2, n)) * 0.8,
  input: 'array',
  notes: [
    {
      title: '时间复杂度取决于增量序列',
      body: 'Shell 原始序列（n/2, n/4, …, 1）最坏 O(n²)；Hibbard 序列（2^k−1）最坏 O(n^1.5)；Sedgewick 序列可到 O(n^1.3)。目前没有公认最优序列，也还没证明下界。',
      exam: '408 只要求掌握「希尔排序的时间复杂度与增量序列有关，约为 O(n^1.3)，最坏 O(n²)」，不要求推导。',
    },
    {
      title: '为什么不稳定',
      body: '相同元素可能被分到不同组，跨组移动会打乱它们的相对次序。例：[2a, 2b, 1, 3] 在 gap=2 时就会把 2a 换到 2b 后面。',
      exam: '「稳定排序有哪些」必背：冒泡、插入、归并、基数。希尔不在其中。',
    },
    {
      title: '为什么比直接插入快',
      body: '直接插入排序在「近乎有序」时接近 O(n)，但元素一次只能移动一位。希尔先用大步长让元素快速接近目标位置，减少后期的移动总量。',
    },
    {
      title: '增量必须最后为 1',
      body: 'gap=1 时就是普通插入排序，保证最终完全有序。如果增量序列不以 1 结尾，结果可能只是「分组有序」而非全局有序。',
    },
  ],
  run(t, { arr }) {
    const h = t.array('main', arr.slice(), { label: '待排序序列' })
    const a = h.a
    const n = a.length
    t.out(`希尔排序 · n = ${n} · 增量从 ${Math.floor(n / 2)} 开始折半`)

    let quizzed = false
    for (let gap = Math.floor(n / 2); gap > 0; gap = Math.floor(gap / 2)) {
      t.line(2)
      t.vars({ gap, n })
      t.out(`—— 当前增量 gap = ${gap}，分成 ${gap} 个组 ——`)
      for (let i = gap; i < n; i++) {
        t.line(3)
        t.vars({ gap, i, n })
        const key = Number(a[i])
        t.line(4)
        t.vars({ i, key })
        h.hi(i, 'active') // 取出的 key 是「当前处理元素」，不是基准
        h.ptr('key', i)
        let j = i
        t.line(5)
        t.vars({ i, j, gap, key })
        while (j >= gap) {
          t.line(6)
          h.ptr('j', j)
          // key 已单独取出，a[i] 会被覆盖，因此直接与 key 比较
          t.cnt('比较')
          h.hi(j - gap, 'cmp')
          t.vars({ j, gap, key, 'a[j-gap]': a[j - gap] })
          if (Number(a[j - gap]) <= key) break
          t.line(7)
          h.set(j, a[j - gap])
          t.vars({ j, moved: a[j] })
          j -= gap
        }
        t.line(10)
        h.set(j, key)
        t.vars({ j, key })
        h.unhi()
        t.out(`  把 key = ${key} 插入到下标 ${j}`)
        h.ptr('j', null)
        h.ptr('key', null)
      }
      if (!quizzed) {
        quizzed = true
        t.quiz({
          q: '希尔排序为什么是「不稳定」的？',
          options: [
            '相同元素可能被分到不同组，跨组移动会打乱它们的相对次序',
            '因为增量每次折半会出现小数',
            '因为最后一趟 gap=1 是插入排序，而插入排序不稳定',
          ],
          answer: 0,
          hint: '稳定性要求相等元素的相对次序不变。分组后两个相等元素可能落在不同组，大步长交换会让后者跑到前者前面，之后再也没机会换回来。',
        })
      }
    }
    for (let k = 0; k < n; k++) h.hi(k, 'ok')
    t.out(`排序完成：${a.slice(0, 20).join(' ')}${a.length > 20 ? ' …' : ''}`)
  },
}
