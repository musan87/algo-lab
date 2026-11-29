import type { AlgoDef } from '../types'
import { tupleSpec } from '../inputSpecs'

const CODE = [
  'void solve(int row) {',
  '    if (row == n) { ans++; return; }       // 得到一个合法解',
  '    for (int col = 0; col < n; col++) {',
  '        if (canPlace(row, col)) {',
  '            place(row, col);               // 放皇后',
  '            solve(row + 1);                // 递归下一行',
  '            remove(row, col);              // 回溯：撤销',
  '        }',
  '    }',
  '}',
  'boolean canPlace(int r, int c) {',
  '    for (int i = 0; i < r; i++) {',
  '        if (queen[i] == c) return false;                    // 同列',
  '        if (Math.abs(queen[i] - c) == r - i) return false;  // 同对角线',
  '    }',
  '    return true;',
  '}',
]

export const nQueens: AlgoDef = {
  id: 'nqueen',
  name: 'N 皇后',
  cat: 'backtrack',
  blurb: '逐行放置皇后，冲突就撤销再试。回溯法的标准模板：选择 → 递归 → 撤销。',
  code: CODE,
  complexity: { time: 'O(n!)', space: 'O(n)' },
  input: 'scale',
  inputSpec: tupleSpec(['棋盘 n'], '6', [[4, 9]]),
  notes: [
    {
      title: '回溯 = 深度优先搜索 + 剪枝',
      body: '在解空间树上做 DFS，一旦发现当前部分解不可能扩展成完整解，立即返回（剪枝）。本质是「带剪枝的穷举」。',
      exam: '408 常以「求所有解 / 最少步数」形式考回溯，注意与「分支限界法」的区别：回溯用 DFS 求所有解，分支限界用 BFS/优先队列求最优解。',
    },
    {
      title: '对称性剪枝',
      body: 'N 皇后解集关于垂直中线对称，可只搜前 ⌈n/2⌉ 列再镜像，把搜索量砍半。',
    },
    {
      title: '为什么只需要检查同列与两条对角线',
      body: '每行只放一个皇后，所以行冲突天然不存在；只需检查上方已放皇后的同列、主对角线（r-i == c-j）、副对角线（r+j == c+i）。',
    },
    {
      title: '状态记录技巧',
      body: '用三个布尔数组 col[]、diag1[]、diag2[] 把判断从 O(n) 降到 O(1)，整体复杂度从 O(n!·n) 优化到 O(n!)。',
    },
  ],
  run(t, input) {
    // custom：n ∈ [4, 9]；留空回退内置规模
    // n=8 有 92 个解，搜索树会撑爆事件预算；演示只走前 3 个解
    const customN = (input?.custom?.args as number[] | undefined)?.[0]
    const n = customN ?? Math.max(4, Math.min(6, (input?.arr ?? []).length))
    t.out(`N 皇后 · n = ${n}`)
    const board = t.matrix('board', n, n, {
      label: '棋盘',
      rowLabels: Array.from({ length: n }, (_, i) => `行${i}`),
      colLabels: Array.from({ length: n }, (_, i) => String(i)),
      fill: '',
      title: `♛ = 皇后位置，✗ = 冲突位置（n = ${n}）`,
    })
    const queen: number[] = new Array(n).fill(-1)
    let solutions = 0
    let lastSol: number[] | null = null // 递归回溯会把棋盘清空，收尾时用它回填最后一个完整解

    const scan = (r: number, c: number): boolean => {
      for (let i = 0; i < r; i++) {
        t.line(12)
        t.cnt('检查')
        if (queen[i] === c) {
          t.line(13)
          t.vars({ r, c, i, q: queen[i] })
          board.hi(r, c, 'err')
          t.out(`行${r} 列${c} 与行${i} 同列冲突`)
          return false
        }
        if (Math.abs(queen[i] - c) === r - i) {
          t.line(14)
          t.vars({ r, c, i, q: queen[i] })
          board.hi(r, c, 'err')
          t.out(`行${r} 列${c} 与行${i} 同对角线冲突`)
          return false
        }
      }
      t.line(16)
      return true
    }

    const MAX_SOLUTIONS = 3
    const solve = (row: number) => {
      t.line(2)
      if (solutions >= MAX_SOLUTIONS) return
      if (row === n) {
        solutions++
        lastSol = queen.slice()
        t.vars({ ans: solutions })
        t.out(`✓ 找到第 ${solutions} 个解`)
        for (let i = 0; i < n; i++) board.hi(i, queen[i], 'path') // 成解 = 解路径色
        if (solutions === 1) {
          t.quiz({
            q: '当前这个解能否通过镜像再得到一个解？',
            options: ['能，垂直镜像后仍合法', '不能，会与自身冲突', '取决于 n 的奇偶'],
            answer: n > 1 ? 0 : 1,
            hint: 'N 皇后解集关于垂直中线对称，镜像后仍是合法解。',
          })
        }
        return
      }
      t.line(3)
      for (let col = 0; col < n; col++) {
        if (solutions >= MAX_SOLUTIONS) break
        t.line(4)
        t.vars({ row, col })
        board.hi(row, col, 'active')
        if (!scan(row, col)) {
          board.hi(row, col, 'err')
          continue
        }
        t.line(5)
        queen[row] = col
        t.vars({ row, col, q: col })
        board.cell(row, col, '♛', 'active') // 放置中还未确认属于解，用 active
        t.line(6)
        solve(row + 1)
        t.line(7)
        queen[row] = -1
        t.vars({ row, col, back: true })
        board.cell(row, col, '', 'dim')
        t.out(`回溯：撤销 行${row} 列${col}`)
      }
    }

    // 无埋点地数一遍真实解数（n ≤ 9，瞬间完成），用于区分「演示截断」与「本来就这么少」
    const countAll = (size: number): number => {
      const q = new Array(size).fill(-1)
      let total = 0
      const canPlace = (r: number, c: number) => {
        for (let i = 0; i < r; i++) {
          if (q[i] === c || Math.abs(q[i] - c) === r - i) return false
        }
        return true
      }
      const walk = (r: number) => {
        if (r === size) {
          total++
          return
        }
        for (let c = 0; c < size; c++) {
          if (!canPlace(r, c)) continue
          q[r] = c
          walk(r + 1)
          q[r] = -1
        }
      }
      walk(0)
      return total
    }
    const total = countAll(n)

    solve(0)
    // 终帧把最后一个完整解回填到棋盘（否则递归回溯后画面零皇后）
    board.unhi()
    if (lastSol) {
      for (let i = 0; i < n; i++) board.cell(i, lastSol[i], '♛', 'path')
    }
    t.out(`搜索结束：n = ${n}，共有 ${total} 个解`)
    if (total > solutions) t.out(`动画演示了前 ${solutions} 个解（完整搜索 ${total} 个，超出事件预算已截断）`)
    else t.out(`已完整演示全部 ${solutions} 个解`)
  },
}
