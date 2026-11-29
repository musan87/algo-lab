import type { AlgoDef } from '../types'

const CODE = [
  'ListNode reverse(ListNode head) {',
  '    ListNode prev = null;',
  '    ListNode cur = head;',
  '    while (cur != null) {',
  '        ListNode next = cur.next;   // ① 先记住后继，否则断链后找不到',
  '        cur.next = prev;            // ② 指针反转',
  '        prev = cur;                 // ③ prev 前移',
  '        cur = next;                 // ④ cur 前移',
  '    }',
  '    return prev;                    // 新头结点',
  '}',
]

export const reverseList: AlgoDef = {
  id: 'reverseList',
  name: '单链表反转',
  cat: 'linear',
  blurb: '三指针迭代：先存后继，再改指针，最后双指针前移。笔试最高频的手写题。',
  code: CODE,
  complexity: { time: 'O(n)', space: 'O(1)' },
  theory: (n) => n * 3,
  input: 'array',
  noCompare: true,
  notes: [
    {
      title: '为什么必须先存 next',
      body: '执行 cur.next = prev 之后，原来的后继就找不到了。所以顺序必须是「存后继 → 改指针 → 移动指针」，四步顺序错一步就断链。',
      exam: '408 与机试都爱考：给出错误代码问「哪一步顺序错了」，答案通常是先改指针后存后继。',
    },
    {
      title: '循环结束时 prev 才是新头',
      body: '循环终止于 cur == null，此时 prev 指向原链表最后一个结点，也就是新链表的头。返回 cur 是常见错误（返回 null）。',
    },
    {
      title: '头结点 vs 头指针',
      body: '408 教材中带头结点的链表，反转后头结点仍在最前面、其后接反转后的首元结点。本演示是「不带头结点」的写法。',
    },
    {
      title: '递归写法',
      body: 'reverse(head): 若 head==null || head.next==null 返回 head；否则 newHead = reverse(head.next); head.next.next = head; head.next = null; return newHead。空间 O(n) 递归栈。',
    },
  ],
  run(t, { arr }) {
    const vals = arr.slice(0, 9)
    const n = vals.length
    const lh = t.linked('list', { label: '单链表' })
    const ids: number[] = []
    for (const v of vals) ids.push(lh.node(v) as number)
    for (let i = 0; i < n - 1; i++) lh.setNext(ids[i], ids[i + 1])
    if (n) lh.head(ids[0])
    t.out(`单链表反转 · 长度 ${n}`)

    t.line(2)
    let prev: number | null = null
    t.line(3)
    let cur: number | null = n ? ids[0] : null
    t.vars({ prev, cur: n ? vals[0] : null })
    lh.ptr('prev', prev)
    lh.ptr('cur', cur)

    let quizzed = false
    while (cur !== null) {
      t.line(4)
      t.vars({ cur: vals[ids.indexOf(cur)] })
      t.line(5)
      const idx = ids.indexOf(cur)
      const next: number | null = idx + 1 < n ? ids[idx + 1] : null
      t.vars({
        prev: prev === null ? null : vals[ids.indexOf(prev)],
        cur: vals[idx],
        next: next === null ? null : vals[idx + 1],
      })
      lh.ptr('next', next)
      lh.hi(cur, 'active')
      if (prev !== null) lh.hi(prev, 'visit')
      t.out(`cur = ${vals[idx]}：先记住后继 ${next === null ? 'null' : vals[idx + 1]}`)

      t.line(6)
      lh.setNext(cur, prev)
      t.out(`  反转指针：${vals[idx]}.next → ${prev === null ? 'null' : vals[ids.indexOf(prev)]}`)
      if (!quizzed) {
        quizzed = true
        t.quiz({
          q: '执行 cur.next = prev 之前，为什么必须先把它原来的后继存到 next 变量？',
          options: [
            '一旦 cur.next 被改写，原来的后继指针就丢了，链表会从这里断开',
            '保存 next 只是为了让代码更容易读，去掉也能跑',
            '因为 prev 可能为 null，必须先备份',
          ],
          answer: 0,
          hint: 'cur.next 是唯一指向原后继的线索，改写后原链表后半段就再也找不到了。所以顺序必须是「存后继 → 改指针 → 移指针」。',
        })
      }

      t.line(7)
      prev = cur
      t.vars({
        prev: vals[idx],
        cur: vals[idx],
        next: next === null ? null : vals[idx + 1],
      })
      lh.ptr('prev', prev)
      t.line(8)
      cur = next
      t.vars({
        prev: vals[idx],
        cur: next === null ? null : vals[idx + 1],
        next: next === null ? null : vals[idx + 1],
      })
      lh.ptr('cur', cur)
      lh.unhi()
      if (prev !== null) lh.hi(prev, 'ok')
    }
    t.line(10)
    t.vars({ prev: prev === null ? null : vals[ids.indexOf(prev)] })
    lh.head(prev)
    lh.ptr('prev', null)
    lh.ptr('cur', null)
    lh.ptr('next', null)
    lh.unhi()
    for (const id of ids) lh.hi(id, 'ok')
    t.out('反转完成：head 已指向原表尾结点')
  },
}
