import type { AlgoDef } from '../types'
import type { TreeH } from '../../core/tracer'
import { treeSpec } from '../inputSpecs'

interface TN {
  v: number
  l?: TN
  r?: TN
}

const DEMO: TN = {
  v: 50,
  l: { v: 30, l: { v: 20 }, r: { v: 40, l: { v: 35 } } },
  r: { v: 70, l: { v: 60, r: { v: 65 } }, r: { v: 80 } },
}

interface Built {
  root: number
  nodes: Record<number, { v: number; l: number | null; r: number | null }>
}

function build(th: TreeH, tree: TN = DEMO): Built {
  const nodes: Built['nodes'] = {}
  const walk = (x: TN): number => {
    const L = x.l ? walk(x.l) : null
    const R = x.r ? walk(x.r) : null
    const id = th.node(x.v, { left: L, right: R }) as number
    nodes[id] = { v: x.v, l: L, r: R }
    return id
  }
  const root = walk(tree)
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

/* ------------------------------ 前序遍历 ------------------------------- */

const PRE_CODE = [
  'void preorder(Node root) {',
  '    Deque<Node> st = new ArrayDeque<>();',
  '    if (root != null) st.push(root);',
  '    while (!st.isEmpty()) {',
  '        Node u = st.pop();',
  '        visit(u);                        // 出栈即访问（根-左-右）',
  '        if (u.right != null) st.push(u.right);  // 先压右',
  '        if (u.left != null)  st.push(u.left);   // 再压左，左先出',
  '    }',
  '}',
]

export const preorder: AlgoDef = {
  id: 'preorder',
  name: '二叉树前序遍历（非递归）',
  cat: 'tree',
  blurb: '出栈即访问，先压右孩子再压左孩子——这样左孩子先出栈，正好是根左右。',
  code: PRE_CODE,
  complexity: { time: 'O(n)', space: 'O(h)' },
  input: 'scale',
  inputSpec: treeSpec,
  notes: [
    {
      title: '为什么先压右再压左',
      body: '栈是后进先出。想让左孩子先被处理，就必须让它后进栈，所以压栈顺序是「先右后左」。这个顺序写反会得到根右左（后序的镜像），是常见错误。',
      exam: '408 常要求写出非递归前序并说明栈的变化。注意访问发生在出栈时，不是入栈时。',
    },
    {
      title: '前序 + 中序能唯一确定二叉树',
      body: '前序的第一个元素必是根，在中序里找到根就把左右子树分开了，递归即可还原。后序 + 中序同理（后序最后一个是根）。',
    },
  ],
  run(t, input) {
    const tree = input?.custom?.tree as (number | null)[] | undefined
    const th = t.tree('tree', { label: '二叉树' })
    const st = t.sq('st', 'stack', { label: '栈（待处理的结点）', title: '栈顶' })
    const { root, nodes } = build(th, tree ? fromLevel(tree) : DEMO)
    const visited: number[] = []

    t.out('前序遍历（非递归）· 根 → 左 → 右')
    if (tree) t.out('使用自定义层序二叉树（# 为空位）')
    t.line(2)
    t.vars({ root: nodes[root].v, depth: 0 })
    t.line(3)
    const stack: number[] = [root]
    st.push(nodes[root].v)
    th.hi(root, 'visit')

    while (stack.length > 0) {
      t.line(4)
      t.vars({ depth: stack.length, visited: visited.length })
      t.line(5)
      const u = stack.pop() as number
      st.pop()
      t.vars({ u: nodes[u].v, depth: stack.length })
      t.line(6)
      visited.push(nodes[u].v)
      th.hi(u, 'ok')
      t.vars({ u: nodes[u].v, n: visited.length })
      t.out(`出栈并访问 ${nodes[u].v}：已访问 [${visited.join(', ')}]`)
      t.line(7)
      if (nodes[u].r !== null) {
        stack.push(nodes[u].r as number)
        st.push(nodes[nodes[u].r as number].v)
        th.hi(nodes[u].r as number, 'visit')
        t.vars({ u: nodes[u].v, depth: stack.length })
        t.out(`  压入右孩子 ${nodes[nodes[u].r as number].v}`)
      }
      t.line(8)
      if (nodes[u].l !== null) {
        stack.push(nodes[u].l as number)
        st.push(nodes[nodes[u].l as number].v)
        th.hi(nodes[u].l as number, 'visit')
        t.vars({ u: nodes[u].v, depth: stack.length })
        t.out(`  压入左孩子 ${nodes[nodes[u].l as number].v}（它会更先出栈）`)
      }
    }
    t.out(`前序序列：[${visited.join(', ')}]`)
  },
}

/* ------------------------------ 后序遍历 ------------------------------- */

const POST_CODE = [
  'void postorder(Node root) {',
  '    Deque<Node> st = new ArrayDeque<>();',
  '    Node cur = root, last = null;',
  '    while (cur != null || !st.isEmpty()) {',
  '        while (cur != null) { st.push(cur); cur = cur.left; }',
  '        Node top = st.peek();',
  '        if (top.right != null && top.right != last) {',
  '            cur = top.right;             // 右子树还没走完，先去右边',
  '        } else {',
  '            st.pop();                    // 左右都走完了',
  '            visit(top);                  // 此时才访问（左-右-根）',
  '            last = top;                  // 记住它，防止重复走右',
  '        }',
  '    }',
  '}',
]

export const postorder: AlgoDef = {
  id: 'postorder',
  name: '二叉树后序遍历（非递归）',
  cat: 'tree',
  blurb: '用 last 指针记住上一个访问的结点，判断右子树是否已走完。栈顶第二次出现时才访问。',
  code: POST_CODE,
  complexity: { time: 'O(n)', space: 'O(h)' },
  input: 'scale',
  inputSpec: treeSpec,
  notes: [
    {
      title: '为什么需要 last 指针',
      body: '后序要求左右都访问完才能访问根。当栈顶元素的右孩子不为空时，无法判断「右子树还没走」还是「刚走完回来」。用一个 last 记录上一个被访问的结点：若 top.right == last，说明右子树刚走完。',
      exam: '408 与机试高频。另一种写法是「双栈法」或「前序的逆序（根右左翻转）」，考试中三种都出现过。',
    },
    {
      title: '后序的用途',
      body: '释放树的内存（先释放孩子再释放自己）、计算表达式树的值、求树的深度与结点数统计——凡是「需要孩子结果才能算自己」的场景都用后序。',
    },
  ],
  run(t, input) {
    const tree = input?.custom?.tree as (number | null)[] | undefined
    const th = t.tree('tree', { label: '二叉树' })
    const st = t.sq('st', 'stack', { label: '栈（保存待回溯的结点）', title: '栈顶' })
    const { root, nodes } = build(th, tree ? fromLevel(tree) : DEMO)
    const visited: number[] = []

    t.out('后序遍历（非递归）· 左 → 右 → 根')
    if (tree) t.out('使用自定义层序二叉树（# 为空位）')
    let cur: number | null = root
    let last: number | null = null
    const stack: number[] = []

    while (cur !== null || stack.length > 0) {
      t.line(4)
      while (cur !== null) {
        t.line(5)
        stack.push(cur)
        st.push(nodes[cur].v)
        t.vars({ cur: nodes[cur].v, depth: stack.length })
        th.hi(cur, 'active')
        t.out(`压栈 ${nodes[cur].v}，继续向左`)
        cur = nodes[cur].l
      }
      t.line(6)
      const top = stack[stack.length - 1]
      t.vars({ top: nodes[top].v, depth: stack.length })
      t.line(7)
      if (nodes[top].r !== null && nodes[top].r !== last) {
        t.line(8)
        cur = nodes[top].r
        t.vars({ top: nodes[top].v, cur: nodes[cur as number].v })
        t.out(`栈顶 ${nodes[top].v} 的右子树还没走，转向 ${nodes[cur as number].v}`)
      } else {
        t.line(10)
        stack.pop()
        st.pop()
        t.line(11)
        visited.push(nodes[top].v)
        th.hi(top, 'ok')
        t.vars({ top: nodes[top].v, last: last === null ? null : nodes[last].v, n: visited.length })
        t.line(12)
        last = top
        t.vars({ top: nodes[top].v, last: nodes[top].v, n: visited.length })
        t.out(`左右都走完，访问 ${nodes[top].v}：已访问 [${visited.join(', ')}]`)
      }
    }
    t.out(`后序序列：[${visited.join(', ')}]`)
  },
}

/* ------------------------------ 中序线索化 ------------------------------ */

const TH_CODE = [
  'void thread(Node p) {',
  '    if (p == null) return;',
  '    thread(p.left);                        // 左子树先线索化',
  '    if (p.left == null) {                  // 左指针空 → 当前驱线索',
  '        p.ltag = 1;  p.left = pre;',
  '    }',
  '    if (pre != null && pre.right == null) { // 前驱的右指针空 → 指后继',
  '        pre.rtag = 1;  pre.right = p;',
  '    }',
  '    pre = p;                               // 前驱后移',
  '    thread(p.right);',
  '}',
]

export const threadedTree: AlgoDef = {
  id: 'threaded',
  name: '中序线索二叉树',
  cat: 'tree',
  blurb: '把空的 left/right 指针改成指向前驱/后继的「线索」，使中序遍历不用栈也不用递归。',
  code: TH_CODE,
  complexity: { time: 'O(n)', space: 'O(1) 遍历时' },
  input: 'scale',
  inputSpec: treeSpec,
  notes: [
    {
      title: '线索解决什么问题',
      body: '普通二叉链表有 n+1 个空指针（n 个结点、2n 个指针、n−1 条边），线索化把这些浪费的空指针利用起来，记录中序前驱/后继。于是中序遍历可以 O(1) 空间完成。',
      exam: '408 必考：给一棵树画中序线索链表，或问「n 个结点的二叉链表有多少空指针」——答案 n+1。',
    },
    {
      title: 'ltag / rtag 的意义',
      body: 'tag = 0 表示指针指向真实孩子，tag = 1 表示指向线索（前驱/后继）。遍历时必须先看 tag 再决定是「往下走」还是「沿线索跳」。',
    },
    {
      title: '中序线索的遍历规则',
      body: '找中序第一个结点：从根一路向左到没有左孩子。之后每次：若 rtag==1 则右指针就是后继；否则去右子树的「最左下」结点。',
    },
  ],
  run(t, input) {
    const tree = input?.custom?.tree as (number | null)[] | undefined
    const th = t.tree('tree', { label: '中序线索二叉树（结点下方标注右线索指向）' })
    const { root, nodes } = build(th, tree ? fromLevel(tree) : DEMO)
    let pre: number | null = null
    const inorder: number[] = []
    const threads: string[] = []
    let leftThreads = 0

    t.out('中序线索化 · 左空指前驱，前驱右空指后继')
    if (tree) t.out('使用自定义层序二叉树（# 为空位）')
    const walk = (u: number | null) => {
      if (u === null) return
      t.line(3)
      t.vars({ p: nodes[u].v })
      walk(nodes[u].l)
      t.line(4)
      if (nodes[u].l === null) {
        t.line(5)
        if (pre !== null) {
          th.thread(u, pre) // 左线索：虚线弧真实画出
          leftThreads++
        }
        t.vars({ p: nodes[u].v, pre: pre === null ? null : nodes[pre].v })
        t.out(`  ${nodes[u].v} 的左指针为空 → 指向前驱 ${pre === null ? 'null' : nodes[pre].v}`)
      }
      t.line(7)
      if (pre !== null && nodes[pre].r === null) {
        t.line(8)
        threads.push(`${nodes[pre].v}→${nodes[u].v}`)
        th.thread(pre, u)
        th.tag(pre, `线索→${nodes[u].v}`)
        t.vars({ p: nodes[u].v, pre: nodes[pre].v })
        t.out(`  前驱 ${nodes[pre].v} 的右指针为空 → 指向后继 ${nodes[u].v}（建立线索）`)
      }
      t.line(10)
      pre = u
      t.vars({ p: nodes[u].v, pre: nodes[u].v })
      inorder.push(nodes[u].v)
      th.hi(u, 'ok')
      t.line(11)
      walk(nodes[u].r)
    }
    walk(root)

    t.out(`中序序列：[${inorder.join(', ')}]`)
    t.out(`建立了 ${threads.length} 条右线索：${threads.join('，')}`)
    t.out(`空指针总数 = n + 1 = ${Object.keys(nodes).length + 1}，其中右线索 ${threads.length} 条 + 左线索 ${leftThreads} 条 = ${threads.length + leftThreads} 个被改造成线索`)
    t.out('线索化后，中序遍历可以不用栈：沿线索一路跳到后继即可')
  },
}
