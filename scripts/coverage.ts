/**
 * 覆盖度核对：把用户列的每一项技术，映射到具体的算法 id
 * 运行：npx esbuild scripts/coverage.ts --bundle --platform=node --format=esm --outfile=.tmp/c.mjs && node .tmp/c.mjs
 */
import { ALGOS } from '../src/algos/index'

type Entry = [item: string, by: string[], note?: string]

/** 每一项 → 覆盖它的算法 id；空数组表示未实现 */
const MAP: Entry[] = [
  /* ===== 基础数据结构 ===== */
  ['数组', ['quick', 'merge'], '数组是渲染层的基础视图（array）'],
  ['单链表', ['reverseList']],
  ['双链表', ['doublyList']],
  ['栈', ['bracket', 'postfix']],
  ['队列', ['circularQueue', 'bfs']],
  ['哈希表', ['hashChain']],
  ['二叉树', ['inorder', 'preorder', 'postorder', 'levelorder']],
  ['BST 二叉排序树', ['bst']],
  ['堆', ['heap'], '建堆 + 下沉；未单独做优先队列的插入删除'],
  ['并查集', ['unionfind']],
  ['四种遍历', ['preorder', 'inorder', 'postorder', 'levelorder']],
  ['特殊线性表', ['circularQueue', 'bracket'], '栈/队列/循环队列视为特殊线性表'],
  ['块状思想', ['blockSearch'], '仅分块查找；块状链表/莫队未做'],

  /* ===== 字符串 ===== */
  ['KMP 匹配', ['kmp']],
  ['串处理', ['bracket', 'postfix', 'zfunc']],
  ['字符串哈希', ['stringHash']],
  ['Trie 字典树', ['trie']],
  ['Z 函数', ['zfunc']],
  ['分割 / 替换 / 旋转', [], '未实现：属字符串操作的题型组合，无统一算法'],
  ['匹配 / 计数', ['kmp', 'zfunc'], '字符串匹配已覆盖；计数类靠具体题目'],

  /* ===== 排序与查找 ===== */
  ['排序', ['quick', 'merge', 'heap', 'insertion', 'shell', 'bubble', 'selection', 'countingSort', 'radixSort']],
  ['自定义排序', [], '未实现：比较器排序属 IO/语法层，无算法可视化价值'],
  ['二分（有序查找）', ['binarySearch', 'lowerBound']],
  ['二分答案', ['binaryAnswer']],
  ['有序查找', ['binarySearch', 'lowerBound', 'blockSearch']],

  /* ===== 双指针 / 贪心 / 枚举 ===== */
  ['双指针', ['twoPointers']],
  ['贪心', ['intervalSched', 'coinChange']],
  ['模拟', [], '题型，非算法，不做可视化'],
  ['枚举', ['nqueen'], '回溯式枚举；纯二进制枚举见「子集」'],
  ['穷举所有可能', ['nqueen']],
  ['子集 / 排列', ['permute', 'subsets']],
  ['规律题', [], '题型，无固定算法'],

  /* ===== 前缀和 / 差分 / 区间 ===== */
  ['前缀和', ['prefixSum']],
  ['差分', ['prefixSum'], '同一算法内有差分说明，但未单独演示区间加'],
  ['区间和', ['prefixSum', 'segmentTree', 'fenwick', 'st']],
  ['区间更新', ['segmentLazy']],
  ['区间 / 间隔问题', ['intervalDP', 'segmentLazy'], '区间 DP 与区间加已覆盖；区间调度未做'],
  ['区间调度', ['intervalSched']],

  /* ===== DP ===== */
  ['线性 DP', ['knapsack', 'completeKnapsack', 'lis', 'lcs']],
  ['背包', ['knapsack', 'completeKnapsack']],
  ['LIS', ['lis']],
  ['LCS', ['lcs']],
  ['路径 DP', ['gridPath']],
  ['爬楼梯', ['climb']],
  ['数位 DP', ['digitDP']],
  ['状压 DP', ['bitmaskDP']],
  ['树形 DP', ['treeDP']],
  ['交替子序列', ['wiggle']],
  ['最优策略', ['stoneGame'], 'Nim 异或/SG 函数的完整版未做，P/N 推演已覆盖'],
  ['找零', ['coinChange']],

  /* ===== 图 ===== */
  ['DFS', ['dfs']],
  ['BFS', ['bfs']],
  ['Flood Fill', ['floodFill']],
  ['连通块', ['floodFill', 'unionfind']],
  ['迷宫', ['floodFill'], 'BFS 求最短路未单独做，连通性已覆盖'],
  ['连通性', ['unionfind', 'bfs', 'dfs', 'tarjan']],
  ['集合合并', ['unionfind']],
  ['状态搜索', ['bitmaskDP'], '仅状压；BFS 状态搜索未做'],
  ['Dijkstra（单源）', ['dijkstra']],
  ['Floyd（任意两点）', ['floyd']],
  ['Bellman-Ford', ['bellmanFord']],
  ['Kruskal', ['kruskal']],
  ['Prim', ['prim']],
  ['拓扑排序', ['topo']],
  ['关键路径', ['aoe']],
  ['最大流', ['dinic']],
  ['二分图匹配', ['hungarian']],
  ['强连通 / 割点', ['tarjan', 'cutVertex']],

  /* ===== 数论 ===== */
  ['质数 / 筛法', ['sieve']],
  ['GCD / LCM', ['gcd']],
  ['模运算', ['fastPow', 'exgcd'], '快速幂含取模；扩展欧几里得求模逆元'],
  ['快速幂', ['fastPow']],
  ['同余', ['exgcd'], '扩展欧几里得解线性同余与模逆元'],
  ['大数取模', ['fastPow']],
  ['数论判断', ['sieve']],
  ['排列组合', ['permute', 'subsets'], '组合数 C(n,m) 未单独做'],
  ['容斥原理', [], '未实现：可视化成集合交集运算，收益低'],
  ['抽屉原理', [], '纯理论，不适合可视化'],
  ['进制转换', ['radix']],
  ['位运算', ['bitmaskDP', 'fenwick'], 'lowbit 与状态压缩已用；未做独立位运算专题'],

  /* ===== 计算几何 / 概率 ===== */
  ['点线距离 / 叉积', ['crossProduct']],
  ['凸包', ['convexHull']],
  ['数值计算', [], '未实现：二分求根 / 数值积分'],
  ['概率', [], '不适合确定性动画'],

  /* ===== IO 与题型 ===== */
  ['读多组数据', [], 'IO 层：自定义 Java 里用 while 循环即可，不属算法'],
  ['按格式输出', [], '自定义 Java 代码支持 println 与字符串拼接'],
  ['统计 / 筛选 / 去重 / 频次统计', ['countingSort', 'hashChain'], '去重未单独做'],
  ['矩阵', ['knapsack', 'lcs', 'intervalDP', 'bitmaskDP', 'sieve'], '矩阵是渲染层视图，多算法使用'],
  ['规则模拟', [], '题型'],
  ['两数之和', ['twoPointers']],
  ['括号匹配', ['bracket']],
  ['表达式', ['postfix']],
  ['单调栈', ['monoStack']],
]

/* ------------------------------ 汇总 ------------------------------ */

const ids = new Set(ALGOS.map((a) => a.id))
let covered = 0
let partial = 0
const missing: { item: string; note: string }[] = []
const badRef: string[] = []

for (const [item, by, note] of MAP) {
  for (const id of by) if (!ids.has(id)) badRef.push(`${item} → ${id}`)
  if (by.length > 0 && note) partial++
  else if (by.length > 0) covered++
  else missing.push({ item, note: note ?? '' })
}

console.log(`\n算法库共 ${ALGOS.length} 个\n`)
console.log(`清单条目 ${MAP.length} 项：`)
console.log(`  已覆盖（有直接对应算法） ${covered} 项`)
console.log(`  部分覆盖（有算法但有限制） ${partial} 项`)
console.log(`  未实现 ${missing.length} 项\n`)

if (badRef.length) {
  console.log('⚠ 引用了不存在的算法 id：')
  for (const b of badRef) console.log('  ' + b)
  console.log('')
}

console.log('未实现清单：')
for (const m of missing) console.log(`  · ${m.item.padEnd(18, '　')} ${m.note}`)

const groups = new Map<string, string[]>()
for (const [item, by] of MAP) {
  if (by.length === 0) continue
  const key = by.length === 1 ? by[0] : '多算法'
  const arr = groups.get(key) ?? []
  arr.push(item)
  groups.set(key, arr)
}
console.log('\n已覆盖明细（按算法聚合，仅列单算法映射）：')
for (const [k, v] of [...groups.entries()].sort()) {
  if (k === '多算法') continue
  console.log(`  ${k.padEnd(14)} ← ${v.join(' / ')}`)
}
console.log('')
