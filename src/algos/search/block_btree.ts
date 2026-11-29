import type { AlgoDef } from '../types'

/* ------------------------------- 分块查找 ------------------------------- */

const BLK_CODE = [
  'int blockSearch(int[] a, int target) {',
  '    int b = -1;',
  '    for (int i = 0; i < B; i++)            // ① 先在索引表定块',
  '        if (target <= idx[i]) { b = i; break; }',
  '    if (b < 0) return -1;                  // 比最大块的最大值还大',
  '    for (int i = b * S; i < min((b + 1) * S, n); i++)',
  '        if (a[i] == target) return i;      // ② 块内顺序查找',
  '    return -1;',
  '}',
]

export const blockSearch: AlgoDef = {
  id: 'blockSearch',
  name: '分块查找（索引顺序查找）',
  cat: 'search',
  blurb: '块间有序、块内无序。先顺序查索引表定块，再块内顺序查。平均查找长度 √n 量级。',
  code: BLK_CODE,
  complexity: { time: 'O(√n)', space: 'O(√n)' },
  theory: (n) => Math.sqrt(Math.max(1, n)) * 2,
  input: 'array',
  maxN: 12,
  notes: [
    {
      title: 'ASL 为什么是 √n 量级',
      body: '分 b 块、每块 s 个元素，n = b·s。顺序定块的平均比较是 (b+1)/2，块内顺序是 (s+1)/2，总 ASL ≈ (b+s)/2，取 b = s = √n 时最小 ≈ √n。若改用折半定块则变为 log₂b + (s+1)/2，b 取值要另算。本演示是顺序定块。',
      exam: '408 必考计算：给 n 个元素分成 b 块，求 ASL成功。注意「定块」若用顺序查找则是 (b+1)/2，用折半则是 log(b+1)，题目会明确说明。',
    },
    {
      title: '为什么块内可以无序',
      body: '因为定块只依赖「块的最大值」这个索引信息，进入块后就是逐个比对，不需要块内有序。这个设计让插入变得容易——直接塞进所属块即可，不必整体移动。',
    },
    {
      title: '与折半查找的取舍',
      body: '折半要求整体有序（插入代价高）；分块只要求块间有序（插入代价低）。所以数据「查询多、插入也多」时，分块比折半实用，这是数据库索引的雏形。',
    },
  ],
  run(t, { arr, target }) {
    const S = 3
    const n = Math.min(12, arr.length)
    // 关键前提：块间有序（块 i 的所有元素 < 块 i+1 的所有元素）。
    // 先整体排序再切块才能满足，只按「块最大值」排序是不够的。
    const sortedAll = arr.slice(0, n).map(Number).sort((x, y) => x - y)
    const blocks: number[][] = []
    for (let i = 0; i < n; i += S) blocks.push(sortedAll.slice(i, i + S))
    const a = blocks.flat()
    const idx = blocks.map((b) => Math.max(...b))
    const B = blocks.length

    const h = t.array('a', a, { label: '分块存储（块内升序，块间按最大值升序）' })
    const ih = t.array('idx', idx, { label: '索引表：每块的最大值' })
    if (n === 0) {
      // 空输入时 target 未定义，不能直接参与比较
      t.out('分块查找 · n = 0：输入为空，没有可查找的元素')
      return
    }
    const tg = target ?? a[Math.min(n - 1, Math.floor(n / 2))]

    t.out(`分块查找 · n = ${a.length}，每块 ${S} 个，共 ${B} 块，目标 ${tg}`)
    t.out(`索引表（每块最大值）= [${idx.join(', ')}]，块间有序是算法的前提`)

    let b = -1
    for (let i = 0; i < B; i++) {
      t.line(3)
      t.vars({ i, idxI: idx[i], target: tg })
      ih.hi(i, 'cmp')
      t.cnt('定块比较')
      t.out(`比较索引 idx[${i}] = ${idx[i]} 与 ${tg}`)
      if (tg <= idx[i]) {
        t.line(4) // 命中块的条件判断也要亮相
        t.vars({ i, b, target: tg })
        b = i
        ih.hi(i, 'ok')
        break
      }
      ih.unhi(i)
    }
    t.line(5)
    t.vars({ b, target: tg })
    if (b < 0) {
      t.out(`所有块的最大值都 < ${tg} → 表中不存在`)
      return
    }
    t.out(`定块成功：在第 ${b} 块（下标 ${b * S} ~ ${Math.min((b + 1) * S, a.length) - 1}）`)

    const lo = b * S
    const hi = Math.min((b + 1) * S, a.length) - 1
    h.range([lo, hi])
    for (let i = lo; i <= hi; i++) {
      t.line(7)
      t.vars({ i, aI: Number(a[i]), target: tg })
      h.hi(i, 'cmp')
      t.cnt('块内比较')
      if (Number(a[i]) === tg) {
        h.hi(i, 'ok')
        t.vars({ b, i, aI: Number(a[i]), target: tg })
        t.out(`块内命中：a[${i}] = ${tg}`)
        return
      }
      t.out(`  a[${i}] = ${a[i]} ≠ ${tg}`)
    }
    t.line(8)
    t.vars({ b, target: tg })
    t.out(`第 ${b} 块内没有 ${tg} → 表中不存在`)
  },
}

/* --------------------------------- B 树 --------------------------------- */

const MAX_KEYS = 2 // 3 阶 B 树

const BT_CODE = [
  'void insert(int key) {',
  '    if (root == null) { root = new Node(key); return; }',
  '    Split s = insertRec(root, key);        // 递归插入，可能返回上溢',
  '    if (s != null) {                       // 根也溢出 → 长高一层',
  '        root = new Node(s.up, root, s.right);',
  '    }',
  '}',
  'Split insertRec(Node p, int key) {',
  '    if (p.isLeaf()) { p.addKey(key); }',
  '    else {',
  '        int i = childIndex(p, key);        // 找应该下去的那棵子树',
  '        Split s = insertRec(p.child(i), key);',
  '        if (s != null) p.insertChild(i, s.up, s.right);',
  '    }',
  '    if (p.keys.size() > MAX_KEYS) return split(p);   // 上溢则分裂',
  '    return null;',
  '}',
]

export const btreeInsert: AlgoDef = {
  id: 'btree',
  name: 'B 树插入与分裂',
  cat: 'search',
  blurb: '多路平衡查找树。结点满了就把中间关键字顶到父结点，两边各成一个结点——B 树靠分裂长高。',
  code: BT_CODE,
  complexity: { time: 'O(log n)', space: 'O(n)' },
  input: 'array',
  noCompare: true,
  maxN: 12,
  notes: [
    {
      title: '分裂是 B 树长高的唯一方式',
      body: 'B 树从叶子往上长：只有当根也上溢时才新建根，树高 +1。这与二叉排序树「插入即可能加深」完全不同，所以 B 树天然平衡。',
      exam: '408 必考：给一组关键字和阶数 m，画出插入过程（含分裂）。牢记：m 阶 B 树每个结点最多 m−1 个关键字、m 个孩子；除根外至少 ⌈m/2⌉−1 个关键字。',
    },
    {
      title: '为什么中间关键字要上移',
      body: '上移的中间值恰好把关键字分成「全部更小」和「全部更大」两半，天然满足 B 树的排序性质，同时保证两边高度一致。',
    },
    {
      title: 'B 树 vs B+ 树',
      body: 'B 树每个结点都存数据；B+ 树只有叶子存数据、内部结点只做索引，且叶子用链表串起来——所以 B+ 树更适合范围查询，数据库索引用它。',
      exam: '高频对比题：为什么 MySQL 用 B+ 树而不是 B 树？答：内部结点能装更多索引项（树更矮）、叶子链表支持范围扫描。',
    },
  ],
  run(t, { arr }) {
    interface BN {
      id: number
      keys: number[]
      children: BN[]
    }
    let seq = 0
    const mk = (keys: number[] = [], children: BN[] = []): BN => ({ id: ++seq, keys, children })
    let root: BN | null = null
    const all: BN[] = []

    const ROWS = 8
    const m = t.matrix('nodes', ROWS, MAX_KEYS + 1, {
      label: '结点表（每行一个结点，按创建顺序；每格一个关键字）',
      rowLabels: Array.from({ length: ROWS }, (_, i) => `N${i + 1}`),
      colLabels: ['k1', 'k2', 'k3'],
      fill: null,
    })
    const redraw = () => {
      for (let r = 0; r < ROWS; r++) {
        const nd = all[r]
        for (let c = 0; c <= MAX_KEYS; c++) m.cell(r, c, nd?.keys[c] ?? null)
        if (nd) m.hi(r, 0, nd.children.length ? 'cmp' : 'ok')
      }
    }

    const dump = (nd: BN | null, depth = 0): string => {
      if (!nd) return ''
      const pad = '  '.repeat(depth)
      if (nd.children.length === 0) return `${pad}[${nd.keys.join(' ')}]`
      return (
        `${pad}[${nd.keys.join(' ')}]\n` +
        nd.children.map((c) => dump(c, depth + 1)).join('\n')
      )
    }

    const split = (p: BN): { up: number; right: BN } => {
      const mid = Math.floor(p.keys.length / 2)
      const up = p.keys[mid]
      const right = mk(p.keys.slice(mid + 1), p.children.slice(mid + 1))
      p.keys = p.keys.slice(0, mid)
      p.children = p.children.slice(0, mid + 1)
      all.push(right)
      t.out(`    分裂：中间关键字 ${up} 上移，右半 [${right.keys.join(' ')}] 成为新结点`)
      return { up, right }
    }

    const insertRec = (p: BN, key: number): { up: number; right: BN } | null => {
      t.line(8)
      t.vars({ key, pk: p.keys.length })
      if (p.children.length === 0) {
        t.line(9)
        t.vars({ key, pk: p.keys.length + 1 })
        p.keys.push(key)
        p.keys.sort((x, y) => x - y)
        redraw() // 插入过程也要刷新结点行，否则第 3 列 k3 一直空着
        t.out(`  叶子结点插入 ${key} → [${p.keys.join(' ')}]`)
      } else {
        t.line(11)
        let i = 0
        while (i < p.keys.length && key > p.keys[i]) i++
        t.vars({ key, i })
        t.out(`  在 [${p.keys.join(' ')}] 中选择第 ${i} 棵子树下探`)
        t.line(12)
        const s = insertRec(p.children[i], key)
        if (s) {
          t.line(13)
          t.vars({ key, up: s.up, i })
          p.keys.splice(i, 0, s.up)
          p.children.splice(i + 1, 0, s.right)
          redraw()
          t.out(`  子结点分裂，${s.up} 插入本结点 → [${p.keys.join(' ')}]`)
        }
      }
      t.line(15)
      t.vars({ key, pk: p.keys.length })
      if (p.keys.length > MAX_KEYS) return split(p)
      return null
    }

    const insert = (key: number) => {
      t.line(1)
      t.out(`插入 ${key}`)
      if (root === null) {
        t.line(2)
        t.vars({ key })
        root = mk([key])
        all.push(root)
        t.out(`  建根结点 [${key}]`)
      } else {
        t.line(3)
        const s = insertRec(root, key)
        t.line(4)
        if (s) {
          t.line(5)
          t.vars({ key, up: s.up })
          const newRoot = mk([s.up], [root, s.right])
          root = newRoot
          all.unshift(newRoot)
          t.out(`  根分裂 → 树高 +1，新根 [${s.up}]`)
        }
      }
      redraw()
      t.out('  当前树结构：\n' + dump(root))
    }

    t.out(`B 树（3 阶：每结点最多 ${MAX_KEYS} 个关键字）`)
    const keys = arr.slice(0, 8).map((x) => Math.abs(Number(x)) % 100)
    for (const k of keys) insert(k)
    t.out(`最终关键字数 = ${keys.length}，结点数 = ${all.length}`)
    t.out('提示：3 阶 B 树除根外每个结点至少 1 个关键字；m 阶则至少 ⌈m/2⌉−1 个')
  },
}

/* --------------------------- B 树删除（借关键字与合并） --------------------------- */

const DEL_ORDER = 4 // 4 阶：每结点最多 3 个关键字、4 个孩子
const DEL_MAX = DEL_ORDER - 1
const DEL_MIN = Math.ceil(DEL_ORDER / 2) - 1 // 除根外关键字数下限
const DEL_ROWS = 11

const BT_DEL_CODE = [
  'bool remove(int key) {', // 1
  '    if (root == null) return false;', // 2
  '    bool ok = removeRec(root, key);', // 3
  '    if (root.n == 0) root = root.child(0);   // 根空了 → 树高 −1', // 4
  '    return ok;', // 5
  '}', // 6
  'bool removeRec(Node p, int key) {', // 7
  '    int i = 0;', // 8
  '    while (i < p.n && key > p.k[i]) i++;      // ① 定位', // 9
  '    if (i < p.n && p.k[i] == key) {', // 10
  '        if (p.isLeaf()) { p.removeKey(i); return true; }   // 叶子：直接删', // 11
  '        p.k[i] = maxKey(p.child(i));          // 非叶：前驱顶替', // 12
  '        return removeRec(p.child(i), p.k[i]);', // 13
  '    }', // 14
  '    if (p.isLeaf()) return false;             // 查找失败', // 15
  '    bool ok = removeRec(p.child(i), key);', // 16
  '    if (ok && p.child(i).n < MIN) fix(p, i);  // ② 只剩 MIN-1 个 → 调整', // 17
  '    return ok;', // 18
  '}', // 19
  'void fix(Node p, int i) {', // 20
  '    if (i > 0 && p.ch(i-1).n > MIN) borrow(p, i-1, L);    // 借左', // 21
  '    else if (i+1 <= p.n && p.ch(i+1).n > MIN)', // 22
  '        borrow(p, i+1, R);                     // 借右', // 23
  '    else merge(p, i);                      // ③ 兄弟也在下限：合并', // 24
  '}', // 25
  'void borrow(...) { c.add(p.k[j]); p.k[j] = s.takeMax(); } // 父下移·兄上移', // 26
  'void merge(...) { s.push(p.k[i], c); p.delKey(i); }  // 父关键并入，可级联', // 27
]

interface BTN {
  keys: number[]
  /** 结点表里对应的行（创建顺序） */
  row: number
  /** 被合并掉的结点置 false，行清空 */
  alive: boolean
  children: BTN[]
}

export const btreeDelete: AlgoDef = {
  id: 'btreeDelete',
  name: 'B 树删除（借关键字与合并）',
  cat: 'search',
  blurb:
    '删除后关键字数不足下限时，先向兄弟借（父关键字下移、兄弟关键字上移）；兄弟也刚好在下限就只能合并——父结点因此少一个关键字，可能一路级联到根。',
  code: BT_DEL_CODE,
  complexity: { time: 'O(log n)', space: 'O(n)' },
  // 树是写死的内置演示树（4 阶、三层）：外部输入不参与，声明为 scale 才是诚实的
  input: 'scale',
  noCompare: true,
  notes: [
    {
      title: '关键字数的上下限',
      body: `m 阶 B 树每个结点最多 m−1 个关键字、m 个孩子；除根外每个结点至少 ⌈m/2⌉−1 个关键字（根最少 1 个）。本演示 m = ${DEL_ORDER}，所以关键字数 ∈ [${DEL_MIN}, ${DEL_MAX}]。下限不是随便定的：它保证「合并两个孩子 + 父关键字」不会超过上限 ${DEL_MAX}，即 (⌈m/2⌉−1)×2 + 1 ≤ m−1。`,
      exam: `408 必考：给 m 和关键字总数 n，求树高范围 / 结点数范围。记住 m = 4 时非根结点 1~3 个关键字，5 阶时 2~4 个。`,
    },
    {
      title: '删除为什么会级联',
      body: '合并会让父结点少掉一个关键字（那个关键字被下移进合并结点）。如果父结点本来就只有下限个关键字，它也跟着不足，于是要在更高一层再借/再合并——最坏一路传到根。只有两种情况能止住：某一层能借到兄弟的关键字（父结点关键字数不变），或者根被合并成 0 个关键字（树高 −1）。',
      exam: '注意区分：插入的级联是「分裂往上冒，可能长高一层」；删除的级联是「合并往上收，可能变矮一层」。两者都是 O(log n) 层。',
    },
    {
      title: '与 B+ 树删除的区别',
      body: 'B+ 树只有叶子存关键字，内部结点全是索引（每个关键字在叶子中出现，叶子间还有链表）。所以：① 删除只需要动叶子，不用「用前驱/后继顶替」；② 内部结点里的那个索引值可以保留（它只负责划分区间），只有叶子关键字被删光时才需要调整索引；③ 调整同样靠借/合并，但只在叶子层和索引层之间传导，且必须同步维护叶子链表的顺序。',
      exam: '高频对比题：B 树删除为什么要「顶替」而 B+ 树不用？答：B 树的内部结点也存真实数据，删掉就丢了这条记录，必须找前驱/后继补位。',
    },
    {
      title: '非叶结点的删除怎么处理',
      body: '被删关键字在非叶结点时，先用左子树的最大关键字（前驱）或右子树的最小关键字（后继）顶替它，问题就转成「在叶子里删掉那个前驱/后继」（伪代码第 12~13 行）。顶替保证中序有序，之后的不足由同一套借/合并解决。',
    },
  ],
  run(t) {
    const all: BTN[] = []
    const mk = (keys: number[], children: BTN[] = []): BTN => {
      const nd: BTN = { keys: keys.slice(), row: all.length, alive: true, children }
      all.push(nd)
      return nd
    }

    /* ---------- 手工建一棵 4 阶 B 树（三层，便于依次演完三种情形） ---------- */
    const R = mk([20, 50])
    const A = mk([12])
    const A1 = mk([2, 6])
    const A2 = mk([16, 18])
    A.children = [A1, A2]
    const B = mk([30])
    const B1 = mk([24, 26])
    const B2 = mk([34, 38])
    B.children = [B1, B2]
    const C = mk([60, 70])
    const C1 = mk([54, 56])
    const C2 = mk([64, 66])
    const C3 = mk([74, 78])
    C.children = [C1, C2, C3]
    R.children = [A, B, C]
    let root: BTN | null = R

    const m = t.matrix('nodes', DEL_ROWS, DEL_MAX, {
      label: `结点表（每行一个结点，每格一个关键字；${DEL_ORDER} 阶每结点 ${DEL_MIN}~${DEL_MAX} 个）`,
      rowLabels: Array.from({ length: DEL_ROWS }, (_, i) => `N${i + 1}`),
      colLabels: Array.from({ length: DEL_MAX }, (_, i) => `k${i + 1}`),
      fill: null,
    })

    const redraw = () => {
      for (let r = 0; r < DEL_ROWS; r++) {
        const nd = all[r]
        for (let c = 0; c < DEL_MAX; c++) m.cell(r, c, nd && nd.alive ? (nd.keys[c] ?? null) : null)
        // 行首格做图例：内部结点 cmp（有孩子）、叶子 ok、已被合并掉的我 dim
        if (nd) m.hi(r, 0, nd.alive ? (nd.children.length ? 'cmp' : 'ok') : 'dim')
      }
    }

    const dump = (nd: BTN | null, depth = 0): string => {
      if (!nd || !nd.alive) return ''
      const pad = '  '.repeat(depth)
      const head = `${pad}[${nd.keys.join(' ')}]`
      if (nd.children.length === 0) return head
      return [head, ...nd.children.map((c) => dump(c, depth + 1))].filter(Boolean).join('\n')
    }

    const height = (nd: BTN | null): number =>
      nd && nd.alive ? 1 + Math.max(0, ...nd.children.filter((c) => c.alive).map(height)) : 0

    /* ---------- 借：j 是富余兄弟的下标，side 指明它在孩子哪一侧 ---------- */
    const borrow = (p: BTN, j: number, side: 'left' | 'right') => {
      const sib = p.children[j]
      const c = p.children[side === 'left' ? j + 1 : j - 1]
      const kIdx = side === 'left' ? j : j - 1
      const pkey = p.keys[kIdx]
      const sibBefore = `[${sib.keys.join(' ')}]`
      const cBefore = `[${c.keys.join(' ')}]`
      t.line(26)
      let moved: number
      if (side === 'left') {
        moved = sib.keys.pop() as number // 兄弟最大关键字上移
        c.keys.unshift(pkey) // 父关键字下移到孩子头部
        if (sib.children.length > 0) c.children.unshift(sib.children.pop() as BTN)
      } else {
        moved = sib.keys.shift() as number // 兄弟最小关键字上移
        c.keys.push(pkey) // 父关键字下移到孩子尾部
        if (sib.children.length > 0) c.children.push(sib.children.shift() as BTN)
      }
      p.keys[kIdx] = moved
      redraw()
      t.vars({ pkey, moved, father: `[${p.keys.join(' ')}]` })
      t.out(`  父关键字 ${pkey} 下移进 ${cBefore}，兄弟的 ${moved} 上移补位（父结点关键字数不变）`)
      t.out(`  结果：孩子 ${cBefore} → [${c.keys.join(' ')}]，兄弟 ${sibBefore} → [${sib.keys.join(' ')}]`)
    }

    /* ---------- 合并：把不足的孩子和相邻兄弟并成一个，父关键字下移当分隔 ---------- */
    const merge = (p: BTN, i: number) => {
      const li = i + 1 < p.children.length ? i : i - 1 // 有右兄弟就并右兄弟，否则并左兄弟
      const c = p.children[li]
      const s = p.children[li + 1]
      const pkey = p.keys[li]
      const cBefore = `[${c.keys.join(' ')}]`
      const sBefore = `[${s.keys.join(' ')}]`
      t.line(27)
      c.keys.push(pkey, ...s.keys)
      c.children.push(...s.children.filter((x) => x.alive))
      p.keys.splice(li, 1)
      p.children.splice(li + 1, 1)
      s.alive = false
      redraw()
      t.vars({ pkey, merged: `[${c.keys.join(' ')}]`, father: `[${p.keys.join(' ')}]` })
      t.out(`  父关键字 ${pkey} 下移，与 ${cBefore} + ${sBefore} 合成 [${c.keys.join(' ')}]；父结点 → [${p.keys.join(' ')}]`)
      if (p.keys.length < DEL_MIN) {
        t.out(
          p === root
            ? `  父结点就是根，根的关键字被借光了 → 稍后收缩树高`
            : `  父结点 [${p.keys.join(' ')}] 只剩 ${p.keys.length} 个 < 下限 → 级联到上一层继续处理`,
        )
      }
    }

    const fix = (p: BTN, i: number) => {
      t.line(20)
      const left = i > 0 ? p.children[i - 1] : null
      const right = i + 1 < p.children.length ? p.children[i + 1] : null
      t.vars({ father: `[${p.keys.join(' ')}]`, i, leftN: left ? left.keys.length : -1, rightN: right ? right.keys.length : -1 })
      t.line(21)
      if (left && left.keys.length > DEL_MIN) {
        t.cnt('借关键字')
        t.out(`  情形②：左兄弟 [${left.keys.join(' ')}] 有 ${left.keys.length} 个 > 下限 ${DEL_MIN}，够借`)
        borrow(p, i - 1, 'left')
        return
      }
      t.line(22) // else if：左兄弟不够，先看右兄弟
      if (right && right.keys.length > DEL_MIN) {
        t.cnt('借关键字')
        t.out(`  情形②：左兄弟不够借，右兄弟 [${right.keys.join(' ')}] 有 ${right.keys.length} 个，够借`)
        borrow(p, i + 1, 'right')
        return
      }
      t.line(24) // else merge(...)：两侧都在下限 → 合并
      t.cnt('合并')
      t.out(`  情形③：两侧兄弟都在下限 ${DEL_MIN}，一个都借不到 → 只能合并`)
      merge(p, i)
    }

    const remove = (key: number) => {
      t.line(1)
      t.out(`删除 ${key}`)
      if (!root) {
        t.line(2)
        t.out('  空树，直接返回')
        return
      }
      const path: BTN[] = []
      const idxs: number[] = []
      let cur: BTN = root
      let hit = -1

      /* ① 自上而下定位 */
      for (;;) {
        t.line(9)
        let i = 0
        while (i < cur.keys.length && key > cur.keys[i]) i++
        t.line(10)
        t.vars({ key, i, node: `[${cur.keys.join(' ')}]` })
        t.out(`  在 [${cur.keys.join(' ')}] 中定位：i = ${i}${i < cur.keys.length ? `，k[${i}] = ${cur.keys[i]}` : ''}`)
        if (i < cur.keys.length && cur.keys[i] === key) {
          hit = i
          break
        }
        t.line(15)
        if (cur.children.length === 0) {
          t.out(`  ${key} 不在树中（走到叶子也没找到）`)
          return
        }
        t.line(16)
        path.push(cur)
        idxs.push(i)
        cur = cur.children[i]
        t.out(`  下探第 ${i} 棵子树`)
      }

      /* ② 命中：非叶结点用左子树最大关键字顶替 */
      t.line(11)
      if (cur.children.length > 0) {
        t.line(12)
        let leaf = cur.children[hit]
        path.push(cur)
        idxs.push(hit)
        while (leaf.children.length > 0) {
          path.push(leaf)
          idxs.push(leaf.children.length - 1)
          leaf = leaf.children[leaf.children.length - 1]
        }
        const pred = leaf.keys[leaf.keys.length - 1]
        t.vars({ key, pred })
        t.out(`  ${key} 在非叶结点：用左子树最大关键字 ${pred} 顶替，再转到叶子里删 ${pred}`)
        cur.keys[hit] = pred
        t.line(13)
        redraw()
        cur = leaf
        hit = leaf.keys.length - 1
      }

      /* ③ 叶子层删除 */
      const before = `[${cur.keys.join(' ')}]`
      cur.keys.splice(hit, 1)
      t.line(11)
      redraw()
      t.vars({ key, before, after: `[${cur.keys.join(' ')}]`, MIN: DEL_MIN })
      t.out(`  叶子 ${before} 删去 ${key} → [${cur.keys.join(' ')}]（${cur.keys.length} 个关键字）`)
      if (cur.keys.length >= DEL_MIN) {
        t.cnt('直接删除')
        t.out(`  ✓ 情形①：仍 ≥ 下限 ${DEL_MIN} → 直接删完，其他结点都不用动`)
      } else {
        t.out(`  ✗ 只剩 ${cur.keys.length} 个 < 下限 ${DEL_MIN} → 必须向兄弟借或与兄弟合并`)
      }

      /* ④ 自底向上修复：谁不足就 fix 谁，合并会让父结点也不足 → 继续往上 */
      for (let lvl = path.length - 1; lvl >= 0; lvl--) {
        const p = path[lvl]
        const i = idxs[lvl]
        const child = p.children[i]
        if (!child || child.keys.length >= DEL_MIN) break
        t.line(17)
        t.vars({ father: `[${p.keys.join(' ')}]`, i, childN: child.keys.length })
        t.out(`  [${child.keys.join(' ')}] 只剩 ${child.keys.length} 个 < 下限 → 调 fix(父, ${i})`)
        fix(p, i)
      }

      /* ⑤ 根空了就收缩树高 */
      t.line(4) // if (root.n == 0) root = root.child(0);
      if (root && root.keys.length === 0) {
        const old = root
        root = old.children[0] ?? null
        old.alive = false
        redraw()
        t.out('  根结点被借空了 → 唯一的子树成为新根，树高 −1（这是 B 树唯一变矮的方式）')
      }
      t.line(5) // return ok;
      t.vars({ height: height(root) })
    }

    /* ------------------------------ 演示脚本 ------------------------------ */
    t.out(`B 树删除 · ${DEL_ORDER} 阶（除根外关键字数 ∈ [${DEL_MIN}, ${DEL_MAX}]）`)
    t.out('初始树：\n' + dump(root))
    redraw()
    t.out('三种情形按顺序演示：① 叶子删完仍达下限 → 直接删；② 不足下限但兄弟富余 → 借；③ 兄弟也在下限 → 合并（可能级联到根）')

    t.out('【情形①】删除叶子里的 6：该叶子有 2 个关键字，删后还剩 1 ≥ 下限 1')
    remove(6)
    t.out('当前树：\n' + dump(root))

    t.out('【情形②】删除 2：所在叶子只剩 1 个关键字，删完就不足了 → 向兄弟借关键字')
    remove(2)
    t.out('当前树：\n' + dump(root))

    t.out('【情形③】删除 18：本结点和兄弟都只剩 1 个关键字 → 借不到，只能合并；父结点随之少一个关键字')
    remove(18)
    t.out('最终树结构：\n' + dump(root))

    const alive = all.filter((n) => n.alive).length
    t.out(`演示结束：存活结点 ${alive} 个，树高 ${height(root)}`)
    t.out('提示：删除只在「根被合并空」时变矮；每次借/合并都只影响本层与父层，所以整趟仍是对数级')
  },
}
