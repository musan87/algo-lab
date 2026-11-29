import type { AlgoDef } from '../types'

/* ------------------------------- 双向链表 ------------------------------- */

const DL_CODE = [
  'void insertAfter(Node p, int x) {',
  '    Node q = new Node(x);',
  '    q.next = p.next;              // ① 先接后继',
  '    q.prev = p;                   // ② 再指前驱',
  '    if (p.next != null)',
  '        p.next.prev = q;          // ③ 后继回指自己',
  '    p.next = q;                   // ④ 最后断开 p 的旧后继',
  '}',
  'void remove(Node p) {',
  '    if (p.prev != null) p.prev.next = p.next;',
  '    if (p.next != null) p.next.prev = p.prev;',
  '}',
]

export const doublyList: AlgoDef = {
  id: 'doublyList',
  name: '双向链表插入与删除',
  cat: 'linear',
  blurb: '每个结点有 prev 和 next。插删要同时改四条指针，顺序错了就断链。',
  code: DL_CODE,
  complexity: { time: 'O(1)', space: 'O(1)' },
  theory: () => 4,
  input: 'array',
  noCompare: true,
  notes: [
    {
      title: '四步顺序为什么不能乱',
      body: '必须先让 q 记住 p.next，再改 p.next.prev，最后才改 p.next。如果先把 p.next = q 改了，原来的后继就再也找不到，③ 那步就无从下手。这是双链表最高频的手写错误。',
      exam: '408 与机试都爱考「双向链表插入的四条指针语句排序」。口诀：新结点先接两边，再让邻居认新结点。',
    },
    {
      title: '删除要注意边界',
      body: '删首元结点时 p.prev 为 null，删尾结点时 p.next 为 null，两次判空都不能省。若用「带头结点的循环双链表」，则无需判空，代码更短。',
    },
    {
      title: '代价与收益',
      body: '每个结点多一个指针（空间 +50% 左右），换来的是「已知结点可 O(1) 前向删除」。LRU 缓存、文本编辑器的光标移动都靠它。',
    },
  ],
  run(t, { arr }) {
    // 演示需要 ≥3 个结点：插入（第二个结点后）与删除（第三个结点）才有完整四步
    const vals = arr.slice(0, 4).map(Number)
    while (vals.length < 3) vals.push(vals.length * 10 + 7)
    const lh = t.linked('list', { label: '双向链表（实线 = next，虚线 = prev）' })
    const ids: number[] = []
    for (const v of vals) ids.push(lh.node(v) as number)
    for (let i = 0; i < ids.length; i++) {
      lh.setNext(ids[i], i + 1 < ids.length ? ids[i + 1] : null)
      lh.setPrev(ids[i], i > 0 ? ids[i - 1] : null)
    }
    lh.head(ids[0])
    t.out(`双向链表 · 初始 ${vals.length} 个结点`)

    // 在第二个结点后插入
    const p = ids[1]
    const x = 88
    t.line(1)
    t.vars({ p: vals[1], x })
    t.line(2)
    const q = lh.node(x) as number
    t.out(`在结点 ${vals[1]} 之后插入 ${x}`)
    lh.hi(p, 'active')

    t.line(3)
    const oldNext = ids[2] ?? null
    t.vars({ p: vals[1], x, nxt: oldNext !== null ? vals[2] : null })
    lh.setNext(q, oldNext)
    t.out(`① q.next = ${oldNext ? '原 p 的后继' : 'null'}`)

    t.line(4)
    lh.setPrev(q, p)
    t.out(`② q.prev = p`)

    if (oldNext !== null) {
      t.line(6)
      lh.setPrev(oldNext, q)
      t.out(`③ 原后继的 prev 改为 q`)
    }

    t.line(7)
    t.quiz({
      q: '双链表在 p 之后插入 q，为什么必须把 p.next = q 放在最后一步？',
      options: [
        '先改 p.next 就丢了原来的后继，第③步「原后继.prev = q」就无从下手',
        '顺序其实无所谓，四条指针互不影响',
        '因为必须先建立 q.prev，再改其它指针',
      ],
      answer: 0,
      hint: '③ 需要访问原 p.next 才能改它的 prev。若先把 p.next 改成 q，原后继就再也找不到了。口诀：新结点先接两边，最后才让 p 认新孩子。',
    })
    t.vars({ p: vals[1], x })
    lh.setNext(p, q)
    t.out(`④ p.next = q（至此四步完成）`)
    lh.unhi()
    lh.hi(q, 'ok')

    // 删除一个中间结点：插入后链为 ids[1] ↔ q ↔ ids[2] ↔ ids[3]
    // 删除 ids[2] 的真实前驱是 q（不是 ids[1]）——否则 q 变孤儿
    const del = ids[2] as number
    t.line(9)
    t.vars({ p: vals[2] })
    t.out(`删除结点 ${vals[2]}`)
    const prevOf = q
    const nextOf = ids[3] ?? null
    t.line(10)
    t.vars({ p: vals[2], prev: x, nxt: nextOf !== null ? vals[3] : null })
    lh.hi(del, 'err') // 先把被删结点标红，删除前后能看清删的是谁
    t.out(`删除结点 ${vals[2]}（红色标记即待删结点）`)
    lh.setNext(prevOf, nextOf)
    t.line(11)
    if (nextOf !== null) lh.setPrev(nextOf, prevOf)
    lh.del(del)
    t.out(`删除完成：${x}.next 与 ${nextOf !== null ? '后结点.prev' : 'null'} 已同时更新，被删结点 ${vals[2]} 已摘除`)
    lh.hi(prevOf, 'ok')
    if (nextOf !== null) lh.hi(nextOf, 'ok')
  },
}

/* --------------------------------- 双指针 -------------------------------- */

const TP_CODE = [
  'boolean twoSum(int[] a, int target) {',
  '    int l = 0, r = a.length - 1;      // 有序数组才能这样收缩',
  '    while (l < r) {',
  '        int s = a[l] + a[r];',
  '        if (s == target) return true;  // 找到',
  '        if (s < target) l++;           // 和太小 → 换更大的左端',
  '        else r--;                      // 和太大 → 换更小的右端',
  '    }',
  '    return false;',
  '}',
]

export const twoPointers: AlgoDef = {
  id: 'twoPointers',
  name: '双指针（有序两数之和）',
  cat: 'basic',
  blurb: '一个指头一个指尾，和大了右指针左移、和小了左指针右移。每步都排除掉一整批不可能的配对。',
  code: TP_CODE,
  complexity: { time: 'O(n)', space: 'O(1)' },
  theory: (n) => n,
  input: 'array',
  maxN: 10,
  notes: [
    {
      title: '为什么这样不会漏解',
      body: '若 a[l] + a[r] < target，那么 a[l] 配任何一个 ≤ a[r] 的数都不够（因为数组有序），所以 a[l] 可以整个排除——这正是一次 O(n) 的剪枝。每步至少排除一个元素，所以总共 O(n)。',
      exam: 'CF 与笔试高频。前提是数组有序；无序时要么先排序（O(n log n)），要么用哈希（O(n) 空间）。',
    },
    {
      title: '三数之和 / 盛水容器',
      body: '三数之和：排序后固定第一个数，对后面用双指针。盛水容器：面积由较矮的一侧决定，所以每次移动较矮的那根——同一个贪心思路。',
    },
  ],
  run(t, { arr, target }) {
    const a = arr.slice(0, Math.min(10, arr.length)).map(Number).sort((x, y) => x - y)
    const h = t.array('a', a, { label: '有序数组（已排序）' })
    const n = a.length
    if (n < 2) {
      t.out('元素少于 2 个，无法演示双指针（至少需要两个数）')
      return
    }
    // 默认取一对「下标互不相同」的元素作目标：n ≥ 4 用 a[1] + a[n-2]（指针各走一步才命中）；
    // n = 2/3 时内层下标会与 a[1] 重合（n=3 时 a[1] 会自加），退回到首尾两端，保证 l ≠ r
    let ti = 1
    let tj = n - 2
    if (ti >= tj) {
      ti = 0
      tj = n - 1
    }
    const tg = target ?? Number(a[ti]) + Number(a[tj])

    t.out(`双指针求两数之和 = ${tg}`)
    let l = 0
    let r = n - 1
    h.ptr('l', l)
    h.ptr('r', r)
    h.range([l, r])

    while (l < r) {
      t.line(3)
      h.hi([l, r], 'cmp')
      const s = Number(a[l]) + Number(a[r])
      t.line(4)
      t.vars({ l, r, s, target: tg })
      t.cnt('比较')
      t.out(`a[${l}] + a[${r}] = ${a[l]} + ${a[r]} = ${s}`)
      t.line(5)
      if (s === tg) {
        h.hi([l, r], 'ok')
        t.vars({ l, r, s, target: tg })
        t.out(`命中！下标 ${l} 与 ${r}`)
        h.range(null)
        return
      }
      if (s < tg) {
        t.line(6)
        l++
        t.vars({ l, r, s, target: tg })
        h.ptr('l', l)
        t.out(`  偏小 → 左指针右移到 ${l}（排除 a[${l - 1}]）`)
      } else {
        t.line(7)
        r--
        t.vars({ l, r, s, target: tg })
        h.ptr('r', r)
        t.out(`  偏大 → 右指针左移到 ${r}（排除 a[${r + 1}]）`)
      }
      h.unhi()
      h.range(l < r ? [l, r] : null)
    }
    t.line(9)
    t.vars({ l, r, target: tg })
    h.ptr('l', null)
    h.ptr('r', null)
    t.out('两指针相遇，未找到配对')
  },
}
