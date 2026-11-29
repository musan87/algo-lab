import type { AlgoDef } from '../types'
import type { TreeH } from '../../core/tracer'
import { treeSpec } from '../inputSpecs'

interface TN {
  v: number
  l?: TN
  r?: TN
}

/** 固定演示树：一棵二叉排序树，中序序列天然递增，便于验证 */
const DEMO: TN = {
  v: 50,
  l: { v: 30, l: { v: 20 }, r: { v: 40, l: { v: 35 } } },
  r: { v: 70, l: { v: 60, r: { v: 65 } }, r: { v: 80 } },
}

interface Built {
  root: number
  /** id → { 值, 左孩子 id, 右孩子 id } */
  nodes: Record<number, { v: number; l: number | null; r: number | null }>
}

/** 后序创建：先建孩子再建父结点，每个结点只发一条事件 */
function build(th: TreeH, tree?: (number | null)[]): Built {
  const nodes: Built['nodes'] = {}
  const walk = (x: TN): number => {
    const L = x.l ? walk(x.l) : null
    const R = x.r ? walk(x.r) : null
    const id = th.node(x.v, { left: L, right: R }) as number
    nodes[id] = { v: x.v, l: L, r: R }
    return id
  }
  const root = walk(tree ? fromLevel(tree) : DEMO)
  th.root(root)
  return { root, nodes }
}

/** 层序数组 → 内部树结构（下标 i 的孩子是 2i+1 / 2i+2，# 空位跳过） */
function fromLevel(order: (number | null)[]): TN {
  const at = (i: number): TN | undefined => {
    if (i >= order.length || order[i] === null) return undefined
    const x: TN = { v: order[i] as number }
    const l = at(2 * i + 1)
    const r = at(2 * i + 2)
    if (l) x.l = l
    if (r) x.r = r
    return x
  }
  return at(0) ?? DEMO
}

/* ----------------------------- 中序遍历（非递归） ---------------------------- */

const IN_CODE = [
  'void inorder(Node root) {',
  '    Deque<Node> st = new ArrayDeque<>();',
  '    Node cur = root;',
  '    while (cur != null || !st.isEmpty()) {',
  '        while (cur != null) {          // 一路向左，沿途压栈',
  '            st.push(cur);',
  '            cur = cur.left;',
  '        }',
  '        cur = st.pop();                // 出栈即访问（左-根-右）',
  '        visit(cur);',
  '        cur = cur.right;               // 转向右子树',
  '    }',
  '}',
]

export const inorder: AlgoDef = {
  id: 'inorder',
  name: '二叉树中序遍历（非递归）',
  cat: 'tree',
  blurb: '显式栈模拟递归：一路向左压栈，弹出访问，再转右子树。前/后序只差访问时机。',
  code: IN_CODE,
  complexity: { time: 'O(n)', space: 'O(h)' },
  input: 'scale',
  inputSpec: treeSpec,
  notes: [
    {
      title: '为什么用栈能替代递归',
      body: '递归的本质是系统栈保存「返回地址 + 局部变量」。这里需要保存的局部状态只有「当前结点」，所以用一个显式栈把沿途结点存下来，逻辑完全等价。',
      exam: '408 常要求写出非递归中序遍历，并问栈的最大深度——答案是树高 h，最坏（单支树）为 n。',
    },
    {
      title: '三种遍历只差 visit 的位置',
      body: 'visit 放在压栈之前 → 前序；放在出栈之后 → 中序；后序还需记录「右子树是否已访问」（last 指针或双栈法）。',
    },
    {
      title: '空间复杂度不是 O(1)',
      body: '栈深等于树高 h。平衡树 O(log n)，退化成单支树时 O(n)。Morris 遍历可做到 O(1) 空间（借用右空指针当线索），代价是会临时修改树结构。',
    },
    {
      title: '中序 + BST = 有序序列',
      body: '二叉排序树的中序遍历结果必然递增，这是判断一棵树是否为 BST 的标准做法。',
      exam: '高频判断：仅有中序序列能否唯一确定二叉树？不能，必须「中序 + 前序」或「中序 + 后序」。',
    },
  ],
  run(t, input) {
    const tree = input?.custom?.tree as (number | null)[] | undefined
    const th = t.tree('tree', { label: '二叉树' })
    const st = t.sq('st', 'stack', { label: '栈（保存待回溯的结点）', title: '栈顶' })
    const { root, nodes } = build(th, tree)

    t.out('中序遍历（非递归）· 左 → 根 → 右')
    if (tree) t.out('使用自定义层序二叉树（# 为空位）')
    let cur: number | null = root
    const stack: number[] = []
    const visited: number[] = []

    while (cur !== null || stack.length > 0) {
      t.line(4)
      while (cur !== null) {
        t.line(6)
        stack.push(cur)
        st.push(nodes[cur].v)
        t.vars({ cur: nodes[cur].v, depth: stack.length })
        th.hi(cur, 'active')
        t.cnt('压栈')
        t.out(`压栈 ${nodes[cur].v}，继续向左`)
        t.line(7)
        cur = nodes[cur].l
        t.vars({ cur: cur !== null ? nodes[cur].v : null, depth: stack.length })
      }
      t.line(9)
      cur = stack.pop() as number
      st.pop()
      t.vars({ cur: nodes[cur].v, depth: stack.length })
      t.line(10)
      visited.push(nodes[cur].v)
      th.hi(cur, 'ok')
      t.vars({ cur: nodes[cur].v, n: visited.length })
      t.out(`出栈并访问 ${nodes[cur].v}：已访问 [${visited.join(', ')}]`)
      t.line(11)
      cur = nodes[cur].r
      t.vars({ cur: cur !== null ? nodes[cur].v : null })
    }
    t.out(`遍历结束：[${visited.join(', ')}]`)
    t.out('提示：BST 的中序序列必然递增，可用来验证结果')
  },
}

/* -------------------------------- 层序遍历 -------------------------------- */

const LEVEL_CODE = [
  'void levelOrder(Node root) {',
  '    Queue<Node> q = new LinkedList<>();',
  '    q.offer(root);',
  '    while (!q.isEmpty()) {',
  '        Node u = q.poll();',
  '        visit(u);                       // 出队即访问',
  '        if (u.left != null)  q.offer(u.left);',
  '        if (u.right != null) q.offer(u.right);',
  '    }',
  '}',
]

export const levelOrder: AlgoDef = {
  id: 'levelorder',
  name: '二叉树层序遍历',
  cat: 'tree',
  blurb: '用队列逐层扩展，出队即访问，孩子依次入队。树上的 BFS。',
  code: LEVEL_CODE,
  complexity: { time: 'O(n)', space: 'O(w)' },
  input: 'scale',
  inputSpec: treeSpec,
  notes: [
    {
      title: '空间复杂度是 O(w) 不是 O(n)',
      body: '队列最大长度等于树的最大宽度 w。满二叉树最底层约有 n/2 个结点，所以最坏仍是 O(n)，但一般比 DFS 的栈深度友好。',
    },
    {
      title: '怎么按层输出',
      body: '每轮先记 size = q.size()，只弹 size 个结点，这一批正好是同一层；或者用两个队列交替。',
      exam: '408 常以「按层输出」「求树宽」「求高度」的形式考层序遍历。',
    },
    {
      title: '层序 + 中序也能唯一确定二叉树',
      body: '「中序 + 前序」「中序 + 后序」「中序 + 层序」都能唯一确定；仅有「前序 + 后序」不行，因为无法区分单孩子的左右方向。',
    },
    {
      title: '与图 BFS 的差别',
      body: '树的层序遍历不需要 visited 数组——树没有环，每个结点只有一个父亲，不会被重复访问。',
    },
  ],
  run(t, input) {
    const tree = input?.custom?.tree as (number | null)[] | undefined
    const th = t.tree('tree', { label: '二叉树' })
    const q = t.sq('q', 'queue', { label: '队列（按层存放待访问结点）', title: '队首' })
    const { root, nodes } = build(th, tree)

    t.out('层序遍历 · 借助队列')
    if (tree) t.out('使用自定义层序二叉树（# 为空位）')
    t.line(2)
    t.vars({ root: nodes[root].v, qN: 0 })
    t.line(3)
    q.push(nodes[root].v)
    th.hi(root, 'visit')
    const visited: number[] = []
    const queue: number[] = [root]

    while (queue.length > 0) {
      t.line(4)
      t.vars({ qN: queue.length, visited: visited.length })
      t.line(5)
      const u = queue.shift() as number
      q.shift()
      t.vars({ u: nodes[u].v, qN: queue.length })
      t.line(6)
      visited.push(nodes[u].v)
      th.hi(u, 'active')
      t.vars({ u: nodes[u].v, n: visited.length })
      t.out(`出队 ${nodes[u].v}：已访问 [${visited.join(', ')}]`)
      const kl = nodes[u].l
      const kr = nodes[u].r
      if (kl !== null) {
        t.line(7)
        queue.push(kl)
        q.push(nodes[kl].v)
        th.hi(kl, 'visit')
        t.vars({ u: nodes[u].v, qN: queue.length })
        t.out(`  ${nodes[u].v} 的左孩子 ${nodes[kl].v} 入队`)
      }
      if (kr !== null) {
        t.line(8)
        queue.push(kr)
        q.push(nodes[kr].v)
        th.hi(kr, 'visit')
        t.vars({ u: nodes[u].v, qN: queue.length })
        t.out(`  ${nodes[u].v} 的右孩子 ${nodes[kr].v} 入队`)
      }
      th.hi(u, 'ok')
    }
    t.line(4)
    t.out(`层序序列：[${visited.join(', ')}]`)
  },
}
