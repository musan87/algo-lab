import type { AlgoDef } from '../types'
import type { TreeH } from '../../core/tracer'

/* ------------------------------ 二叉排序树 ------------------------------ */

const BST_CODE = [
  'Node insert(Node t, int key) {',
  '    if (t == null) return new Node(key);',
  '    if (key < t.val)      t.left  = insert(t.left,  key);',
  '    else if (key > t.val) t.right = insert(t.right, key);',
  '    return t;                            // 重复键不插入',
  '}',
  'Node delete(Node t, int key) {',
  '    if (t == null) return null;',
  '    if (key < t.val)      t.left  = delete(t.left,  key);',
  '    else if (key > t.val) t.right = delete(t.right, key);',
  '    else {',
  '        if (t.left == null)  return t.right;   // 只有右孩子',
  '        if (t.right == null) return t.left;    // 只有左孩子',
  '        Node s = minNode(t.right);             // 左右都有：取右子树最小',
  '        t.val = s.val;                         // 用后继顶替',
  '        t.right = delete(t.right, s.val);      // 再删掉那个后继',
  '    }',
  '    return t;',
  '}',
]

interface BN {
  id: number
  val: number
  left: BN | null
  right: BN | null
}

export const bstDelete: AlgoDef = {
  id: 'bst',
  name: '二叉排序树增删',
  cat: 'tree',
  blurb: '插入按大小递归下探；删除分三态：无孩子直接摘、单孩子顶上、双孩子用后继顶替。',
  code: BST_CODE,
  complexity: { time: 'O(log n)~O(n)', space: 'O(n)' },
  theory: (n) => n * Math.log2(Math.max(2, n)),
  input: 'array',
  noCompare: true,
  maxN: 12,
  notes: [
    {
      title: '删除的三种情况',
      body: '① 叶子：直接置 null；② 只有一个孩子：让孩子顶替自己的位置；③ 两个孩子：用它中序后继（右子树最小值）或前驱（左子树最大值）顶替值，再递归删掉那个后继。',
      exam: '408 必考三态删除，尤其第 ③ 种。注意「用后继顶替」和「用前驱顶替」得到的中序序列相同，但树形不同。',
    },
    {
      title: '为什么删除后中序仍有序',
      body: '后继 s 是右子树最小值，所以 s > 左子树所有结点，且 s < 右子树其余结点。用它顶替 t 的位置，BST 性质不被破坏。',
    },
    {
      title: '查找效率取决于树高',
      body: '平均 O(log n)，但按有序序列插入会退化成单支树，变成 O(n)。所以才有 AVL / 红黑树这些平衡结构。',
      exam: '计算题：给定插入序列，画树并求 ASL成功 / ASL失败。有序插入的 ASL 最差。',
    },
    {
      title: '中序序列的用途',
      body: 'BST 的中序遍历必然递增，可用来验证删除结果是否正确；反过来，判断一棵二叉树是否为 BST 也只需检查中序是否单调。',
    },
  ],
  run(t, { arr }) {
    const th: TreeH = t.tree('bst', { label: '二叉排序树' })
    const keys = arr.slice(0, 9).map((x) => Number(x))
    if (!keys.length) {
      t.out('没有可用的关键字（输入为空），无法演示')
      return
    }
    const delKey = keys.length > 3 ? keys[2] : keys[0]

    const S: { root: BN | null } = { root: null }
    let seq = 0
    const mk = (v: number): BN => ({ id: ++seq, val: v, left: null, right: null })

    const link = (p: BN, side: 'l' | 'r', c: BN | null) => {
      if (side === 'l') {
        p.left = c
        th.setLeft(p.id, c ? c.id : null)
      } else {
        p.right = c
        th.setRight(p.id, c ? c.id : null)
      }
    }

    const insert = (key: number) => {
      t.line(1)
      if (S.root === null) {
        t.line(2)
        t.vars({ key })
        const nd = mk(key)
        S.root = nd
        th.node(key)
        th.root(nd.id)
        th.tag(nd.id, `id${nd.id}`)
        t.out(`插入 ${key}：成为根结点`)
        return
      }
      let cur: BN = S.root
      for (;;) {
        th.hi(cur.id, 'active')
        if (key === cur.val) {
          t.line(5) // return t：重复键不插入
          t.out(`${key} 已存在，跳过`)
          th.unhi()
          return
        }
        if (key < cur.val) {
          t.line(3)
          t.vars({ key, cur: cur.val })
          if (!cur.left) {
            t.line(2)
            const nd = mk(key)
            th.node(key)
            th.tag(nd.id, `id${nd.id}`)
            link(cur, 'l', nd)
            th.hi(nd.id, 'ok')
            t.out(`插入 ${key}：作为 ${cur.val} 的左孩子`)
            th.unhi()
            return
          }
          cur = cur.left
        } else {
          t.line(4)
          t.vars({ key, cur: cur.val })
          if (!cur.right) {
            t.line(2)
            const nd = mk(key)
            th.node(key)
            th.tag(nd.id, `id${nd.id}`)
            link(cur, 'r', nd)
            th.hi(nd.id, 'ok')
            t.out(`插入 ${key}：作为 ${cur.val} 的右孩子`)
            th.unhi()
            return
          }
          cur = cur.right
        }
      }
    }

    t.out(`二叉排序树 · 依次插入 [${keys.join(', ')}]`)
    for (const k of keys) insert(k)
    th.unhi()

    // 查找：与插入的下探过程共用 line 3/4/5 的判定
    t.out(`查找 ${delKey}`)
    let found: BN | null = null
    let cur: BN | null = S.root
    while (cur) {
      th.hi(cur.id, 'cmp')
      t.cnt('比较')
      if (delKey === cur.val) {
        t.line(5) // 与 key 相等：停止下探（对应 line 5「重复键不插入」）
        t.vars({ key: delKey, cur: cur.val, hit: true })
        found = cur
        break
      }
      if (delKey < cur.val) {
        t.line(3)
        t.vars({ key: delKey, cur: cur.val, go: 'left' })
        cur = cur.left
      } else {
        t.line(4)
        t.vars({ key: delKey, cur: cur.val, go: 'right' })
        cur = cur.right
      }
    }
    th.unhi()
    if (found) {
      th.hi(found.id, 'ok') // 找到删除目标 = 确定态
      t.out(`找到 ${delKey}`)
    }

    // 删除
    const del = (node: BN | null, key: number): BN | null => {
      t.line(7)
      t.vars({ key, cur: node ? node.val : null })
      if (!node) {
        t.line(8)
        return null
      }
      if (key < node.val) {
        t.line(9)
        const r = del(node.left, key)
        if (r !== node.left) link(node, 'l', r)
        return node
      }
      if (key > node.val) {
        t.line(10)
        const r = del(node.right, key)
        if (r !== node.right) link(node, 'r', r)
        return node
      }
      t.line(11)
      if (!node.left) {
        t.line(12)
        t.out(`删除 ${key}：无左孩子，右孩子顶替`)
        th.del(node.id)
        return node.right
      }
      if (!node.right) {
        t.line(13)
        t.out(`删除 ${key}：无右孩子，左孩子顶替`)
        th.del(node.id)
        return node.left
      }
      t.line(14)
      t.vars({ key, cur: node.val })
      let s = node.right
      while (s.left) s = s.left
      th.hi(s.id, 'ok')
      t.vars({ key, succ: s.val })
      t.out(`删除 ${key}：用右子树最小结点 ${s.val} 顶替`)
      t.line(15)
      node.val = s.val
      th.setVal(node.id, s.val)
      t.vars({ cur: node.val, succ: s.val })
      t.line(16)
      const r = del(node.right, s.val)
      if (r !== node.right) link(node, 'r', r)
      return node
    }

    if (found) {
      const newRoot = del(S.root, delKey)
      if (newRoot !== S.root) {
        S.root = newRoot
        th.root(newRoot ? newRoot.id : null)
      }
      th.unhi()
      t.out(`删除完成`)
    }

    // 中序验证
    const inorder: number[] = []
    const walk = (x: BN | null) => {
      if (!x) return
      walk(x.left)
      inorder.push(x.val)
      walk(x.right)
    }
    walk(S.root)
    t.out(`中序序列：${inorder.join(' ')}（必然递增）`)
  },
}

/* -------------------------------- 哈夫曼树 -------------------------------- */

const HF_CODE = [
  'Node buildHuffman(int[] freq) {',
  '    PriorityQueue<Node> pq = new PriorityQueue<>();   // 小根堆',
  '    for (int w : freq) pq.offer(new Node(w));',
  '    while (pq.size() > 1) {',
  '        Node a = pq.poll();                // 权值最小',
  '        Node b = pq.poll();                // 次小',
  '        Node p = new Node(a.w + b.w);      // 合并成父结点',
  '        p.left = a;  p.right = b;',
  '        pq.offer(p);',
  '    }',
  '    return pq.poll();                      // 剩下的就是根',
  '}',
]

export const huffman: AlgoDef = {
  id: 'huffman',
  name: '哈夫曼树构造',
  cat: 'tree',
  blurb: '每次取权值最小的两个结点合并，新结点权值相加。带权路径长度（WPL）最小。',
  code: HF_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  theory: (n) => n * Math.log2(Math.max(2, n)),
  input: 'array',
  noCompare: true,
  maxN: 6,
  notes: [
    {
      title: '为什么这样构造最省',
      body: '权值大的叶结点应离根近、小的离根远。每次合并最小的两个，保证小的被反复加深，大的尽量浅，从而 WPL 最小。这是贪心法的经典正确性证明题。',
      exam: '408 必考：给一组权值，画哈夫曼树并计算 WPL。注意 WPL = Σ(权值 × 路径长度)，只算叶结点。',
    },
    {
      title: '哈夫曼树不唯一，但 WPL 唯一',
      body: '合并时若遇到等权值，选谁做左谁做右、先合并哪一对都可能不同，树形因此不同，但 WPL 恒定最小。图里连线长短不一是权值分布的直观体现：权小的叶子离根远（线长）、权大的离根近（线短）——这正是哈夫曼树「带权路径长度最小」的几何意义。',
    },
    {
      title: 'n 个叶子的哈夫曼树有多少结点',
      body: '严格二叉树（没有度为 1 的结点），总结点数 = 2n − 1。编码时不需要分隔符，因为没有任何一个编码是另一个的前缀（前缀码）。',
    },
    {
      title: '哈夫曼编码',
      body: '左分支记 0、右分支记 1，从根到叶的路径就是该字符的编码。出现频率高的字符编码短，实现压缩。这是熵编码的雏形。',
      exam: '真题常要求「写出各字符的哈夫曼编码并求平均码长」。平均码长 = WPL / 总权值。',
    },
  ],
  run(t, { arr }) {
    const th = t.tree('hf', { label: '哈夫曼树（结点下方为权值）' })
    const freq = arr
      .slice(0, 6)
      .map((x) => Math.max(1, Math.min(99, Math.round(Number(x)))))
      .sort((a, b) => a - b)

    if (freq.length === 0) {
      t.out('输入为空，没有权值可合并')
      return
    }
    t.out(`哈夫曼构造 · 权值 [${freq.join(', ')}]`)
    t.line(2)

    const weight = new Map<number, number>()
    const kids = new Map<number, [number | null, number | null]>()
    let pool: { id: number; w: number }[] = []

    t.line(3)
    for (const w of freq) {
      const id = th.node(w, { tag: String(w) }) as number
      weight.set(id, w)
      pool.push({ id, w })
    }
    th.unhi()
    t.out(`初始有 ${pool.length} 棵单结点树`)
    if (pool.length === 1) {
      th.root(pool[0].id)
      th.hi(pool[0].id, 'ok')
      t.out('只有一个权值：它本身就是根（编码长 0），WPL = 0')
      return
    }
    t.quiz({
      q: '为什么每次挑「权值最小」的两棵树合并？',
      options: ['合并越早的结点最终在越深层——小的放深层才能让 WPL 最小', '随机挑也一样', '为了减少结点总数'],
      answer: 0,
      hint: '深度每加 1，权值就被多乘一次——大权值必须浅。',
    })

    while (pool.length > 1) {
      t.line(4)
      pool.sort((a, b) => a.w - b.w)
      t.line(5)
      const a = pool.shift() as { id: number; w: number }
      t.vars({ a: a.w })
      t.line(6)
      const b = pool.shift() as { id: number; w: number }
      t.vars({ a: a.w, b: b.w })
      t.line(7)
      const w = a.w + b.w
      t.vars({ a: a.w, b: b.w, w })
      const id = th.node(w, { tag: String(w) }) as number
      weight.set(id, w)
      kids.set(id, [a.id, b.id])
      t.line(8)
      th.setLeft(id, a.id)
      th.setRight(id, b.id)
      th.root(id)
      th.hi(id, 'ok')
      th.hi([a.id, b.id], 'cmp')
      t.out(`合并 ${a.w} + ${b.w} = ${w}，成为新根`)
      th.unhi()
      t.line(9)
      pool.push({ id, w })
      t.vars({ w, pq: pool.length })
    }

    const rootId = pool[0].id
    t.line(11)
    t.vars({ root: pool[0].w })
    const totalW = freq.reduce((x, y) => x + y, 0)
    t.out(`根权值 = ${pool[0].w} = 所有叶权之和 ${totalW}`)

    // 从根走一遍，得到编码与 WPL
    const codes: string[] = []
    let wpl = 0
    const walk = (id: number, depth: number, code: string) => {
      const ch = kids.get(id)
      if (!ch) {
        wpl += depth * (weight.get(id) ?? 0)
        codes.push(`${weight.get(id)}:${code || '0'}(长${depth})`)
        th.hi(id, 'ok')
        return
      }
      if (ch[0] !== null) walk(ch[0], depth + 1, code + '0')
      if (ch[1] !== null) walk(ch[1], depth + 1, code + '1')
    }
    walk(rootId, 0, '')

    t.out(`编码：${codes.join('  ')}`)
    t.out(`WPL = ${wpl}，平均码长 = ${(wpl / totalW).toFixed(2)}`)
  },
}
