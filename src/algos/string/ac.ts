import type { AlgoDef } from '../types'
import type { GEdge, GNode } from '../../core/types'
import { wordsSpec } from '../inputSpecs'

/* ------------------------------ AC 自动机 ------------------------------ */

/** 经典示例：he / she / his / hers 能同时展示「共用前缀」「fail 跳转」「输出链」三件事 */
const WORDS = ['he', 'she', 'his', 'hers']

const CODE = [
  'void buildTrie(String[] words) {',
  '    for (String w : words) {',
  '        int p = 0;                        // 0 号结点是根',
  '        for (char c : w.toCharArray()) {',
  '            if (ch[p][c] == 0) ch[p][c] = ++tot;  // 没边就新建',
  '            p = ch[p][c];',
  '        }',
  '        out[p] = true;                    // 标记单词结尾',
  '    }',
  '}',
  'void buildFail() {                        // BFS 层序求 fail',
  '    Queue<Integer> q = new ArrayDeque<>();',
  '    for (int c = 0; c < 26; c++)',
  '        if (ch[0][c] != 0) q.add(ch[0][c]);  // 第一层 fail=根',
  '    while (!q.isEmpty()) {',
  '        int u = q.poll();',
  '        for (int c = 0; c < 26; c++) {',
  '            int v = ch[u][c];',
  '            if (v == 0) continue;',
  '            int f = fail[u];                  // 先从父亲的 fail 出发',
  '            while (f != 0 && ch[f][c] == 0) f = fail[f]; // 沿链回退',
  '            fail[v] = (ch[f][c] && ch[f][c] != v) ? ch[f][c] : 0;',
  '            q.add(v);',
  '        }',
  '    }',
  '}',
  'void scan(String s) {',
  '    int p = 0;',
  '    for (int i = 0; i < s.length(); i++) {',
  '        char c = s.charAt(i);',
  '        while (p != 0 && ch[p][c] == 0) p = fail[p]; // 失配跳 fail',
  '        p = ch[p][c];',
  '        for (int t = p; t != 0; t = fail[t])   // 沿输出链收集命中',
  '            if (out[t]) report(t, i);',
  '    }',
  '}',
]

/** 结点：字符 + 孩子表 + fail 指针（fail 一定指向更浅的结点，所以整张图无环） */
interface ANode {
  id: string
  ch: string
  depth: number
  /** 从根到这里的字符串：日志里直接拿它当结点名，比 id 好读 */
  path: string
  kids: Map<string, ANode>
  fail: ANode | null
  /** 是否是某个模式串的结尾 */
  out: boolean
}

export const acAuto: AlgoDef = {
  id: 'acAuto',
  name: 'AC 自动机（多模式匹配）',
  cat: 'string',
  blurb: 'Trie 上补 fail 指针（= 最长真后缀），一次扫描主串即可报出所有模式串的出现位置。',
  code: CODE,
  complexity: { time: 'O(总模式长 + 主串长 + 命中数)', space: 'O(总模式长 × 字符集)' },
  theory: (n) => n * 3,
  input: 'scale',
  noCompare: true,
  maxN: 22,
  inputSpec: wordsSpec,
  notes: [
    {
      title: 'fail 指针 = 最长真后缀，和 KMP 的 next 是一回事',
      body:
        'fail[v] 指向「v 所代表字符串的最长真后缀」在 Trie 中对应的结点。KMP 的 next[j] 记的是模式串前缀的最长公共前后缀，' +
        '本质相同：失配时都不想从头再来，而是退到「已经匹配过的那一截的后缀」继续比。AC 只是把这套 next 搬到了多模式串的 Trie 上，' +
        '所以求 fail 的 BFS 可以看成「按层做 KMP」：fail[v] = ch[fail[u]][c]，先借父亲的 fail，再沿同一字符走一步。',
      exam: '408 只考单模式 KMP；AC 自动机是 ICPC 字符串题标配，常与矩阵快速幂、DP 结合（如「长度 n 且不含某些模式串」的计数）。',
    },
    {
      title: '为什么总复杂度是 O(总模式长 + 主串长 + 命中数)',
      body:
        '建 Trie 是 O(总模式长)；BFS 每结点每字符 O(1)，共 O(结点数 × 字符集)；扫描时主串指针 i 只增不减，' +
        'p 每次沿 fail 上跳都让深度严格减小，而每读一个字符深度最多 +1，所以全部跳转的累计量被主串长限制，均摊 O(主串长)。' +
        '剩下的开销只发生在真正报出命中时，故总体多出的一项就是命中数。',
    },
    {
      title: '输出链（last 链）优化',
      body:
        '朴素写法每命中一次都要沿 fail 一路走到根，当模式串互为后缀（a、aa、aaa…）时会重复走很长的链。' +
        '预处理 last[v] = 沿 fail 链向上第一个 out=true 的祖先（没有则 0），扫描时只沿 last 链跳，' +
        '每跳一次必然报出一个命中，复杂度就严格等于命中数。这和 KMP 的 nextval 是同一思路：把「跳过去必然再失配」的中间结点压缩掉。',
    },
    {
      title: '与「多个模式串各跑一次 KMP」的差别',
      body:
        '逐个 KMP 是 O(模式数 × 主串长)。AC 把所有模式串合成一个 Trie，扫描主串时只走一遍，' +
        '共享了「主串同一段前缀」的信息——这正是「字典树 + 失配指针」的价值，也是词法分析、敏感词过滤、' +
        'DNA 多序列检索都用它的原因。',
    },
  ],
  run(t, input) {
    /* ---------------------------- 1. 准备数据 ---------------------------- */
    const custom = input?.custom?.words as string[] | undefined
    const picked = (custom ?? WORDS)
      .map((w) => String(w).trim().toLowerCase())
      .filter((w) => /^[a-z]+$/.test(w) && w.length <= 8)
    const uniq = Array.from(new Set(picked)).slice(0, 4)
    const words = uniq.length ? uniq : WORDS
    // 主串：前三个词拼起来 + 一个词表里没有的 'x'（演示失配跳 fail）+ 第四个词
    const text = (words.slice(0, 3).join('') + 'x' + (words[3] ?? '')).slice(0, 22)

    /* ------------------------- 2. 静默建 Trie ------------------------- */
    let seq = 0
    const root: ANode = { id: 'n0', ch: '·', depth: 0, path: '', kids: new Map(), fail: null, out: false }
    const all: ANode[] = [root]
    for (const w of words) {
      let p = root
      for (const c of w) {
        let nx = p.kids.get(c)
        if (!nx) {
          seq++
          nx = { id: `n${seq}`, ch: c, depth: p.depth + 1, path: p.path + c, kids: new Map(), fail: null, out: false }
          p.kids.set(c, nx)
          all.push(nx)
        }
        p = nx
      }
      p.out = true
    }

    // 叶子槽位法：每个叶子占一列，父亲取孩子横坐标均值 —— 同层不重叠、父结点居中
    const pos = new Map<string, { x: number; y: number }>()
    let slot = 0
    const GXW = 50
    const GYH = 76
    const layout = (n: ANode): number => {
      if (n.kids.size === 0) {
        const x = slot++ * GXW
        pos.set(n.id, { x, y: n.depth * GYH })
        return x
      }
      let sum = 0
      for (const k of n.kids.values()) sum += layout(k)
      const x = sum / n.kids.size
      pos.set(n.id, { x, y: n.depth * GYH })
      return x
    }
    layout(root)

    const gNodes: GNode[] = all.map((n) => ({
      id: n.id,
      label: n.ch,
      x: (pos.get(n.id) as { x: number; y: number }).x,
      y: (pos.get(n.id) as { x: number; y: number }).y,
    }))
    const gEdges: GEdge[] = []
    for (const n of all) for (const k of n.kids.values()) gEdges.push({ from: n.id, to: k.id, dir: true })

    /* --------------- 3. 静默求 fail（先知道有哪些 fail 弧要画） --------------- */
    const bfs: ANode[] = []
    for (const k of root.kids.values()) {
      k.fail = root
      bfs.push(k)
    }
    for (let h = 0; h < bfs.length; h++) {
      const u = bfs[h]
      for (const [c, v] of u.kids) {
        let f = u.fail as ANode
        while (f !== root && !f.kids.has(c)) f = f.fail as ANode
        const cand = f.kids.get(c)
        v.fail = cand && cand !== v ? cand : root
        bfs.push(v)
      }
    }
    // fail 边：指向根的省略（太多且无信息量），剩下的在图上就是那一组弧线
    const failPairs = all.filter((n) => n.fail && n.fail !== root).map((n) => [n.id, (n.fail as ANode).id] as const)
    for (const [from, to] of failPairs) gEdges.push({ from, to, dir: true, dashed: true })

    /* ---------------------------- 4. 视图 ---------------------------- */
    const g = t.graph('trie', gNodes, gEdges, {
      label: 'AC 自动机：实线 = Trie 树边，虚线 = fail 指针（指向最长真后缀；粉色 = 已确定；指向根的省略）',
    })
    const sv = t.str(
      'scan',
      [
        { label: '主串', cells: text.split('') },
        { label: '命中数', cells: text.split('').map(() => null) },
      ],
      { label: `扫描主串 s = "${text}"（下行数字 = 以该位置结尾的命中个数）` },
    )
    const hitCnt = new Array<number>(text.length).fill(0)
    // g.unhi() 会清空所有边状态：已经确定的 fail 弧要在清空后重刷粉色，
    // 否则扫描阶段 fail 弧与普通树边颜色一模一样，肉眼分不清（这是上一版的实锤缺陷）
    const doneFails = new Set<string>()
    const paintFails = () => {
      for (const key of doneFails) {
        const [f, t] = key.split('->')
        g.est(f, t, 'path')
      }
    }

    g.nst(all.map((n) => n.id), 'dim') // 还没创建的结点先灰着，插入时逐个点亮
    for (const [from, to] of failPairs) g.est(from, to, 'dim') // 待定的 fail：粗灰线

    t.out(`模式串：${words.map((w) => `"${w}"`).join('、')}`)
    t.out(`主串： "${text}"（前三个词拼接 + 噪声 'x' + 第四个词）`)
    t.out('第一步：把所有模式串插进 Trie，结点里的字符就是树边的标签')
    t.out('图上那些较粗的弧线是稍后要确定的 fail 指针，现在还只是灰色的候选')

    /* ------------------------ 5. 建 Trie（逐词插入） ------------------------ */
    const lit = new Set<string>([root.id])
    const endNodes = new Set<string>() // 已经打过 out 标记的词尾：重放时不要再被覆盖成普通结点
    for (const w of words) {
      t.line(2)
      t.vars({ w })
      t.out(`插入 "${w}"`)
      let p = root
      const chain: ANode[] = [root]
      for (const c of w) {
        const nx = p.kids.get(c) as ANode
        if (!lit.has(nx.id)) {
          t.line(5)
          lit.add(nx.id)
          t.vars({ c, 新建结点: nx.id })
          t.out(`  '${c}' 这条边还不存在 → 新建结点 ${nx.id}`)
          t.line(6)
        } else {
          t.vars({ c, 已有结点: nx.id })
          t.out(`  '${c}' 的边已存在 → 沿已有边走到结点 ${nx.id}（与前面的词共用前缀）`)
        }
        g.nst(nx.id, 'visit')
        p = nx
        chain.push(nx)
      }
      for (const nd of chain) if (!endNodes.has(nd.id)) g.nst(nd.id, 'ok') // 先前打好的词尾不要被洗掉
      t.line(8)
      g.nst(p.id, 'path')
      g.nlab(p.id, '词尾')
      endNodes.add(p.id)
      t.vars({ w, 词尾: p.id })
      t.out(`  在结点 ${p.id} 打上 out=true（"${w}" 在这里结束）`)
    }
    g.unhi()
    paintFails()
    t.out(`Trie 共 ${all.length - 1} 个非根结点，公共前缀只存了一份`)

    /* --------------------------- 6. BFS 求 fail --------------------------- */
    t.line(11)
    t.out('第二步：BFS 层序求 fail —— 本质是「按层做 KMP」，父亲的 fail 确定了才能算儿子的')
    t.line(12)
    const q: ANode[] = []
    for (const k of root.kids.values()) {
      k.fail = root
      q.push(k)
    }
    t.vars({ 队列长度: q.length })
    t.line(14)
    t.out(`第一层 ${q.length} 个结点（${q.map((x) => `"${x.path}"`).join('、')}）的 fail 都指向根：真后缀为空`)
    let head = 0
    while (head < q.length) {
      t.line(15)
      t.vars({ 已处理: head, 队列总长: q.length })
      const u = q[head++]
      t.line(16)
      g.unhi()
      paintFails()
      g.nst(u.id, 'active')
      t.vars({ u: u.path, 'fail[u]': (u.fail as ANode).path || '根' })
      for (const [c, v] of u.kids) {
        t.line(18)
        t.vars({ 父: u.path, c, 子: v.path })
        const f0 = u.fail as ANode
        let f = f0
        while (f !== root && !f.kids.has(c)) {
          t.line(21) // while (f != 0 && ch[f][c] == 0) f = fail[f];
          f = f.fail as ANode
          t.vars({ v: v.path, c, 'fail 链回退到': f.path || '根' })
        }
        t.vars({ v: v.path, c, '起点 fail[u]': f0.path || '根', '落点 f': f.path || '根' })
        t.line(22) // fail[v] = ch[f][c] ? ch[f][c] : 0;
        const cand = f.kids.get(c)
        v.fail = cand && cand !== v ? cand : root
        if (v.fail !== root) {
          g.est(v.id, v.fail.id, 'path')
          doneFails.add(`${v.id}->${v.fail.id}`)
          t.out(
            `fail("${v.path}") = "${v.fail.path}"：从父亲 "${u.path}" 的 fail="${f0.path || '根'}" 出发` +
              (f !== f0 ? `，沿 fail 链回退到 "${f.path || '根'}"` : '') +
              `，再走 '${c}' 正好落到 "${v.fail.path}"（这就是最长真后缀）`,
          )
        } else {
          t.out(`fail("${v.path}") = 根：父亲的 fail 链上都没有 '${c}' 这条边，只能退回根`)
        }
        t.line(23)
        q.push(v)
      }
    }
    g.unhi()
    paintFails()
    t.out(`fail 指针全部确定（图上粉色弧线共 ${failPairs.length} 条）：每条都指向自己的最长真后缀`)
    // 用用户词表里真实存在的「后缀关系」举例，别写死 "she"/"he"
    const suffixExamples = all
      .filter((n) => n.fail && n.fail !== root && words.includes((n.fail as ANode).path))
      .slice(0, 2)
    t.out(
      suffixExamples.length
        ? `注意 ${suffixExamples
            .map((n) => `"${n.path}" 的 fail 指向 "${(n.fail as ANode).path}"`)
            .join('、')}：读到长串时，它的后缀同时命中，输出链会一并报出`
        : '注意 fail 指向自己的最长真后缀：读到某结点时，沿 fail 链上溯的每个 out=true 结点都算一次命中',
    )

    /* --------------------------- 7. 扫描主串 --------------------------- */
    t.line(28)
    let p = root
    g.ptr('p', root.id)
    t.out('第三步：扫描主串 —— 能走树边就走，走不动就沿 fail 上跳')
    t.out('每到一处，从当前结点沿 fail 链上溯（输出链），out=true 的结点都报一次命中')
    const hits: { pat: string; at: number }[] = []
    let explainedChain = false
    for (let i = 0; i < text.length; i++) {
      t.line(29)
      g.unhi()
      paintFails()
      sv.unhi()
      const c = text[i]
      sv.ptr('i', { row: 0, col: i })
      sv.hi(0, i, 'active')
      t.line(30)
      t.vars({ i, c, 状态: p.path || '根' })

      // 失配：沿 fail 上跳，直到「有 c 这条边」或回到根
      while (p !== root && !p.kids.has(c)) {
        t.line(31)
        t.cnt('跳 fail')
        const from = p
        const f = p.fail as ANode
        if (f !== root) g.est(from.id, f.id, 'cmp')
        g.nst(from.id, 'err')
        t.vars({ i, c, 结点: from.path, 'fail': f.path || '根' })
        t.out(`s[${i}]='${c}'：结点 "${from.path}" 没有 '${c}' 边 → 沿 fail 跳到 "${f.path || '根'}"`)
        p = f
        g.ptr('p', p.id)
        g.nst(p.id, 'active')
        if (f !== root) g.est(from.id, f.id, 'path') // 跳完把这条 fail 弧恢复成「已确定」的粉色
      }

      t.line(32)
      const nx = p.kids.get(c)
      if (nx) {
        const from = p
        g.est(from.id, nx.id, 'cmp')
        g.nst(nx.id, 'visit')
        p = nx
        g.ptr('p', p.id)
        g.est(from.id, nx.id, 'visit') // 走过的树边留成蓝色轨迹
        t.out(`  '${c}' → 沿树边进入结点 "${p.path}"`)
      } else {
        p = root
        g.ptr('p', root.id)
        t.out(`  '${c}'：根也没有这条边 → 状态停在根，本位置不产生匹配`)
      }

      // 输出链：当前结点及其所有 fail 祖先都对应「以 i 结尾」的模式串
      const hitIds = new Set<string>()
      if (p !== root) {
        t.line(33)
        if (!explainedChain) {
          explainedChain = true
          t.out('  （输出链：从当前结点沿 fail 上溯，遇到的 out=true 结点都是命中）')
        }
        for (let u: ANode | null = p; u && u !== root; u = u.fail) {
          if (!u.out) continue
          t.line(34)
          t.cnt('命中')
          const start = i - u.path.length + 1
          hits.push({ pat: u.path, at: start })
          hitCnt[i]++
          sv.set(1, i, hitCnt[i])
          sv.hi(1, i, 'ok')
          for (let k = start; k <= i; k++) sv.hi(0, k, 'ok')
          g.nst(u.id, 'ok')
          hitIds.add(u.id)
          t.out(`  命中 "${u.path}"：s[${start}..${i}]，起点 ${start}`)
        }
      }
      // 命中结点保持 ok，当前扫描位置用 active 另标，二者不互相覆盖
      if (!hitIds.has(p.id)) g.nst(p.id, p !== root ? 'active' : 'dim')
    }
    sv.ptr('i', null)
    g.ptr('p', null)
    t.out(`扫描结束：共命中 ${hits.length} 处，跳 fail ${t.counts['跳 fail'] ?? 0} 次`)
    t.out(`命中汇总 ${hits.length} 处：${hits.map((h) => `${h.pat}@${h.at}`).join('、') || '无'}`)
    t.out(`对比：对 ${words.length} 个模式串各跑一次 KMP 是 O(模式数 × 主串长)，AC 只扫一遍主串`)
  },
}
