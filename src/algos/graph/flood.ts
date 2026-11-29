import type { AlgoDef } from '../types'
import { mazeSpec } from '../inputSpecs'

const MAZE = [
  [0, 0, 1, 0, 0, 0],
  [1, 0, 1, 0, 1, 0],
  [0, 0, 0, 0, 1, 0],
  [0, 1, 1, 1, 1, 0],
  [0, 0, 0, 0, 0, 0],
]

const CODE = [
  'void floodFill(int sr, int sc) {',
  '    Queue<int[]> q = new LinkedList<>();',
  '    q.offer(new int[]{sr, sc});',
  '    visited[sr][sc] = true;',
  '    while (!q.isEmpty()) {',
  '        int[] cur = q.poll();',
  '        count++;                             // 统计连通块大小',
  '        for (int[] d : DIRS) {               // 上下左右四个方向',
  '            int nr = cur[0] + d[0], nc = cur[1] + d[1];',
  '            if (nr < 0 || nc < 0 || nr >= R || nc >= C) continue;',
  '            if (visited[nr][nc] || grid[nr][nc] == 1) continue;',
  '            visited[nr][nc] = true;          // 入队即标记，防止重复',
  '            q.offer(new int[]{nr, nc});',
  '        }',
  '    }',
  '}',
]

export const floodFill: AlgoDef = {
  id: 'floodFill',
  name: 'Flood Fill（连通块染色）',
  cat: 'graph',
  blurb: '网格上的 BFS：从起点出发，把能走到的格子逐层染色。迷宫、岛屿数量、涂色桶都是它。',
  code: CODE,
  complexity: { time: 'O(RC)', space: 'O(RC)' },
  input: 'scale',
  inputSpec: mazeSpec,
  notes: [
    {
      title: '和图上 BFS 完全同构',
      body: '网格的每个格子是一个顶点，相邻格子之间有一条边。所以 BFS 的模板一字不改，只是「邻居」从邻接表换成了四方向偏移数组。',
      exam: 'ICPC 搜索题的地基。「岛屿数量」「最大连通块」「能不能走到终点」全用它。注意方向数组写对，尤其别漏了越界判断。',
    },
    {
      title: '为什么入队时就标记',
      body: '若等出队才标记，同一个格子会被多个邻居重复入队，队列膨胀甚至死循环。这是 BFS 最经典的一行错误。',
    },
    {
      title: '统计连通块个数',
      body: '对整个网格扫一遍，遇到未访问的可走格子就做一次 Flood Fill 并把块数 +1，这就是「岛屿数量」的标准解法，复杂度依然是 O(RC)。',
    },
  ],
  run(t, input) {
    const maze = (input?.custom?.maze as number[][] | undefined) ?? MAZE
    const R = maze.length
    const C = maze[0].length
    const cells: (string | number)[][] = maze.map((row) => row.map((v) => (v === 1 ? '#' : '·')))
    const m = t.matrix('grid', R, C, {
      label: '网格（# 是墙，· 是可走，高亮 = 已染色）',
      rowLabels: Array.from({ length: R }, (_, i) => `${i}`),
      colLabels: Array.from({ length: C }, (_, j) => `${j}`),
      values: cells,
    })
    const q = t.sq('q', 'queue', { label: '队列（待扩展的格子）', title: '队首' })

    // 初始把所有格子按墙/通路着色
    for (let i = 0; i < R; i++)
      for (let j = 0; j < C; j++) if (maze[i][j] === 1) m.hi(i, j, 'dim')

    const visited = Array.from({ length: R }, () => new Array(C).fill(false))
    const DIRS = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]
    t.out(`Flood Fill · 网格 ${R}×${C}，从 (0,0) 出发`)

    t.line(2)
    t.line(3)
    const queue: [number, number][] = [[0, 0]]
    q.push('0,0')
    t.line(4)
    visited[0][0] = true
    m.hi(0, 0, 'ok')
    let count = 0
    let layer = 0
    let quizzed = false

    while (queue.length > 0) {
      t.line(5)
      const levelSize = queue.length
      layer++
      t.out(`—— 第 ${layer} 层，队列中有 ${levelSize} 个格子 ——`)
      t.vars({ layer, q: levelSize })
      for (let k = 0; k < levelSize; k++) {
        const cur = queue.shift() as [number, number]
        q.shift()
        t.line(7)
        count++
        m.hi(cur[0], cur[1], 'ok')
        t.out(`出队 (${cur[0]},${cur[1]})，累计 ${count} 格`)
        t.vars({ cur: `${cur[0]},${cur[1]}`, count })
        for (const d of DIRS) {
          t.line(9)
          const nr = cur[0] + d[0]
          const nc = cur[1] + d[1]
          t.line(10)
          if (nr < 0 || nc < 0 || nr >= R || nc >= C) continue
          t.line(11)
          if (visited[nr][nc] || maze[nr][nc] === 1) continue
          t.line(12)
          if (!quizzed) {
            quizzed = true
            t.quiz({
              q: 'BFS 染色为什么在「入队时」就标记 visited，而不是等「出队时」再标记？',
              options: [
                '否则同一个格子会被多个邻居重复入队，队列膨胀甚至死循环',
                '出队时标记会漏掉部分格子',
                '两种做法完全等价，只是风格不同',
              ],
              answer: 0,
              hint: '一个格子有多个邻居时，若等出队才标记，这些邻居都会把它再塞进队列（此时还没被标记），导致大量重复。入队即标记保证每格最多入队一次。',
            })
          }
          visited[nr][nc] = true
          m.hi(nr, nc, 'visit')
          t.line(13)
          queue.push([nr, nc])
          q.push(`${nr},${nc}`)
          t.out(`  (${nr},${nc}) 入队`)
          t.vars({ nr, nc, count, q: queue.length })
        }
      }
    }
    const total = R * C - maze.flat().filter((v) => v === 1).length
    t.out(`连通块大小 = ${count}，可走格子总数 = ${total}`)
    t.out(count === total ? '结论：所有可走格子互相连通' : `结论：还有 ${total - count} 个可走格子不可达`)
  },
}
