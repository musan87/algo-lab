import type { AlgoDef } from '../types'
import { opsSpec } from '../inputSpecs'

const M = 7

const CODE = [
  'void insert(int key) {',
  '    int h = key % M;',
  '    Node p = new Node(key);',
  '    p.next = table[h];      // 头插法：新结点直接挂在链首',
  '    table[h] = p;',
  '}',
  'boolean search(int key) {',
  '    int h = key % M;',
  '    for (Node p = table[h]; p != null; p = p.next) {',
  '        if (p.key == key) return true;   // 命中',
  '    }',
  '    return false;',
  '}',
]

export const hashChain: AlgoDef = {
  id: 'hashChain',
  name: '散列表（链地址法）',
  cat: 'search',
  blurb: '冲突的元素挂成一条链。查找时先算桶号，再在链上逐个比较。',
  code: CODE,
  complexity: { time: 'O(1) 平均 / O(n) 最坏', space: 'O(n + M)' },
  theory: (n) => n * 1.5,
  input: 'array',
  noCompare: true,
  maxN: 10,
  inputSpec: opsSpec(
    '每行一条指令：`i x` 插入（可省略为 `x`），`? x` 查询 x 是否在表中。表长固定 7。留空使用内置示例。',
    '23\n47\n11\n? 47\n? 99',
    24,
  ),
  notes: [
    {
      title: '装填因子决定性能',
      body: 'α = 元素个数 / 表长。链地址法下平均查找长度 ≈ 1 + α/2（成功）。α 越大链越长，所以表长通常取「元素个数的 1.5 倍左右」再取最近的质数。',
      exam: '408 必考计算：给一组关键字和表长，画出散列表并求 ASL成功 / ASL失败。链地址法失败 ASL 的算法是「比较到空指针」，注意要把空也算一次比较。',
    },
    {
      title: '为什么表长常取质数',
      body: '取 h = key % M 时，若 M 含有小的质因子（如 2、5），关键字的规律性会导致大量冲突。取质数能让余数分布更均匀。',
    },
    {
      title: '链地址法 vs 开放定址法',
      body: '链地址法不产生「堆积」，删除简单（直接摘链），但需要额外指针空间。开放定址法（线性探测）空间省，但删除要用「墓碑标记」，否则会断掉探测链。',
    },
  ],
  run(t, input) {
    const customOps = input?.custom?.ops as string[][] | undefined
    const arr = input?.arr ?? []
    /** 关键字归一化：先取整再取模，3.5 这种小数必须先 floor，否则 h 会是 3.5 */
    const norm = (x: unknown): number | null => {
      if (x === undefined || x === null || String(x).trim() === '') return null
      const v = Number(x)
      if (!Number.isFinite(v)) return null
      return Math.abs(Math.trunc(v)) % 100
    }

    type HOp = { k: 'ins' | 'find'; v: number; label: string }
    const ops: HOp[] = []
    if (customOps) {
      for (const tok of customOps) {
        const lead = tok[0] ?? ''
        if (lead === '?' || lead === 'q' || lead === 'find') {
          const v = norm(tok[1] ?? '')
          if (v === null) {
            t.out(`跳过指令「${tok.join(' ')}」：查询需一个整数 key（如 ? 47）`)
            continue
          }
          ops.push({ k: 'find', v, label: '查询' })
        } else {
          const raw = lead === 'i' || lead === 'insert' ? (tok[1] ?? '') : lead
          const v = norm(raw)
          if (v === null) {
            t.out(`跳过指令「${tok.join(' ')}」：插入需一个整数 key（如 i 23）`)
            continue
          }
          ops.push({ k: 'ins', v, label: '插入' })
        }
      }
    }
    const keys = arr
      .slice(0, Math.min(8, arr.length))
      .map(norm)
      .filter((v): v is number => v !== null)

    if (!customOps && keys.length) {
      for (const k of keys) ops.push({ k: 'ins', v: k, label: '插入' })
      // 未给自定义指令流时的演示：一次命中 + 一次未命中
      // （自定义查询走 opsSpec 的 `? x` 指令——输入面板已无「查找目标值」框，不再读 input.target）
      const hit = keys[Math.floor(keys.length / 2)]
      // 未命中必须真的不在表里：(keys[0]+1000)%100 恒等于 keys[0]，永远命中的死代码
      let miss = (keys[0] + 13) % 100
      while (keys.includes(miss)) miss = (miss + 7) % 100
      ops.push({ k: 'find', v: hit, label: '查找（命中）' })
      ops.push({ k: 'find', v: miss, label: '查找（未命中）' })
    }

    const insertCount = ops.filter((o) => o.k === 'ins').length
    // 最坏情况：所有关键字同桶 → 列数 = 插入次数；列数上限 12 防止表格过宽
    const cols = Math.min(12, Math.max(4, insertCount))
    const table: number[][] = Array.from({ length: M }, () => [])
    const m = t.matrix('table', M, cols, {
      label: `散列表：表长 M = ${M}，h(k) = k % ${M}（每行是一条链）`,
      rowLabels: Array.from({ length: M }, (_, i) => `${i}`),
      colLabels: Array.from({ length: cols }, (_, i) => (i === 0 ? '链首' : '')),
      fill: null,
    })

    const redraw = (row: number, hiCell = -1, st: 'ok' | 'cmp' | 'active' = 'ok') => {
      for (let c = 0; c < cols; c++) {
        m.cell(row, c, table[row][c] ?? null)
      }
      if (hiCell >= 0) m.hi(row, hiCell, st)
    }

    t.out(
      `散列表 · 表长 M = ${M} · ${
        customOps ? `按指令流演示（共 ${insertCount} 次插入、${ops.length - insertCount} 次查询）` : `待插入 ${keys.length} 个关键字`
      }`,
    )
    if (!ops.length) {
      t.out('没有可用的关键字（输入为空），无法演示')
      return
    }

    let collide = 0
    const doInsert = (k: number) => {
      t.line(1)
      t.vars({ key: k })
      const h = k % M
      t.line(2)
      t.vars({ key: k, h })
      t.out(`插入 ${k}：h = ${k} % ${M} = ${h}`)
      if (table[h].length > 0) {
        collide++
        t.out(`  桶 ${h} 已有 ${table[h].length} 个元素，冲突！挂到链首`)
      }
      t.line(4) // 头插法：new Node(k) 后直接挂到链首
      table[h].unshift(k)
      t.line(5)
      redraw(h, 0, 'ok')
      t.out(`  桶 ${h} 当前链：${table[h].join(' → ')}`)
    }

    const doSearch = (label: string, target: number) => {
      t.line(7)
      t.vars({ key: target })
      const h = target % M
      t.line(8)
      t.vars({ key: target, h })
      t.out(`${label} ${target}：h = ${h}，链 = [${table[h].join(' → ') || '空'}]`)
      t.line(9)
      let found = false
      for (let i = 0; i < table[h].length; i++) {
        t.line(10)
        t.vars({ p: table[h][i], key: target })
        t.cnt('比较')
        if (table[h][i] === target) {
          found = true
          if (i < cols) m.hi(h, i, 'ok')
          t.vars({ found, p: table[h][i], key: target })
          t.out(`  第 ${i + 1} 次比较命中`)
          break
        }
        if (i < cols) m.hi(h, i, 'cmp')
        t.out(`  第 ${i + 1} 次比较：${table[h][i]} ≠ ${target}`)
      }
      if (!found) {
        t.out(`  走到链尾仍未命中 → 不存在（比较次数 = ${table[h].length}）`)
        if (table[h].length === 0) t.out('  该桶为空，一次比较都不用')
        t.line(12) // return false 只属于未命中路径；命中路径已在 line 10 return true
        t.vars({ found })
      }
    }

    for (const op of ops) {
      if (op.k === 'ins') doInsert(op.v)
      else doSearch(op.label, op.v)
    }
    t.out(`演示完成，共发生 ${collide} 次冲突，装填因子 α = ${insertCount}/${M} = ${(insertCount / M).toFixed(2)}`)
    t.out('提示：失败查找的 ASL 要把「比较到空指针」也算作一次比较')
    // 收尾：清掉最后一次探测/比较的高亮，桶内容保持可读
    for (let r = 0; r < M; r++) redraw(r)
  },
}
