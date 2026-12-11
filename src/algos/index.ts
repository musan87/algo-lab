import type { AlgoDef, CatId } from './types'
import { quickSort } from './sort/quick'
import { bubbleSort, selectionSort, insertionSort } from './sort/basic'
import { mergeSort, heapSort } from './sort/mergeheap'
import { binarySearch } from './search/binary'
import { reverseList } from './linear/list'
import { avlInsert } from './tree/avl'
import { dijkstra, bfs } from './graph/paths'
import { knapsack } from './dp/knapsack'
import { completeKnapsack, lis, lcs } from './dp/classic'
import { lowerBound, prefixSum, fastPow, sieve } from './basic/techniques'
import { dfs, dinic, hungarian } from './graph/more'
import { sparseTable, monotonicQueue, segmentLazy } from './ds/range'
import { tarjanScc, cutVertex } from './graph/tarjan'
import { trie, zFunction } from './string/trie_z'
import { countingSort, radixSort } from './sort/linear_sort'
import { hashChain } from './search/hash'
import { bellmanFord, criticalPath, spfa } from './graph/negative'
import { seqList, circularQueue } from './linear/seqqueue'
import { doublyList, twoPointers } from './linear/dlist'
import { blockSearch, btreeInsert, btreeDelete } from './search/block_btree'
import { preorder, postorder, threadedTree } from './tree/traverse2'
import { intervalDP, bitmaskDP, digitDP, treeDP } from './dp/treeInterval'
import { gcdLcm, radixConvert, stringHash, exgcd } from './basic/math'
import { permutations, subsets, binaryAnswer } from './basic/perm'
import { gridPath, climbStairs } from './dp/grid'
import { floodFill } from './graph/flood'
import { intervalSchedule, coinChange } from './basic/greedy'
import { convexHull, crossProduct } from './geom/hull'
import { stoneGame, wiggleSeq } from './fsm/machine'
import { nQueens } from './backtrack/nqueen'
import { unionFind } from './tree/unionfind'
import { topoSort } from './graph/topo'
import { monotonicStack, fenwick, segmentTree } from './ds/advanced'
import { kmp } from './string/kmp'
import { inorder, levelOrder } from './tree/traverse'
import { bstDelete, huffman } from './tree/bst_huffman'
import { shellSort } from './sort/shell'
import { prim } from './graph/prim'
import { kruskal, floyd } from './graph/mst'
import { bracketMatch, infixToPostfix } from './linear/stackapps'
import { openAddressHash } from './search/hash_open'
import { loserTree } from './sort/loser'
import { lca } from './tree/lca'
import { hld } from './tree/hld'
import { manacher } from './string/manacher'
import { acAuto } from './string/ac'
import { fcfs, mlfq, prioritySched, roundRobin, sjf } from './os/schedule'
import { clook, cscan, diskFcfs, look, scan, sstf } from './os/disk'

export const ALGOS: AlgoDef[] = [
  // 排序
  quickSort,
  mergeSort,
  heapSort,
  insertionSort,
  shellSort,
  countingSort,
  radixSort,
  bubbleSort,
  selectionSort,
  loserTree,
  // 查找
  binarySearch,
  blockSearch,
  btreeInsert,
  btreeDelete,
  hashChain,
  openAddressHash,
  // 线性结构
  reverseList,
  doublyList,
  seqList,
  circularQueue,
  bracketMatch,
  infixToPostfix,
  // 树
  preorder,
  inorder,
  postorder,
  levelOrder,
  threadedTree,
  bstDelete,
  huffman,
  avlInsert,
  unionFind,
  lca,
  hld,
  // 图
  dijkstra,
  bfs,
  dfs,
  topoSort,
  prim,
  kruskal,
  floyd,
  dinic,
  hungarian,
  tarjanScc,
  cutVertex,
  bellmanFord,
  spfa,
  criticalPath,
  floodFill,
  // 基础技巧
  gcdLcm,
  exgcd,
  radixConvert,
  lowerBound,
  binaryAnswer,
  twoPointers,
  intervalSchedule,
  coinChange,
  // 计算几何
  crossProduct,
  convexHull,
  prefixSum,
  fastPow,
  sieve,
  // 字符串
  kmp,
  trie,
  zFunction,
  stringHash,
  manacher,
  acAuto,
  // 进阶数据结构
  monotonicStack,
  monotonicQueue,
  fenwick,
  segmentTree,
  segmentLazy,
  sparseTable,
  // DP
  climbStairs,
  knapsack,
  completeKnapsack,
  gridPath,
  intervalDP,
  bitmaskDP,
  stoneGame,
  wiggleSeq,
  digitDP,
  treeDP,
  lis,
  lcs,
  // 回溯
  nQueens,
  permutations,
  subsets,
  // 操作系统
  fcfs,
  sjf,
  prioritySched,
  roundRobin,
  mlfq,
  // 磁盘调度
  diskFcfs,
  sstf,
  scan,
  cscan,
  look,
  clook,
]

export const ALGO_MAP = new Map(ALGOS.map((a) => [a.id, a]))

/** 动态注册或覆盖一个算法定义（支持插件化扩展） */
export function registerAlgo(def: AlgoDef): void {
  const idx = ALGOS.findIndex((a) => a.id === def.id)
  if (idx >= 0) ALGOS[idx] = def
  else ALGOS.push(def)
  ALGO_MAP.set(def.id, def)
}

/** 按 id 获取已注册算法 */
export function getAlgo(id: string): AlgoDef | undefined {
  return ALGO_MAP.get(id)
}

/** 按分类或关键词检索算法列表 */
export function listAlgos(filter?: { cat?: CatId; query?: string }): AlgoDef[] {
  const kw = filter?.query?.trim().toLowerCase() ?? ''
  return ALGOS.filter(
    (a) =>
      (!filter?.cat || a.cat === filter.cat) &&
      (!kw || a.name.toLowerCase().includes(kw) || a.blurb.toLowerCase().includes(kw)),
  )
}
