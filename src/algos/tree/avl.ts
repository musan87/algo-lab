import type { AlgoDef } from '../types'
import type { TreeH } from '../../core/tracer'

const CODE = [
  'Node insert(Node t, int key) {',
  '    if (t == null) return new Node(key);',
  '    if (key < t.val)      t.left  = insert(t.left,  key);',
  '    else if (key > t.val) t.right = insert(t.right, key);',
  '    else return t;                        // 重复键不插入',
  '    updateHeight(t);',
  '    int bf = height(t.left) - height(t.right);',
  '    if (bf >  1 && key < t.left.val)  return rotateRight(t);   // LL',
  '    if (bf < -1 && key > t.right.val) return rotateLeft(t);    // RR',
  '    if (bf >  1 && key > t.left.val) {                         // LR',
  '        t.left = rotateLeft(t.left);  return rotateRight(t);',
  '    }',
  '    if (bf < -1 && key < t.right.val) {                        // RL',
  '        t.right = rotateRight(t.right); return rotateLeft(t);',
  '    }',
  '    return t;',
  '}',
  'Node rotateRight(Node y) {',
  '    Node x = y.left;',
  '    y.left = x.right;                     // x 的右子树改挂到 y 左边',
  '    x.right = y;                          // y 下沉为 x 的右孩子',
  '    updateHeight(y); updateHeight(x);',
  '    return x;                             // x 成为该子树新根',
  '}',
]

interface N {
  id: number
  val: number
  left: N | null
  right: N | null
  h: number
  parent: N | null
}

export const avlInsert: AlgoDef = {
  id: 'avl',
  name: 'AVL 树插入与旋转',
  cat: 'tree',
  blurb: '带平衡因子的二叉排序树。插入后若失衡，用 LL/RR/LR/RL 四种旋转把高度差压回 1。',
  code: CODE,
  complexity: { time: 'O(log n)', space: 'O(log n)' },
  theory: (n) => Math.log2(Math.max(2, n)),
  input: 'array',
  noCompare: true,
  maxN: 7,
  notes: [
    {
      title: '四种失衡型别的判定',
      body: '以失衡结点 A 为基准，看新结点插在 A 的哪一侧子树：LL（左孩子的左子树）→ 右旋；RR → 左旋；LR → 先对左孩子左旋、再对 A 右旋；RL → 先对右孩子右旋、再对 A 左旋。',
      exam: '408 必考：给一组关键字，画出依次插入后的 AVL 树，并说明每次旋转。判型口诀「看新结点落在失衡点的哪个孙子位置」。',
    },
    {
      title: '平衡因子 BF = 左子树高 - 右子树高',
      body: 'AVL 要求所有结点 |BF| ≤ 1。插入只会让路径上的结点 BF 变化 ±1，因此只需沿插入路径回溯检查。',
    },
    {
      title: '为什么一次旋转就够（对插入）',
      body: '插入导致失衡时，最小失衡子树上做一次（或一对）旋转即可恢复，且子树高度回到插入前的值，所以祖先不会继续失衡。删除才可能需要一路旋转到根。',
      exam: '高频辨析：插入最多旋转 1 次（双旋算一组），删除最多 O(log n) 次。',
    },
    {
      title: 'AVL vs 红黑树',
      body: 'AVL 更严格平衡（|BF|≤1），查找更快但插入删除旋转更多；红黑树近似平衡，插删更快，所以 STL map / Java TreeMap 用红黑树。',
    },
    {
      title: '最少结点数与最大高度',
      body: '高度为 h 的 AVL 树最少结点数 N(h) = N(h-1) + N(h-2) + 1，即斐波那契数列，故 h = O(log n)。',
    },
  ],
  run(t, { arr }) {
    const keys = arr.slice(0, 11)
    const th: TreeH = t.tree('avl', { label: 'AVL 树（节点下方 h=高度 bf=平衡因子）' })
    let root: N | null = null

    const H = (n: N | null) => (n ? n.h : 0)
    const upd = (n: N) => {
      n.h = 1 + Math.max(H(n.left), H(n.right))
    }
    const bf = (n: N) => H(n.left) - H(n.right)
    const tag = (n: N) => th.tag(n.id, `h${n.h} bf${bf(n)}`)

    const setL = (p: N, c: N | null) => {
      p.left = c
      th.setLeft(p.id, c ? c.id : null)
      if (c) c.parent = p
    }
    const setR = (p: N, c: N | null) => {
      p.right = c
      th.setRight(p.id, c ? c.id : null)
      if (c) c.parent = p
    }

    /**
     * 右旋。at = 本次旋转在 insert() 里归属的代码行（LL → 8；RL 内层 → 14），
     * 旋转期间不再切到 rotateRight 函数体，保证动图与代码面板当前行一致。
     */
    const rotR = (y: N, at: number): N => {
      t.line(at)
      const x = y.left!
      t.vars({ y: y.val, x: x.val })
      th.hi([y.id, x.id], 'swap')
      t.out(`右旋：${y.val} 的左孩子 ${x.val} 上位`)
      setL(y, x.right)
      const p = y.parent
      x.parent = p
      if (p) {
        if (p.left === y) setL(p, x)
        else setR(p, x)
      } else {
        root = x
        th.root(x.id)
        x.parent = null
      }
      setR(x, y)
      upd(y)
      upd(x)
      tag(y)
      tag(x)
      th.unhi()
      th.hi(x.id, 'pivot')
      return x
    }

    /** 左旋。at = 本次旋转在 insert() 里归属的代码行（RR → 9；LR/RL 内层与外层 → 11/14） */
    const rotL = (x: N, at: number): N => {
      t.line(at)
      const y = x.right!
      t.vars({ x: x.val, y: y.val })
      th.hi([x.id, y.id], 'swap')
      t.out(`左旋：${x.val} 的右孩子 ${y.val} 上位`)
      setR(x, y.left)
      const p = x.parent
      y.parent = p
      if (p) {
        if (p.left === x) setL(p, y)
        else setR(p, y)
      } else {
        root = y
        th.root(y.id)
        y.parent = null
      }
      setL(y, x)
      upd(x)
      upd(y)
      tag(x)
      tag(y)
      th.unhi()
      th.hi(y.id, 'pivot')
      return y
    }

    let quizzedAvl = false
    const askRotate = () => {
      if (quizzedAvl) return
      quizzedAvl = true
      t.quiz({
        q: '在失衡结点的「左孩子的右子树」上插入导致失衡（LR 型），正确的调整是？',
        options: [
          '先对左孩子做左旋，再对失衡结点做右旋',
          '只对失衡结点做一次右旋（这就是 LL 型的做法）',
          '只对左孩子做一次右旋',
        ],
        answer: 0,
        hint: 'LR 要先把它「掰成 LL」：对左孩子左旋后，新结点就落到左侧的左子树上，再对失衡结点右旋。记忆：插入方向与旋转方向相反，RR↔左单旋、RL↔先右后左。',
      })
    }

    for (const key of keys) {
      t.line(1)
      t.out(`插入 ${key}`)
      if (root === null) {
        t.line(2)
        t.vars({ key })
        const id = th.node(key) as number
        const n: N = { id, val: key, left: null, right: null, h: 1, parent: null }
        root = n
        th.root(id)
        tag(n)
        th.hi(id, 'ok')
        continue
      }

      let cur: N = root
      let parent: N = root
      let newN: N | null = null
      while (cur) {
        th.hi(cur.id, 'active')
        parent = cur
        if (key < cur.val) {
          t.line(3)
          t.vars({ key, cur: cur.val })
          if (!cur.left) {
            t.line(2)
            const id = th.node(key) as number
            newN = { id, val: key, left: null, right: null, h: 1, parent: cur }
            setL(cur, newN)
            tag(newN)
            break
          }
          cur = cur.left
        } else if (key > cur.val) {
          t.line(4)
          t.vars({ key, cur: cur.val })
          if (!cur.right) {
            t.line(2)
            const id = th.node(key) as number
            newN = { id, val: key, left: null, right: null, h: 1, parent: cur }
            setR(cur, newN)
            tag(newN)
            break
          }
          cur = cur.right
        } else {
          t.line(5)
          t.out(`${key} 已存在，跳过`)
          break
        }
      }
      th.unhi()
      if (!newN) continue
      th.hi(newN.id, 'ok')

      // 沿插入路径回溯，更新高度并检查平衡
      let node: N | null = newN.parent
      while (node) {
        t.line(6)
        upd(node)
        tag(node)
        t.line(7)
        const b = bf(node)
        t.vars({ node: node.val, bf: b })
        if (b > 1) {
          const lb = bf(node.left!)
          if (lb < 0) {
            // LR：line 10 是分支头，line 11 才真正先左旋左孩子、再右旋本结点
            t.line(10)
            t.vars({ node: node.val, bf: b, type: 'LR' })
            t.out(`结点 ${node.val} BF=${b}，左孩子 BF=${lb}<0 → LR 型：先左旋左孩子，再右旋 ${node.val}`)
            askRotate()
            rotL(node.left!, 11) // 内层左旋：落在 line 11 的 t.left = rotateLeft(t.left)
            node = rotR(node, 11).parent // 外层右旋：同属 line 11 的 return rotateRight(t)
          } else {
            // LL：line 8 就是「单旋右」那一行
            t.line(8)
            t.vars({ node: node.val, bf: b, type: 'LL' })
            t.out(`结点 ${node.val} BF=${b}，左孩子 BF=${lb}≥0 → LL 型：右旋一次`)
            askRotate()
            node = rotR(node, 8).parent
          }
          continue
        }
        if (b < -1) {
          const rb = bf(node.right!)
          if (rb > 0) {
            // RL：line 13 是分支头，line 14 才真正先右旋右孩子、再左旋本结点
            t.line(13)
            t.vars({ node: node.val, bf: b, type: 'RL' })
            t.out(`结点 ${node.val} BF=${b}，右孩子 BF=${rb}>0 → RL 型：先右旋右孩子，再左旋 ${node.val}`)
            askRotate()
            rotR(node.right!, 14) // 内层右旋：落在 line 14 的 t.right = rotateRight(t.right)
            node = rotL(node, 14).parent // 外层左旋：同属 line 14 的 return rotateLeft(t)
          } else {
            // RR：line 9 就是「单旋左」那一行
            t.line(9)
            t.vars({ node: node.val, bf: b, type: 'RR' })
            t.out(`结点 ${node.val} BF=${b}，右孩子 BF=${rb}≤0 → RR 型：左旋一次`)
            askRotate()
            node = rotL(node, 9).parent
          }
          continue
        }
        node = node.parent
      }
      th.unhi()
      if (root) th.hi(root.id, 'ok')
    }
    t.out(`插入完成，共 ${keys.length} 个关键字`)
  },
}
