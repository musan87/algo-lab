import type { AlgoDef } from '../types'
import { strSpec } from '../inputSpecs'

/* ---------------------------- Manacher 最长回文 ---------------------------- */

const CODE = [
  'String manacher(String s) {',
  '    String e = "#" + String.join("#", s.split("")) + "#";',
  '    int m = e.length(), mid = 0, r = -1; // 盒 [mid-p[mid], r]（闭区间）',
  '    int[] p = new int[m];                 // p[i] = 以 i 为中心的回文半径',
  '    int best = 0, bestI = 0;',
  '    for (int i = 0; i < m; i++) {',
  '        if (i <= r)                       // 在盒内：镜像半径可复用',
  '            p[i] = Math.min(r - i, p[2 * mid - i]);',
  '        while (i - p[i] - 1 >= 0 && i + p[i] + 1 < m &&',
  '               e[i - p[i] - 1] == e[i + p[i] + 1])',
  '            p[i]++;                       // 扩展成功，半径 +1',
  '        if (i + p[i] > r) { mid = i; r = i + p[i]; }  // 盒子只右移',
  '        if (p[i] > best) { best = p[i]; bestI = i; }',
  '    }',
  '    int start = (bestI - best) / 2;       // 换回原串下标',
  '    return s.substring(start, start + best);',
  '}',
]

export const manacher: AlgoDef = {
  id: 'manacher',
  name: 'Manacher 最长回文子串',
  cat: 'string',
  blurb: '插分隔符把奇偶回文统一，再用最右回文盒复用镜像半径，线性时间求出所有回文中心。',
  code: CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  theory: (n) => n * 2,
  input: 'scale',
  noCompare: true,
  maxN: 16,
  inputSpec: strSpec('输入字符串', 'abacabad'),
  notes: [
    {
      title: '三种做法的差距',
      body:
        '暴力枚举所有子串逐个验证是 O(n³)；中心扩展对 2n-1 个中心各向两侧扩一次，最坏 O(n²)（如 "aaaa…" 串）；' +
        'Manacher 借「回文盒 + 镜像」跳过盒内已确定的比较，整体 O(n)。',
      exam:
        '408 只考 KMP，Manacher 是 ICPC / 机试的回文首选：求最长回文子串、回文子串计数、双倍回文都靠它。',
    },
    {
      title: '为什么是线性的：右端点只增不减',
      body:
        '每次「扩展成功」都会让 p[i] 加一，而扩展成功必然让 i + p[i] 变大并触发盒子更新，所以盒子右端点 r 单调不减、' +
        '上界为 m = 2n+1。整个循环里 while 的成功次数总和不超过 m，镜像初始化是 O(1)，因此总复杂度 O(n)。' +
        '换句话说：每个字符最多被成功扩展一次，被跳过（镜像）的部分不再重复比较。',
    },
    {
      title: '为什么要插 #',
      body:
        '偶数长度回文（如 "abba"）没有中心字符，无法用「一个中心」描述。插入分隔符后扩展串形如 "#a#b#b#a#"，' +
        '每个回文都有唯一中心，奇偶统一。扩展串长 m = 2n+1，p[i] 恰等于该中心在原串中的回文长度，' +
        '答案起点 = (bestI - best) / 2，不需要再做奇偶分支。',
    },
    {
      title: '镜像为什么可以照抄',
      body:
        '本实现统一用**闭区间**表示回文盒：盒子 = [mid - p[mid], r]，其中 r = mid + p[mid] 是盒内最右下标（初始 r = -1 表示空盒）。' +
        '盒内 i 的镜像 mi = 2*mid - i 与 i 关于中心对称，两侧字符完全一样，所以 p[i] 至少是 p[mi]。' +
        '但镜像半径可能伸出盒子（盒子外没有对称保证），故要截断成 min(r - i, p[mi])，剩下的部分再暴力扩展。' +
        '这一步「截断」正是 O(n²) 变 O(n) 的关键。',
    },
  ],
  run(t, input) {
    const custom = input?.custom?.str as string | undefined
    const raw = (custom ?? 'abacabad').replace(/\s+/g, '')
    const s = (raw || 'abacabad').slice(0, 16)
    const n = s.length
    // 扩展串：n 个字符 + n+1 个 '#'，长度 m = 2n+1，奇偶回文统一成「以某格为中心」
    const e = '#' + s.split('').join('#') + '#'
    const m = e.length

    // 上行只把原串字符放在奇数格（与扩展串逐列对齐），偶数格留空 —— 一眼看出谁是谁的分隔符
    const sv = t.str(
      's',
      [
        { label: '原串', cells: e.split('').map((_, j) => (j % 2 === 1 ? s[(j - 1) / 2] : null)) },
        { label: '扩展串', cells: e.split('') },
      ],
      { label: `Manacher · s = "${s}"，扩展串 e = "${e}"（两行逐列对齐）` },
    )
    const p = new Array<number>(m).fill(0)
    const ph = t.array('p', p.slice(), {
      label: 'p[i]：以 i 为中心的回文半径（数值恰好等于该回文在原串中的长度）',
    })

    t.out(`Manacher · s = "${s}"（长度 ${n}）`)
    if (raw.length > 16) t.out(`输入超过 16 字符，只演示前 16 个（扩展串 ${m} 格已足够看清盒子机制）`)
    t.out(`扩展串 e = "${e}"：插入 ${n + 1} 个 '#' 后，偶数长度回文也有唯一中心`)
    t.line(4)
    t.out('p 数组全部初始化为 0：半径从 0 开始，只增不减')

    let mid = 0 // 最右回文盒的中心
    let r = -1 // 盒子最右下标（闭区间）：盒子 = [mid - p[mid], r]，r = -1 表示空盒
    let best = 0
    let bestI = 0
    let expCnt = 0
    let mirrorCnt = 0

    for (let i = 0; i < m; i++) {
      t.line(6)
      sv.unhi()
      sv.ptr('i', { row: 1, col: i })
      if (i % 2 === 1) sv.ptr('c', { row: 0, col: i }) // 中心落在原串某个字符上
      else sv.ptr('c', null)
      t.vars({ i, mid, r, 盒内余量: Math.max(0, r - i + 1) })

      // 先把「最右回文盒」画出来（紫），再把当前已确定回文画绿：盒子外的那截正是还要暴力试的部分
      for (let k = Math.max(0, mid - p[mid]); k <= Math.min(r, m - 1); k++) sv.hi(1, k, 'visit')
      for (let k = Math.max(0, i - p[i]); k <= Math.min(i + p[i], m - 1); k++) sv.hi(1, k, 'ok')
      sv.hi(1, i, 'active') // active 最后上色：p[i] = 0 时也不会被上面的 ok 盖掉

      if (i <= r) {
        // ① 镜像复用：盒子内部的对称性保证 p[i] ≥ p[mi]，但最多只能用到盒边
        t.line(7)
        const mi = 2 * mid - i
        t.vars({ i, mid, r, mi }) // 镜像下标先算出来，别让 7→8 变成空跳
        t.line(8)
        p[i] = Math.min(r - i, p[mi])
        ph.set(i, p[i])
        ph.hi(i, 'ok') // setv 会把格子刷成 swap(橙)，这里覆盖成「已确定」
        mirrorCnt++
        t.cnt('镜像')
        sv.hi(1, mi, 'cmp')
        t.vars({ i, mi, r, 'p[i]': p[i], 'p[mi]': p[mi] })
        t.out(
          `i=${i} 在盒 [${Math.max(0, mid - p[mid])}, ${r}] 内 → 镜像 mi=2*${mid}-${i}=${mi}，` +
            `p[${i}] 先取 min(r-i=${r - i}, p[mi]=${p[mi]}) = ${p[i]}`,
        )
      } else {
        t.vars({ i, mid, r })
        t.out(`i=${i} 在盒外（i > r=${r}）→ 没有镜像可借，从半径 0 开始暴力扩展`)
      }

      // ② 暴力扩展：只有在盒外那一截才真的需要逐个字符比较
      let step = 0
      while (i - p[i] - 1 >= 0 && i + p[i] + 1 < m && e[i - p[i] - 1] === e[i + p[i] + 1]) {
        t.line(9)
        t.vars({ i, 'p[i]': p[i], 待比: `e[${i - p[i] - 1}] vs e[${i + p[i] + 1}]` })
        t.line(11)
        p[i]++
        step++
        expCnt++
        ph.set(i, p[i])
        ph.hi(i, 'active') // 覆盖 setv 留下的 swap(橙)
        t.cnt('扩展')
        t.vars({ i, 'p[i]': p[i], 左: e[i - p[i]], 右: e[i + p[i]] })
        sv.hi(1, i - p[i], 'cmp')
        sv.hi(1, i + p[i], 'cmp')
        sv.hi(1, i, 'ok')
        t.out(
          `  扩展成功：e[${i - p[i]}]='${e[i - p[i]]}' == e[${i + p[i]}]='${e[i + p[i]]}' → p[${i}] = ${p[i]}`,
        )
      }
      // ③ 停下来说明「撞墙」还是「字符不等」，这也是镜像与扩展的分界证据
      const l1 = i - p[i] - 1
      const r1 = i + p[i] + 1
      const why =
        l1 < 0 || r1 >= m ? '已撞到扩展串边界' : `e[${l1}]='${e[l1]}' ≠ e[${r1}]='${e[r1]}'`
      t.out(`  停止扩展：${why}（本轮成功 ${step} 次）`)
      for (let k = Math.max(0, i - p[i]); k <= Math.min(i + p[i], m - 1); k++) sv.hi(1, k, 'ok')

      // ④ 盒子更新：右端点只增不减 —— 这是线性复杂度的根本原因
      if (i + p[i] > r) {
        t.line(12)
        const or = r
        mid = i
        r = i + p[i]
        t.vars({ mid, r })
        t.out(`  盒子右端点 ${or} → ${r}（右移 ${r - or}），中心 mid = ${mid}`)
      }
      if (p[i] > best) {
        t.line(13)
        best = p[i]
        bestI = i
        t.vars({ best, bestI })
        t.out(`  刷新答案：以 ${i} 为中心，回文长度 ${best}（原串起点 ${Math.floor((i - best) / 2)}）`)
      }
      sv.unhi()
      sv.hi(1, i, 'active')
    }

    // ⑤ 换回原串：扩展串的半径就是原串的回文长度，起点 = (中心 - 半径) / 2
    t.line(15)
    ph.unhi() // 柱状图收尾：清掉 setv 残留的 swap 橙色，只留最终答案高亮
    sv.ptr('i', null)
    sv.ptr('c', null)
    sv.unhi()
    const start = Math.floor((bestI - best) / 2)
    const ans = s.slice(start, start + best)
    for (let k = start; k < start + best; k++) sv.hi(0, 2 * k + 1, 'ok')
    for (let k = bestI - best; k <= bestI + best; k++) if (k >= 0 && k < m) sv.hi(1, k, 'path')
    t.out(`起点 = (bestI - best) / 2 = (${bestI} - ${best}) / 2 = ${start}`)
    t.line(16)
    t.out(`最长回文子串 "${ans}"（长度 ${best}，半径 p[${bestI}] = ${p[bestI]}）`)
    t.out(
      `成功扩展 ${expCnt} 次、镜像复用 ${mirrorCnt} 次，扩展串长 m = ${m}：` +
        `每个字符最多被成功扩展一次 → O(n)`,
    )
    t.out('对比：中心扩展最坏 O(n²)、暴力枚举子串 O(n³)；差别全在「盒内不再重比」这一条')
  },
}
