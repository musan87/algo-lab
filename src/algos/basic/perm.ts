import type { AlgoDef } from '../types'

/* -------------------------------- 全排列 -------------------------------- */

const PERM_CODE = [
  'void permute(int[] a, int k) {',
  '    if (k == a.length) { print(a); return; }   // 得到一个排列',
  '    for (int i = k; i < a.length; i++) {',
  '        swap(a, k, i);                        // 把 a[i] 固定到第 k 位',
  '        permute(a, k + 1);',
  '        swap(a, k, i);                        // 回溯，恢复原状',
  '    }',
  '}',
]

export const permutations: AlgoDef = {
  id: 'permute',
  name: '全排列（回溯）',
  cat: 'backtrack',
  blurb: '第 k 位依次与后面每个位置交换，递归处理 k+1 位，返回时再换回来。',
  code: PERM_CODE,
  complexity: { time: 'O(n · n!)', space: 'O(n)' },
  input: 'array',
  maxN: 4,
  notes: [
    {
      title: '为什么必须换回来',
      body: 'swap 是原地修改共享数组。递归返回后如果不换回来，外层循环后续的 i 就是在被污染的状态上继续，会产生重复或遗漏。回溯 = 「改了要记得还原」。',
      exam: '笔试与机试高频。若要求「去重的全排列」（含重复元素），需加一个「同层已用过的值跳过」的剪枝。',
    },
    {
      title: '另一种写法：used 数组',
      body: '不交换而是用 used[] 标记已选元素，逐个往 path 里放。两种写法等价，used 版本更容易扩展成「带重复剪枝」和「组合」。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, 4).map((x) => Math.abs(Number(x)) % 10)
    const h = t.array('a', a.slice(), { label: '待排列数组（原地交换）' })
    const out = t.array('pick', new Array(a.length).fill(null), {
      label: '当前排列（长度到位即输出一组）',
    })
    let count = 0
    const LIMIT = 8
    let quizzed = false

    t.out(`全排列 · ${a.length} 个元素共 ${Array.from({ length: a.length }, (_, i) => i + 1).reduce((x, y) => x * y, 1)} 种`)

    const walk = (k: number) => {
      if (count >= LIMIT) return
      t.line(2)
      t.vars({ k, n: a.length, count })
      if (k === a.length) {
        count++
        t.vars({ k, count })
        for (let i = 0; i < a.length; i++) out.set(i, h.a[i])
        t.out(`第 ${count} 个排列：[${(h.a as number[]).join(', ')}]`)
        return
      }
      for (let i = k; i < a.length; i++) {
        t.line(3)
        t.vars({ k, i, count })
        if (count >= LIMIT) break
        const selfSwap = i === k
        if (!selfSwap) {
          t.line(4)
          h.swap(k, i)
          t.vars({ k, i, 'a[k]': h.a[k] })
          h.hi([k, i], 'swap')
          t.out(`  固定第 ${k} 位：交换 a[${k}] ↔ a[${i}]`)
        } else {
          // i == k 时 swap 是空操作，不能谎报「交换 +1」
          t.out(`  第 ${k} 位保持自身 a[${k}]（i == k，无需交换）`)
        }
        t.line(5)
        walk(k + 1)
        t.line(6)
        if (!quizzed) {
          quizzed = true
          t.quiz({
            q: '回溯时把 swap(k, i) 再换回来，如果漏掉这一步会怎样？',
            options: [
              '数组停在被改过的状态，同层后续分支在「脏数据」上继续，出现重复或遗漏排列',
              '只是少输出最后一个排列，前面都正确',
              '完全没有影响，因为 swap 不会改变元素集合',
            ],
            answer: 0,
            hint: 'swap 原地修改共享数组。不还原的话，i 递增后处理的是被上一分支污染过的数组，等价于在同一份错误状态上继续枚举，必然重复或漏解。回溯 = 改了要还原。',
          })
        }
        if (!selfSwap) {
          h.swap(k, i)
          t.vars({ k, i, back: 1 })
          t.out(`  回溯：换回 a[${k}] ↔ a[${i}]`)
          h.unhi()
        }
      }
    }
    walk(0)
    t.out(`演示了前 ${count} 个排列（完整 ${a.length}! 个会超出动画预算）`)
    t.out('提示：想要去重排列，需在同层跳过重复值')
  },
}

/* ------------------------------- 子集枚举 ------------------------------- */

const SUB_CODE = [
  'void enumSubsets(int[] a) {',
  '    int n = a.length;',
  '    for (int mask = 0; mask < (1 << n); mask++) {',
  '        for (int i = 0; i < n; i++)',
  '            if ((mask & (1 << i)) != 0)      // 第 i 位为 1 → 选 a[i]',
  '                pick(a[i]);',
  '        output();',
  '    }',
  '}',
]

export const subsets: AlgoDef = {
  id: 'subsets',
  name: '子集枚举（二进制）',
  cat: 'backtrack',
  blurb: '用 mask 的每一位表示「选或不选」，从 0 数到 2ⁿ−1 就遍历完所有子集。',
  code: SUB_CODE,
  complexity: { time: 'O(n · 2ⁿ)', space: 'O(n)' },
  input: 'array',
  maxN: 4,
  notes: [
    {
      title: '为什么是 2ⁿ',
      body: '每个元素独立地「选/不选」两种状态，n 个元素就是 2ⁿ 种组合，与 mask 的取值一一对应。mask 的第 i 位恰好就是 a[i] 的选中状态。',
      exam: 'ICPC 常用。n ≤ 20 时 2ⁿ ≈ 10⁶ 可以暴力；n > 25 就必须换成状压 DP 或折半枚举。',
    },
    {
      title: '常用位运算',
      body: '判断第 i 位：mask & (1<<i)；置 1：mask | (1<<i)；清 0：mask & ~(1<<i)；翻转：mask ^ (1<<i)；最低位 1：mask & -mask。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, 4).map((x) => Math.abs(Number(x)) % 10)
    const n = a.length
    const h = t.array('a', a.slice(), { label: '原数组' })
    const maskBits = t.str('mask', [{ label: 'mask', cells: new Array(n).fill('0') }], {
      label: `mask 的二进制位（共 ${1 << n} 种取值）`,
    })
    const pickView = t.sq('pick', 'queue', { label: '当前子集', title: '已选' })

    t.out(`子集枚举 · ${n} 个元素，共 ${1 << n} 个子集`)
    for (let mask = 0; mask < 1 << n; mask++) {
      t.line(3)
      t.vars({ mask, n })
      // 刷新位显示
      for (let i = 0; i < n; i++) {
        const bit = (mask >> i) & 1
        maskBits.set(0, n - 1 - i, bit ? '1' : '0')
        maskBits.hi(0, n - 1 - i, bit ? 'ok' : 'dim')
      }
      const chosen: number[] = []
      // 清空队列视图（重新推入，视觉上等价）
      while (pickView.size > 0) pickView.pop()
      for (let i = 0; i < n; i++) {
        t.line(4)
        t.vars({ mask, i, n })
        t.line(5)
        if ((mask & (1 << i)) !== 0) {
          t.line(6)
          t.vars({ i, bit: (mask >> i) & 1, pick: a[i] })
          h.hi(i, 'ok')
          pickView.push(a[i])
          chosen.push(a[i])
        }
      }
      t.line(7)
      t.vars({ mask, picked: chosen.length })
      t.out(`mask = ${mask.toString(2).padStart(n, '0')} → 子集 {${chosen.join(', ')}}`)
      h.unhi()
    }
    t.out(`共 ${1 << n} 个子集（含空集与全集）`)
  },
}

/* -------------------------------- 二分答案 ------------------------------- */

const BA_CODE = [
  'int splitArray(int[] a, int m) {',
  '    int lo = max(a), hi = sum(a);       // 答案一定落在 [最大值, 总和]',
  '    while (lo < hi) {',
  '        int mid = (lo + hi) / 2;',
  '        if (feasible(a, m, mid)) hi = mid;   // 可行 → 试着更小',
  '        else lo = mid + 1;',
  '    }',
  '    return lo;',
  '}',
  'boolean feasible(int[] a, int m, int limit) {',
  '    int cnt = 1, sum = 0;',
  '    for (int v : a) {',
  '        if (sum + v > limit) { cnt++; sum = v; }  // 开新段',
  '        else sum += v;',
  '    }',
  '    return cnt <= m;',
  '}',
]

export const binaryAnswer: AlgoDef = {
  id: 'binaryAnswer',
  name: '二分答案（最小化最大值）',
  cat: 'basic',
  blurb: '答案本身单调时，二分答案而不是二分下标。每步用 O(n) 的 feasible 判定收窄一半。',
  code: BA_CODE,
  complexity: { time: 'O(n log Σ)', space: 'O(1)' },
  theory: (n) => n * Math.log2(Math.max(2, n)),
  input: 'array',
  maxN: 8,
  notes: [
    {
      title: '什么时候能二分答案',
      body: '需要「答案 x 可行 ⇒ 所有比 x 大的也可行」这种单调性。本题里 limit 越大越容易分段成功，所以可行区间是后缀，可以二分找下界。',
      exam: 'ICPC 高频套路：「最小化最大值 / 最大化最小值」十个里八个是二分答案 + 贪心判定。关键在于写出 check 函数并证明单调。',
    },
    {
      title: '答案范围怎么定',
      body: '下界要取「单元素的最大值」（一段至少要装下一个元素），上界取「总和」（一段装全部）。范围定错会漏解或死循环。',
    },
    {
      title: '输出的是 lo 还是 hi',
      body: '循环结束时 lo == hi，就是最小可行值。若用「可行就 hi = mid」的写法，答案是 lo；若用「可行就 lo = mid」，要注意死循环（需 mid 上取整）。',
    },
  ],
  run(t, { arr }) {
    const a = arr.slice(0, 8).map((x) => Math.abs(Number(x)) % 100 + 1)
    const m = 3
    const h = t.array('a', a.slice(), { label: `数组（要切成 ${m} 段连续子数组）` })
    const lo0 = Math.max(...a)
    const hi0 = a.reduce((x, y) => x + y, 0)
    t.out(`二分答案 · 切成 ${m} 段，使「最大段和」最小`)
    t.out(`答案范围：lo = 单元素最大值 ${lo0}，hi = 总和 ${hi0}`)

    let lo = lo0
    let hi = hi0
    let round = 0
    while (lo < hi) {
      round++
      t.line(4)
      const mid = (lo + hi) >> 1
      t.vars({ round, lo, hi, mid })
      t.out(`第 ${round} 轮：mid = ${mid}`)
      // feasible：按 mid 为上限贪心分段
      let cnt = 1
      let sum = 0
      let segStart = 0
      h.unhi()
      for (let i = 0; i < a.length; i++) {
        t.line(12)
        t.vars({ i, sum, cnt, limit: mid })
        if (sum + a[i] > mid) {
          t.line(13)
          t.out(`  段${cnt} = [${segStart}, ${i - 1}]，和 ${sum}`)
          cnt++
          sum = a[i]
          segStart = i
          t.vars({ cnt, sum })
        } else {
          t.line(14)
          sum += a[i]
          t.vars({ i, sum })
        }
        h.hi(i, 'cmp')
      }
      t.out(`  段${cnt} = [${segStart}, ${a.length - 1}]，和 ${sum} → 共 ${cnt} 段`)
      t.line(16)
      const ok = cnt <= m
      t.vars({ cnt, m, ok })
      if (round === 1) {
        t.quiz({
          q: 'feasible(mid) 为真时，为什么写 hi = mid 而不是 hi = mid − 1？',
          options: [
            'mid 本身可能就是最终答案，不能把它排除掉，只能收紧上界到 mid',
            '写成 mid − 1 会死循环',
            '因为上界是开区间，mid 本就不在候选里',
          ],
          answer: 0,
          hint: '我们要找最小可行值。mid 可行只说明「答案 ≤ mid」，mid 自己仍是候选，所以 hi = mid。若写 mid−1 就会把正确解丢掉。',
        })
      }
      t.line(5)
      if (ok) {
        hi = mid
        t.vars({ lo, hi, mid })
        t.out(`  ${cnt} ≤ ${m} 可行 → 上界收紧到 ${mid}`)
      } else {
        t.line(6)
        lo = mid + 1
        t.vars({ lo, hi, mid })
        t.out(`  ${cnt} > ${m} 不可行 → 下界抬到 ${mid + 1}`)
      }
    }
    t.line(8)
    t.vars({ lo, round })
    h.unhi()
    t.out(`最小可能的最大段和 = ${lo}`)
  },
}
