import type { AlgoDef } from '../types'
import type { GEdge, GNode, Id } from '../../core/types'
import { wordsSpec, strSpec } from '../inputSpecs'

/* ---------------------------------- Trie --------------------------------- */

const WORDS = ['app', 'apple', 'ape', 'bat']

const TRIE_CODE = [
  'void insert(String w) {',
  '    int p = 0;                       // 从根出发',
  '    for (char c : w.toCharArray()) {',
  '        if (child[p][c] == 0)        // 这条边还不存在',
  '            child[p][c] = ++tot;     // 新建结点',
  '        p = child[p][c];',
  '        pass[p]++;                   // 经过次数 +1',
  '    }',
  '    end[p] = true;                   // 标记单词结尾',
  '}',
  'boolean find(String w) {',
  '    int p = 0;',
  '    for (char c : w.toCharArray()) {',
  '        p = child[p][c];',
  '        if (p == 0) return false;    // 路断了，不存在',
  '    }',
  '    return end[p];                   // 必须是某个单词的结尾',
  '}',
]

export const trie: AlgoDef = {
  id: 'trie',
  name: 'Trie 字典树',
  cat: 'string',
  blurb: '把字符串的公共前缀合并成一棵树。插入与查询都是 O(长度)，与词典大小无关。',
  code: TRIE_CODE,
  complexity: { time: 'O(L)', space: 'O(总字符数)' },
  input: 'scale',
  inputSpec: wordsSpec,
  notes: [
    {
      title: '为什么查询与词典大小无关',
      body: '查找只沿树的路径走 L 步（L = 串长），不比较其它单词。哈希表平均也是 O(L) 但最坏退化，Trie 是稳定 O(L)，且支持前缀查询。',
      exam: 'ICPC 字符串题的入口。写的时候注意数组要开「总字符数 × 字符集大小」并预估，开小了直接 RE。',
    },
    {
      title: 'end 标记不能省',
      body: '若只插入了 "apple"，查询 "app" 时路径能走通但 "app" 不是单词。必须有 end[] 区分「路径存在」和「单词存在」。同理，查 "apples" 会走不下去。',
    },
    {
      title: '常见变体与扩展',
      body: 'pass[] 计数可求「以某前缀开头的单词数」；把 Trie 的结点换成左儿子右兄弟可省空间；在 Trie 上建 fail 指针就是 AC 自动机。',
    },
  ],
  run(t, input) {
    const words = (input?.custom?.words as string[] | undefined) ?? WORDS
    const wordEnds = new Set<string>()
    // ① 先静默建好整棵树，再动画演示「逐词插入」
    interface TN {
      id: string
      ch: string
      children: Map<string, TN>
      depth: number
      end: boolean
    }
    let seq = 0
    const mk = (ch: string, depth: number): TN => ({
      id: `n${seq++}`,
      ch,
      children: new Map(),
      depth,
      end: false,
    })
    const root = mk('', 0)
    const created: TN[] = [root]
    for (const w of words) {
      let p = root
      for (const c of w) {
        if (!p.children.has(c)) {
          const nd = mk(c, p.depth + 1)
          p.children.set(c, nd)
          created.push(nd)
        }
        p = p.children.get(c) as TN
      }
      p.end = true
    }

    // ② 叶子槽位法算横坐标
    const pos = new Map<string, { x: number; y: number }>()
    let slot = 0
    const GXW = 46
    const GYH = 76
    const layout = (n: TN): number => {
      if (n.children.size === 0) {
        const x = slot++ * GXW
        pos.set(n.id, { x, y: n.depth * GYH })
        return x
      }
      let sum = 0
      for (const c of n.children.values()) sum += layout(c)
      const x = sum / n.children.size
      pos.set(n.id, { x, y: n.depth * GYH })
      return x
    }
    layout(root)

    const gNodes: GNode[] = created.map((n) => ({
      id: n.id,
      label: n.ch || '·',
      x: (pos.get(n.id) as { x: number }).x,
      y: (pos.get(n.id) as { x: number; y: number }).y,
    }))
    const gEdges: GEdge[] = []
    for (const n of created) {
      for (const [c, ch] of n.children) {
        gEdges.push({ from: n.id, to: ch.id, dir: true })
        void c
      }
    }

    const g = t.graph('g', gNodes, gEdges, {
      label: 'Trie（结点内是该字符，空心灰色 = 尚未创建）',
    })
    // 初始全部置灰，插入时逐个点亮
    g.nst(created.map((n) => n.id as Id), 'dim')

    t.out(`Trie · 依次插入 ${words.map((w) => `"${w}"`).join('、')}`)
    const lit = new Set<string>() // 已点亮结点：重放插入时区分「新建结点」和「沿已有边走」
    const pathOf = (w: string): TN[] => {
      const out: TN[] = [root]
      let p = root
      for (const c of w) {
        p = p.children.get(c) as TN
        out.push(p)
      }
      return out
    }

    let quizzedTrie = false
    let tot = 0 // 已创建的非根结点数：随插入同步递增，不能写死最终值
    for (const w of words) {
      t.line(1)
      t.vars({ w, tot })
      t.out(`插入 "${w}"`)
      const path = pathOf(w)
      const pathEdges: [string, string][] = []
      for (let i = 1; i < path.length; i++) {
        const nd = path[i]
        const pa = path[i - 1]
        if (lit.has(nd.id)) {
          t.line(6) // 边已存在：直接沿孩子指针走
          t.vars({ c: w[i - 1], 走已有边: nd.id, tot })
          if (!quizzedTrie) {
            quizzedTrie = true
            t.quiz({
              q: 'Trie 的单次查询/插入为什么是 O(L)，与词典里存了多少单词无关？',
              options: [
                '只沿字符路径走 L 步，全程不与其它单词做比较',
                '因为结点按字典序排好了，可以二分',
                '因为每个结点存了哈希值',
              ],
              answer: 0,
              hint: '查询时从根出发，每读一个字符就往对应孩子走一步，走满 L 步即结束。耗时只与串长 L 有关，与总词数无关（哈希表最坏还会退化）。',
            })
          }
        } else {
          t.line(4) // 这条边还不存在
          t.vars({ c: w[i - 1], 'child[p][c]': 0 })
          t.line(5) // 新建结点
          tot++
          lit.add(nd.id)
          t.vars({ c: w[i - 1], 新建结点: nd.id, tot })
        }
        g.nst(nd.id, 'visit')
        g.est(pa.id, nd.id, 'active') // 正在走的边用 active，别用 cmp 永久锁死
        pathEdges.push([pa.id, nd.id])
        t.out(`  '${w[i - 1]}' → 结点 ${nd.id}`)
        t.line(7)
      }
      for (const nd of path) g.nst(nd.id, 'ok')
      g.nst(path[path.length - 1].id, 'path')
      // 之前单词的结尾标记要保留（共享前缀走过时别把 end 高亮洗掉）
      for (const id of wordEnds) if (id !== path[path.length - 1].id) g.nst(id, 'path')
      t.line(9)
      wordEnds.add(path[path.length - 1].id) // 先登记再统计：否则 ends 显示的永远是「上一词时」的数量（少 1）
      t.vars({ w, end: true, ends: wordEnds.size })
      t.out(`  在末尾标记单词结尾（end = true）`)
      // 本词插入完成：路径边回落到 dim（当前词结束后不再高亮）
      for (const [f, t2] of pathEdges) g.est(f, t2, 'dim')
    }

    t.out(`共 ${created.length - 1} 个非根结点`)
    const q = words[1] ? words[1].slice(0, 3) : words[0]?.slice(0, 3) ?? 'app'
    t.out(`查询 "${q}"：沿前缀逐字符走到结点后检查 end 标记`)
    t.out('提示：若插入过 "app" 但没插入 "ap"，查 "ap" 会走到结点但 end=false → 不算存在')
  },
}

/* --------------------------------- Z 函数 -------------------------------- */

const Z_CODE = [
  'int[] zFunction(char[] s) {',
  '    int[] z = new int[s.length];',
  '    int l = 0, r = 0;                          // 当前最右的 Z-box [l, r)',
  '    for (int i = 1; i < s.length; i++) {',
  '        if (i < r)                             // i 落在盒子内，可复用',
  '            z[i] = Math.min(r - i, z[i - l]);',
  '        while (i + z[i] < s.length &&',
  '               s[z[i]] == s[i + z[i]])         // 暴力扩展',
  '            z[i]++;',
  '        if (i + z[i] > r) { l = i; r = i + z[i]; }  // 更新盒子',
  '    }',
  '    return z;',
  '}',
]

export const zFunction: AlgoDef = {
  id: 'zfunc',
  name: 'Z 函数（扩展 KMP）',
  cat: 'string',
  blurb: 'z[i] = s 与 s[i..] 的最长公共前缀长度。用最右 Z-box 复用结果，整体 O(n)。',
  code: Z_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  theory: (n) => n * 2,
  input: 'scale',
  maxN: 12,
  inputSpec: strSpec('输入字符串', 'ababab'),
  notes: [
    {
      title: 'Z-box 复用的直觉',
      body: '若当前已知 s[l..r) 与 s[0..r-l) 相同，那么位置 i（在盒内）的 z 值至少等于 z[i-l]（但要被 r-i 截断）。这样避免重复比较，总复杂度降到 O(n)。',
      exam: 'ICPC 高频：Z 函数能做字符串匹配（模式串 + # + 文本）、求所有周期、求最长公共前后缀，比 KMP 更好写。',
    },
    {
      title: '用 Z 做字符串匹配',
      body: '把模式串 p 与文本 s 拼成 p + \'#\' + s，求 Z 函数，凡是 z[i] == |p| 的位置就是一次匹配。分隔符保证不会跨越边界匹配。',
    },
    {
      title: '和 KMP 的关系',
      body: 'Z 函数的 next 意义与 KMP 的 next 不同，但两者能互相推导。竞赛里 Z 函数代码更短、更不容易写错，推荐优先用。',
    },
  ],
  run(t, input) {
    const customStr = input?.custom?.str as string | undefined
    const s = input.arr
      .map((x) => 'abc'[Math.floor(Math.abs(Number(x))) % 3]) // floor 防小数下标取到 undefined
      .slice(0, 12)
      .join('')
    const str = customStr ?? (s.length >= 4 ? s : 'ababab')
    const n = str.length
    const sv = t.str('s', [{ label: '字符串', cells: str.split('') }], {
      label: `Z 函数 · s = "${str}"`,
    })
    const zh = t.array('z', new Array(n).fill(0), { label: 'z[i]：s 与 s[i..] 的最长公共前缀' })

    const z = new Array(n).fill(0)
    let l = 0
    let r = 0
    t.out(`Z 函数 · s = "${str}"`)
    t.line(2)
    t.out('z[0] 约定为 0（自身没有意义）')

    let quizzedZ = false
    for (let i = 1; i < n; i++) {
      t.line(4)
      t.vars({ i, l, r, inBox: i < r })
      sv.ptr('i', { row: 0, col: i })
      sv.hi(0, i, 'active')
      if (i < r) {
        t.line(6)
        z[i] = Math.min(r - i, z[i - l])
        t.vars({ i, 'z[i]': z[i] })
        t.out(`i=${i} 落在盒子 [${l}, ${r}) 内 → z[${i}] 先取 min(${r - i}, z[${i - l}]=${z[i - l]}) = ${z[i]}`)
        // 先铺盒子底色，再把当前 i 覆盖成 active（否则 dim 会把 active 吃掉）
        for (let k = l; k < r; k++) if (k !== i) sv.hi(0, k, 'dim')
        sv.hi(0, i, 'active')
        if (!quizzedZ) {
          quizzedZ = true
          t.quiz({
            q: 'i 落在 Z-box 内时，z[i] 为什么先取 min(r−i, z[i−l])，而不直接取 z[i−l]？',
            options: [
              '盒子内能复用的前缀最多到边界 r，超出 r 的部分还没验证，只能先截断',
              '为了把 z[i] 限制在字符串长度内，防止越界',
              'z[i−l] 一定比 r−i 小，取 min 只是习惯写法',
            ],
            answer: 0,
            hint: '盒内 i 与 i−l 位置镜像，已知相同部分只到 r−i 那么长；再往后的字符没比较过，不能直接照搬 z[i−l]，所以先截断再暴力扩展。',
          })
        }
      } else {
        t.out(`i=${i} 在盒子外，从头比较`)
      }
      // 暴力扩展
      while (i + z[i] < n && str[z[i]] === str[i + z[i]]) {
        t.line(8)
        t.vars({ i, 'z[i]': z[i], 待比: `s[${z[i]}] vs s[${i + z[i]}]` })
        t.line(9)
        t.cnt('比较')
        t.vars({ i, 'z[i]': z[i], sc: str[z[i]], pc: str[i + z[i]] })
        sv.hi(0, z[i], 'cmp')
        sv.hi(0, i + z[i], 'ok')
        t.out(`  s[${z[i]}]='${str[z[i]]}' == s[${i + z[i]}]='${str[i + z[i]]}' → z[${i}] 增到 ${z[i] + 1}`)
        z[i]++
      }
      if (i + z[i] > r) {
        t.line(10)
        const ol = l
        const or = r
        l = i
        r = i + z[i]
        t.vars({ l, r, 'z[i]': z[i] })
        t.out(`  更新 Z-box：[${ol}, ${or}) → [${l}, ${r})`)
      }
      zh.set(i, z[i])
      zh.hi(i, z[i] > 0 ? 'ok' : 'dim')
      sv.unhi()
      sv.hi(0, i, 'visit')
    }
    sv.ptr('i', null)
    t.line(12)
    t.out(`z = [${z.join(', ')}]`)
    const reps = z.filter((x) => x > 0).length
    t.out(`共有 ${reps} 个位置与前缀有公共前缀（这些位置可能构成周期）`)
  },
}
