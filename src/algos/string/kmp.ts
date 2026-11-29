import type { AlgoDef } from '../types'
import { kmpSpec } from '../inputSpecs'

const CODE = [
  'int[] buildNext(char[] p) {',
  '    int[] next = new int[p.length];',
  '    next[0] = -1;',
  '    int j = 0, k = -1;',
  '    while (j < p.length - 1) {',
  '        if (k == -1 || p[j] == p[k]) {',
  '            j++; k++; next[j] = k;',
  '        } else {',
  '            k = next[k];              // 回退到更短的公共前后缀',
  '        }',
  '    }',
  '    return next;',
  '}',
  'int kmp(char[] s, char[] p, int[] next) {',
  '    int i = 0, j = 0;',
  '    while (i < s.length && j < p.length) {',
  '        if (j == -1 || s[i] == p[j]) { i++; j++; }',
  '        else j = next[j];             // 文本指针 i 永不回退',
  '    }',
  '    return j == p.length ? i - j : -1;',
  '}',
]

export const kmp: AlgoDef = {
  id: 'kmp',
  name: 'KMP 字符串匹配',
  cat: 'string',
  blurb: 'next 数组记录最长公共前后缀，失配时模式串自己滑动，文本指针不回退。',
  code: CODE,
  complexity: { time: 'O(n + m)', space: 'O(m)' },
  theory: (n) => n * 2,
  input: 'scale',
  noCompare: true,
  maxN: 14,
  inputSpec: kmpSpec,
  notes: [
    {
      title: 'next 数组到底记的是什么',
      body: 'next[j] = p[0..j-1] 的最长相等前后缀长度。失配时把模式串右滑，使前缀对齐到刚才的后缀位置，即 j = next[j]，而不是 j = 0 重头再来。',
      exam: '408 必考手算 next 数组。注意教材定义有两种：一种 next[0] = -1（本实现），一种 next[0] = 0，两者整体差 1，答题时看清题目约定。',
    },
    {
      title: '为什么 i 不回退',
      body: '因为模式串的前缀已经和文本的某段后缀匹配上了，这段信息由 next 保存。文本指针回退意味着丢弃已知信息，那才是 O(nm) 的朴素匹配。',
    },
    {
      title: '复杂度',
      body: '求 next 是 O(m)，匹配是 O(n)。虽然 while 里 j 会回退，但 j 每次回退至少减 1，而 i 只增不减，均摊下来 j 的总增加量不超过 n，所以整体 O(n+m)。',
    },
    {
      title: 'nextval（优化的 next）',
      body: '当 p[j] == p[next[j]] 时，回退过去必然再次失配，可再往前跳一次，得到 nextval。这是对 KMP 的常数优化，不改变复杂度。',
      exam: '真题常要求「求 next 数组和 nextval 数组」，两者都要会手算。',
    },
  ],
  run(t, input) {
    const customText = input?.custom?.text as string | undefined
    const customPat = input?.custom?.pat as string | undefined
    const arr = input.arr
    const text =
      customText ??
      arr
        .map((x) => 'ab'[Math.floor(Math.abs(Number(x))) % 2]) // floor 防小数下标得 undefined
        .slice(0, 14)
        .join('')
    const pStart = Math.max(0, Math.min(3, text.length - 4))
    const pat = customPat ?? (text.slice(pStart, pStart + 4) || 'abab')

    // 三行对齐：文本 / 模式（可滑动）/ next（跟着模式一起滑）
    const sv = t.str(
      's',
      [
        { label: '文本', cells: text.split('') },
        { label: '模式', cells: pat.split('') },
        { label: 'next', cells: pat.split('').map(() => null) },
      ],
      { label: '文本 · 模式串 · next 数组（对齐显示）' },
    )
    const next: number[] = new Array(pat.length).fill(0)
    const slide = (off: number) => {
      sv.off(1, off)
      sv.off(2, off)
    }

    t.out(`KMP · 文本 "${text}" · 模式串 "${pat}"`)
    t.out('第一步：求模式串的 next 数组')

    /* ---------------------------- 求 next ---------------------------- */
    next[0] = -1
    sv.set(2, 0, -1)
    t.line(3)
    t.out('next[0] = -1（约定：失配时模式串整体右移一位）')
    let j = 0
    let k = -1
    while (j < pat.length - 1) {
      t.line(5)
      t.vars({ j, k, 'p[j]': pat[j], 'p[k]': k >= 0 ? pat[k] : '—' })
      sv.ptr('j', { row: 1, col: j })
      sv.ptr('k', k >= 0 ? { row: 1, col: k } : null) // k = −1 时清掉残留列指针
      sv.hi(1, j, 'active')
      if (k >= 0) sv.hi(1, k, 'cmp')
      t.line(6)
      const same = k === -1 || pat[j] === pat[k]
      t.vars({
        j,
        k,
        比较: k === -1 ? 'k = −1（虚拟位）' : `p[${j}]='${pat[j]}' ${same ? '=' : '≠'} p[${k}]='${pat[k]}'`,
      })
      if (same) {
        t.line(7)
        j++
        k++
        next[j] = k
        t.vars({ j, k, 'next[j]': next[j] })
        sv.set(2, j, k)
        sv.hi(2, j, 'ok')
        t.cnt('比较')
        t.out(k >= 1 ? `p[${j - 1}] 与 p[${k - 1}] 相同 → next[${j}] = ${k}` : `k 原为 −1（无前缀可借）→ next[${j}] = 0`)
      } else {
        t.line(9)
        const oldK = k
        k = next[k]
        t.cnt('比较')
        // 标签写明「回退前的 k」：否则 next[j] 会被误读成更新后下标的值
        t.vars({ j, k, [`next[${oldK}]`]: k })
        t.out(`p[${j}] ≠ p[${oldK}] → k 回退到 next[${oldK}] = ${k}`)
        if (k < 0) sv.ptr('k', null)
      }
      sv.unhi()
    }
    sv.ptr('j', null)
    sv.ptr('k', null)
    t.out(`next = [${next.join(', ')}]`)

    /* ---------------------------- 匹配 ---------------------------- */
    t.out('第二步：用 next 做匹配（文本指针 i 不回退）')
    t.quiz({
      q: '失配时为什么文本指针 i 不回退，只让模式串 j 跳到 next[j]？',
      options: ['next 已记录已匹配部分的最长相等前后缀，跳过的比较确定无效', '文本太长回退慢', '为了节省内存'],
      answer: 0,
      hint: '已匹配的文本子串信息全部编码在 next 里，回退 i 只会重复比较。',
    })
    let i = 0
    j = 0
    let found = -1
    while (i < text.length && j < pat.length) {
      t.line(16)
      t.vars({ i, j, sc: text[i], pc: j >= 0 ? pat[j] : '—' }) // j = −1 时别去读 pat[-1]
      slide(Math.max(0, i - j))
      sv.ptr('i', { row: 0, col: i })
      sv.ptr('j', j >= 0 ? { row: 1, col: j } : null)
      sv.hi(0, i, 'active')
      if (j >= 0) sv.hi(1, j, 'cmp')
      if (j === -1 || text[i] === pat[j]) {
        t.line(17)
        t.cnt('比较')
        t.out(
          j === -1
            ? `s[${i}]='${text[i]}' 与「虚拟位」通过 → i 后移、j 归 0`
            : `s[${i}]='${text[i]}' 与 p[${j}] 匹配 → i、j 同时后移`,
        )
        i++
        j++
        t.vars({ i, j })
      } else {
        t.line(18)
        t.cnt('比较')
        const oldJ = j
        const nxt = next[oldJ]
        t.out(`s[${i}]='${text[i]}' ≠ p[${oldJ}]='${pat[oldJ]}' → j 跳到 next[${oldJ}] = ${nxt}`)
        j = nxt
        // 标签用「回退前的下标」：更新后的 j 已等于 next[oldJ]，直接写 next[j] 会自指
        t.vars({ i, j, [`next[${oldJ}]`]: nxt })
        if (j < 0) sv.ptr('j', null) // j 变 −1 时清掉残留的列指针
      }
      sv.unhi()
    }
    t.line(16)
    if (j >= pat.length) {
      found = i - j
      t.out(`匹配成功！模式串出现在下标 ${found}`)
      for (let c = found; c < found + pat.length; c++) sv.hi(0, c, 'ok')
    } else {
      t.out('匹配失败：模式串不在文本中')
    }
    sv.ptr('i', null)
    sv.ptr('j', null)
    t.line(20)
    t.vars({ found })
    t.out(found >= 0 ? `返回 ${found}` : '返回 -1')
  },
}
