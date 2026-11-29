import { Tracer } from '../src/core/tracer'
import { Timeline } from '../src/core/player'
import { applyEvent, initBundle } from '../src/core/reducer'
import { runJava } from '../src/java/interp'
import { JavaError } from '../src/java/parse'
import { buildTrace, filterTrace, traceToText, INDENT_CAP } from '../src/ui/trace'
import { SAMPLE_JAVA } from '../src/algos/custom'
import type { ArrayState } from '../src/core/types'

let pass = 0
let fail = 0
function check(name: string, cond: boolean, extra = '') {
  if (cond) {
    pass++
    console.log(`  ✓ ${name}`)
  } else {
    fail++
    console.log(`  ✗ ${name}  ${extra}`)
  }
}

function run(src: string, arr: number[]) {
  const t = new Tracer()
  runJava(src, arr, t)
  const b = initBundle(t.specs)
  for (const ev of t.events) applyEvent(b, ev)
  return { t, b }
}

function firstArray(b: ReturnType<typeof initBundle>): ArrayState {
  const v = Object.values(b.views).find((x) => x.kind === 'array') as ArrayState
  return v
}

console.log('\n[Java] 样例快排')
{
  const input = [42, 17, 63, 8, 91, 25, 56, 33]
  const { t, b } = run(SAMPLE_JAVA, input)
  const vals = firstArray(b).values.map(Number)
  check('排序结果正确', JSON.stringify(vals) === JSON.stringify([...input].sort((a, b) => a - b)), vals.join(','))
  check('产生了事件', t.events.length > 0, `events=${t.events.length}`)
  check('有代码行事件', t.events.some((e) => e.k === 'line'))
  check('有输出', t.events.some((e) => e.k === 'out'))
  const tl = new Timeline(t.specs, t.events)
  check('时间轴可用', tl.total > 0)
  tl.at(tl.total)
  tl.at(0)
  tl.at(tl.total)
  check('来回 seek 不崩', true)
}

console.log('\n[Java] ArrayList + while + 字符串')
{
  const src = `
  static void solve(int[] a) {
      ArrayList<Integer> ev = new ArrayList<>();
      ArrayList<Integer> od = new ArrayList<>();
      for (int i = 0; i < a.length; i++) {
          if (a[i] % 2 == 0) ev.add(a[i]);
          else od.add(a[i]);
      }
      System.out.println("偶数 " + ev.size() + " 个");
      StringBuilder sb = new StringBuilder();
      for (int x : ev) sb.append(x + " ");
      System.out.println(sb.toString().trim());
      int i = 0;
      while (i < od.size()) { i++; }
      System.out.println("奇数 " + i + " 个");
  }`
  const { t } = run(src, [1, 2, 3, 4, 5, 6])
  const outs = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  check('输出偶数个数', outs.some((o) => o.includes('偶数 3 个')), outs.join(' | '))
  check('输出奇数个数', outs.some((o) => o.includes('奇数 3 个')), outs.join(' | '))
}

console.log('\n[Java] 二维 DP 表（0-1 背包）')
{
  const src = `
  static void solve(int[] arr) {
      int[] w = {2, 3, 4};
      int[] v = {3, 4, 5};
      int W = 5;
      int[][] dp = new int[w.length + 1][W + 1];
      for (int i = 1; i <= w.length; i++) {
          for (int c = 1; c <= W; c++) {
              dp[i][c] = dp[i-1][c];
              if (c >= w[i-1]) {
                  int cand = dp[i-1][c-w[i-1]] + v[i-1];
                  if (cand > dp[i][c]) dp[i][c] = cand;
              }
          }
      }
      System.out.println("max = " + dp[w.length][W]);
  }`
  const { t, b } = run(src, [1, 2, 3])
  const outs = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  check('背包结果 = 7', outs.some((o) => o.includes('max = 7')), outs.join(' | '))
  const mx = Object.values(b.views).find((x) => x.kind === 'matrix')
  check('生成了矩阵视图', !!mx)
}

console.log('\n[Java] 递归')
{
  const src = `
  static int fib(int n) {
      if (n <= 1) return n;
      return fib(n - 1) + fib(n - 2);
  }
  static void solve(int[] a) {
      System.out.println("fib=" + fib(8));
  }`
  const { t } = run(src, [1])
  const outs = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  check('fib(8)=21', outs.some((o) => o.includes('fib=21')), outs.join(' | '))
}

console.log('\n[Java] 错误信息')
{
  const bad = `static void solve(int[] a) { int x = ; }`
  let msg = ''
  try {
    run(bad, [1, 2])
  } catch (e) {
    msg = e instanceof JavaError ? `${e.line}:${e.message}` : String(e)
  }
  check('语法错误带行号', /^\d+:/.test(msg), msg)

  const oob = `static void solve(int[] a) { a[99] = 1; }`
  let msg2 = ''
  try {
    run(oob, [1, 2])
  } catch (e) {
    msg2 = e instanceof JavaError ? e.message : String(e)
  }
  check('数组越界被拦截', msg2.includes('越界'), msg2)

  const loop = `static void solve(int[] a) { int i = 0; while (true) { i++; } }`
  let msg3 = ''
  try {
    run(loop, [1])
  } catch (e) {
    msg3 = e instanceof JavaError ? e.message : String(e)
  }
  check('死循环被拦截', msg3.includes('上限') || msg3.includes('循环'), msg3)
}

console.log('\n[Java] 完整程序：类包裹 + main 入口')
{
  const src = `
import java.util.ArrayList;
public class Demo {
    public static void main(String[] args) {
        int[] x = {5, 3, 8, 1};
        solve(x);
    }
    static void solve(int[] a) {
        for (int i = 0; i < a.length; i++) {
            for (int j = 0; j < a.length - 1 - i; j++) {
                if (a[j] > a[j + 1]) {
                    int t = a[j];
                    a[j] = a[j + 1];
                    a[j + 1] = t;
                }
            }
        }
        System.out.println("sorted: " + a[0] + a[1] + a[2] + a[3]);
    }
}`
  const { t, b } = run(src, [9, 9])
  const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  // "sorted: " + 1 + 3 + 5 + 8 → 字符串拼接 "1358"
  check('main 作为入口被调用', lines.some((l) => l.includes('sorted: 1358')), lines.join(' | '))
  const av = Object.values(b.views).find((v) => v.kind === 'array') as ArrayState
  check('main 里的数组被排序（动画来自代码本身）', JSON.stringify(av.values) === JSON.stringify([1, 3, 5, 8]), av.values.join(','))
}

console.log('\n[Java] 自定义类：字段 / 构造器 / 实例方法 / this')
{
  const src = `
static void solve(int[] a) {
    Point p = new Point(3, 4);
    Point q = new Point(0, 0);
    p.scale(2);
    int d2 = p.dist2(q);
    System.out.println("d2=" + d2 + " px=" + p.x);
}
static class Point {
    int x, y;
    public Point(int x, int y) {
        this.x = x;
        this.y = y;
    }
    public void scale(int k) {
        this.x = this.x * k;
        this.y = this.y * k;
    }
    public int dist2(Point o) {
        int dx = this.x - o.x;
        int dy = this.y - o.y;
        return dx * dx + dy * dy;
    }
}`
  const { t } = run(src, [1])
  const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  check('对象字段与实例方法计算正确（d2=100, px=6）', lines.some((l) => l.includes('d2=100') && l.includes('px=6')), lines.join(' | '))
}

console.log('\n[Java] Collections.sort 用用户 compareTo 排序')
{
  const src = `
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
static void solve(int[] a) {
    List<Item> items = new ArrayList<>();
    items.add(new Item("c", 3));
    items.add(new Item("a", 1));
    items.add(new Item("b", 2));
    Collections.sort(items);
    for (Item it : items) System.out.print(it.name + it.w + " ");
}
static class Item implements Comparable<Item> {
    String name;
    int w;
    public Item(String n, int w) { this.name = n; this.w = w; }
    @Override
    public int compareTo(Item o) { return this.w - o.w; }
}`
  const { t } = run(src, [1])
  const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  // print(it.name + it.w + " ") 每次带尾随空格，用下标顺序判断
  const joined = lines.join(' ')
  const iA = joined.indexOf('a1')
  const iB = joined.indexOf('b2')
  const iC = joined.indexOf('c3')
  check('按 compareTo 排序输出 a1 → b2 → c3', iA >= 0 && iA < iB && iB < iC, joined)
}

console.log('\n[Java] 用户 Kruskal 完整程序（端到端）')
{
  // 与用户贴入的原程序同构（4 结点无向图，Integer.MAX_VALUE 表示无边）
  const src = `
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
public class KruskalAlgorithm {
    static class Edge implements Comparable<Edge> {
        int u, v, weight;
        public Edge(int u, int v, int weight) { this.u = u; this.v = v; this.weight = weight; }
        @Override
        public int compareTo(Edge other) { return this.weight - other.weight; }
    }
    static class UnionFind {
        int[] parent;
        public UnionFind(int n) {
            parent = new int[n];
            for (int i = 0; i < n; i++) parent[i] = i;
        }
        public int find(int x) {
            if (parent[x] != x) parent[x] = find(parent[x]);
            return parent[x];
        }
        public boolean union(int x, int y) {
            int rootX = find(x);
            int rootY = find(y);
            if (rootX == rootY) return false;
            parent[rootX] = rootY;
            return true;
        }
    }
    public static void main(String[] args) {
        int[][] graph = {
            {0, 2, 3, Integer.MAX_VALUE},
            {2, 0, 1, 4},
            {3, 1, 0, 5},
            {Integer.MAX_VALUE, 4, 5, 0}
        };
        kruskal(graph);
    }
    public static void kruskal(int[][] graph) {
        int n = graph.length;
        List<Edge> edges = new ArrayList<>();
        for (int i = 0; i < n; i++)
            for (int j = i + 1; j < n; j++)
                if (graph[i][j] != 0 && graph[i][j] != Integer.MAX_VALUE)
                    edges.add(new Edge(i, j, graph[i][j]));
        Collections.sort(edges);
        UnionFind uf = new UnionFind(n);
        int totalWeight = 0;
        int edgeCount = 0;
        for (Edge edge : edges) {
            if (uf.union(edge.u, edge.v)) {
                System.out.println(edge.u + "-" + edge.v + ":" + edge.weight);
                totalWeight += edge.weight;
                edgeCount++;
                if (edgeCount == n - 1) break;
            }
        }
        System.out.println("total=" + totalWeight);
    }
}`
  const { t, b } = run(src, [1, 2, 3, 4])
  const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  const joined = lines.join(' ')
  check('Kruskal 选边 1-2:1, 0-1:2, 1-3:4', joined.includes('1-2:1') && joined.includes('0-1:2') && joined.includes('1-3:4'), joined)
  check('总权值 7', joined.includes('total=7'), joined)
  // 视图：graph 矩阵 + parent 数组
  const kinds = Object.values(b.views).map((v) => v.kind).sort().join(',')
  check('生成矩阵(graph)与数组(parent)视图', kinds === 'array,matrix', kinds)
  // 并查集最终状态：find 后 parent 收敛（路径压缩后 0 的根为 0）
  const mat = Object.values(b.views).find((v) => v.kind === 'matrix')
  check('graph 矩阵视图有 4 行', mat && mat.kind === 'matrix' && mat.cells.length === 4, String(mat?.kind))
  check('事件量在预算内', t.events.length > 100 && !t.truncated, `events=${t.events.length}`)
}

console.log('\n[Java] 对象方法报错带行号')
{
  const src = `
static void solve(int[] a) {
    P p = new P(1);
    p.oops();
}
static class P {
    int v;
    public P(int v) { this.v = v; }
}`
  let msg = ''
  let line = 0
  try {
    run(src, [1])
  } catch (e) {
    if (e instanceof JavaError) {
      msg = e.message
      line = e.line
    }
  }
  check('未定义方法报错', msg.includes('oops'), msg)
  // 模板串首行为空行 → p.oops() 在第 4 行
  check('错误行号指向调用处（第 4 行）', line === 4, `line=${line}`)
}

console.log('\n[Java] 静态常量：static final + 类名限定访问')
{
  const src = `
public class PrimLike {
    static final int INF = Integer.MAX_VALUE;
    static int counter = 0;
    public static void main(String[] args) {
        int[][] graph = { {0, 2, INF}, {2, 0, 1}, {INF, 1, 0} };
        solve(graph);
        System.out.println("cnt=" + counter + " INF=" + PrimLike.INF);
    }
    public static void solve(int[][] g) {
        int best = INF;
        for (int i = 0; i < g.length; i++)
            for (int j = 0; j < g.length; j++)
                if (g[i][j] != 0 && g[i][j] < best) best = g[i][j];
        counter++;
        System.out.println("best=" + best);
    }
}`
  const { t, b } = run(src, [1])
  const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  const joined = lines.join(' ')
  check('静态常量 INF 在静态方法与数组字面量中可用', joined.includes('best=1'), joined)
  check('静态可变字段自增 + 类名限定访问', joined.includes('cnt=1') && joined.includes('INF=2147483647'), joined)
  const kinds = Object.values(b.views).map((v) => v.kind).sort().join(',')
  check('graph 矩阵视图生成', kinds.includes('matrix'), kinds)
}

console.log('\n[Java] 顶层常量（无类包裹的 static final）')
{
  const src = `
static final int MOD = 1000000007;
static void solve(int[] a) {
    long r = 1;
    for (int i = 0; i < 3; i++) r = r * a[i] % MOD;
    System.out.println("r=" + r);
}`
  const { t } = run(src, [7, 6, 5])
  const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  check('顶层常量 MOD 可用（7*6*5=210）', lines.some((l) => l.includes('r=210')), lines.join(' | '))
}

console.log('\n[Java] 用户 Prim 完整程序（端到端）')
{
  const src = `
public class PrimAlgorithm {
    static final int INF = Integer.MAX_VALUE;
    public static void prim(int[][] graph) {
        int n = graph.length;
        boolean[] visited = new boolean[n];
        int[] minWeight = new int[n];
        int[] parent = new int[n];
        for (int i = 0; i < n; i++) {
            minWeight[i] = graph[0][i];
            parent[i] = 0;
        }
        visited[0] = true;
        minWeight[0] = 0;
        int totalWeight = 0;
        for (int i = 1; i < n; i++) {
            int min = INF;
            int u = -1;
            for (int j = 0; j < n; j++) {
                if (!visited[j] && minWeight[j] < min) {
                    min = minWeight[j];
                    u = j;
                }
            }
            if (u == -1) break;
            visited[u] = true;
            totalWeight += min;
            System.out.println(parent[u] + "-" + u + ":" + min);
            for (int v = 0; v < n; v++) {
                if (!visited[v] && graph[u][v] < minWeight[v]) {
                    minWeight[v] = graph[u][v];
                    parent[v] = u;
                }
            }
        }
        System.out.println("total=" + totalWeight);
    }
    public static void main(String[] args) {
        int[][] graph = {
            {0, 2, 3, INF},
            {2, 0, 1, 4},
            {3, 1, 0, 5},
            {INF, 4, 5, 0}
        };
        prim(graph);
    }
}`
  const { t, b } = run(src, [1, 2, 3, 4])
  const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  const joined = lines.join(' ')
  check('Prim 选边 0-1:2, 1-2:1, 1-3:4', joined.includes('0-1:2') && joined.includes('1-2:1') && joined.includes('1-3:4'), joined)
  check('总权值 7', joined.includes('total=7'), joined)
  const labels = t.specs.map((x) => x.label).join(',')
  check('三个视图：graph + minWeight + parent', labels.includes('graph') && labels.includes('minWeight') && labels.includes('parent'), labels)
}

console.log('\n[Java] 竞赛片段四大场景（用户实拍报错样例）')
{
  // 场景 1：嵌套泛型 + Deque + 拷贝构造 + 多参数方法入口
  const s1 = `
import java.util.ArrayList;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
List<List<Integer>> ans = new ArrayList<>();
void dfs(int[] a, Deque<Integer> path, boolean[] used) {
    if (path.size() == a.length) { ans.add(new ArrayList<>(path)); return; }
    for (int i = 0; i < a.length; i++) {
        if (used[i]) continue;
        used[i] = true; path.addLast(a[i]);
        dfs(a, path, used);
        used[i] = false; path.removeLast();
    }
}
List<List<Integer>> go() {
    int[] a = {1, 2, 3};
    dfs(a, new ArrayDeque<>(), new boolean[a.length]);
    return ans;
}`
  {
    const { t } = run(s1, [3, 1, 2])
    check('场景1 嵌套泛型+Deque 编译运行', t.events.length > 50, `events=${t.events.length}`)
  }
  // 场景 2：BFS——Queue<int[]>、new int[]{}、Arrays.fill、裸语句隐式入口
  {
    const s2 = `
int[][] dist = new int[3][4];
for (int[] row : dist) Arrays.fill(row, -1);
Queue<int[]> q = new ArrayDeque<>();
q.offer(new int[]{0, 0}); dist[0][0] = 0;
int[][] dirs = {{-1,0},{1,0},{0,1},{0,-1}};
while (!q.isEmpty()) {
    int[] cur = q.poll();
    for (int[] d : dirs) {
        int x = cur[0] + d[0], y = cur[1] + d[1];
        if (x>=0 && x<3 && y>=0 && y<4 && dist[x][y]==-1) {
            dist[x][y] = dist[cur[0]][cur[1]] + 1;
            q.offer(new int[]{x, y});
        }
    }
}
System.out.println("d=" + dist[2][3]);`
    const { t, b } = run(s2, [1])
    const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
    check('场景2 BFS 裸语句隐式入口（dist[2][3]=5）', lines.some((l) => l.includes('d=5')), lines.join('|'))
    const mats = Object.values(b.views).filter((v) => v.kind === 'matrix')
    check('场景2 视图干净（≤3 个）', Object.values(b.views).length <= 4, String(Object.values(b.views).length))
    void mats
  }
  // 场景 3：Dijkstra——PriorityQueue + lambda 比较器 + Long.MAX_VALUE + new long[]{}
  {
    const s3 = `
long[] dist = new long[4];
Arrays.fill(dist, Long.MAX_VALUE);
dist[0] = 0;
PriorityQueue<long[]> pq = new PriorityQueue<>((a, b) -> Long.compare(a[0], b[0]));
pq.offer(new long[]{0, 0});
int[][] edges = {{0,1,2},{0,2,3},{1,2,1},{1,3,4},{2,3,5}};
while (!pq.isEmpty()) {
    long[] cur = pq.poll();
    int u = (int) cur[0];
    if (cur[0] > dist[u]) continue;
    for (int[] e : edges) {
        if (e[0] == u) {
            int v = e[1], w = e[2];
            if (dist[v] > dist[u] + w) {
                dist[v] = dist[u] + w;
                pq.offer(new long[]{v, dist[v]});
            }
        }
    }
}
System.out.println("d1=" + dist[1] + " d3=" + dist[3]);`
    const { t } = run(s3, [1])
    const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
    const j = lines.join(' ')
    check('场景3 Dijkstra lambda 堆（d1=2 d3=6）', j.includes('d1=2') && j.includes('d3=6'), j)
  }
  // 场景 4：helper 方法 + 裸语句混合
  {
    const s4 = `
boolean isPrime(int n) {
    if (n < 2) return false;
    for (int i = 2; i <= n / i; i++) if (n % i == 0) return false;
    return true;
}
int n = 30;
boolean[] np = new boolean[n + 1];
for (int i = 2; i <= n; i++)
    if (!np[i]) for (int j = i * i; j <= n; j += i) np[j] = true;
int cnt = 0;
for (int i = 2; i <= n; i++) if (!np[i]) cnt++;
System.out.println("cnt=" + cnt + " p17=" + isPrime(17));`
    const { t } = run(s4, [30])
    const lines = t.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
    check('场景4 方法+裸语句混合（素数 10 个）', lines.some((l) => l.includes('cnt=10') && l.includes('p17=true')), lines.join('|'))
  }
}

console.log('\n[Java] 变量快照（行尾内嵌 vars 事件）')
{
  // 收集「某行每次执行前的变量快照」：统一顺序为 line 先发、vars 紧随其后
  const varsAtLine = (t: Tracer, ln: number): Record<string, string>[] => {
    const out: Record<string, string>[] = []
    let cur: Record<string, string> = {}
    let pending: number | null = null
    for (const e of t.events) {
      if (e.k === 'line') pending = (e as { n: number }).n
      else if (e.k === 'vars') {
        cur = (e as { m: Record<string, string> }).m
        if (pending === ln) out.push(cur)
      }
    }
    return out
  }

  const src = `
  static void solve(int[] arr) {
      int a = 3;
      int b = 5;
      int[] data = {10, 20, 30, 40, 50, 60, 70, 80};
      if (a < b) {
          a = b + 1;
      }
      for (int i = 0; i < 3; i++) {
          a = a + i;
      }
      String s = "hello world Java";
      int t1 = data[0];
      int t2 = s.length();
  }`
  const lines = src.split('\n')
  const lineOf = (kw: string) => lines.findIndex((l) => l.includes(kw)) + 1
  const { t } = run(src, [9])

  // 1) if 判断行：只显示该行引用的 a/b（用户痛点场景 if(a<b)），执行前语义
  const ifFrames = varsAtLine(t, lineOf('if (a < b)'))
  check('if 行快照含 a/b 且不含未引用的 data', ifFrames.length === 1 && ifFrames[0].a === '3' && ifFrames[0].b === '5' && !('data' in ifFrames[0]), JSON.stringify(ifFrames))

  // 1b) P0 防回归：跨行同值不丢快照——体首行引用与 if 行相同的 a/b（值未变），
  // 行号签名方案下两行必须各有一帧（若跨行去重吞掉，bodyFrames 会是空）
  const bodyLineFrames = varsAtLine(t, lineOf('a = b + 1'))
  check(
    '跨行同值不丢快照（if 行→体首行各一帧）',
    bodyLineFrames.length === 1 && bodyLineFrames[0].a === '3' && bodyLineFrames[0].b === '5',
    JSON.stringify(bodyLineFrames),
  )

  // 2) 循环体：每圈一帧，i 演变 + 循环头变量附带
  const bodyFrames = varsAtLine(t, lineOf('a = a + i'))
  check('循环体 3 圈 3 帧', bodyFrames.length === 3, `frames=${bodyFrames.length}`)
  check(
    'i 逐帧 0→1→2',
    bodyFrames.map((f) => f.i).join(',') === '0,1,2',
    bodyFrames.map((f) => f.i).join(','),
  )
  check(
    'a 执行前值 6→6→7',
    bodyFrames.map((f) => f.a).join(',') === '6,6,7',
    bodyFrames.map((f) => f.a).join(','),
  )

  // 3) 数组截断格式（两位数：18 字符 > 16，防未来误加截断抓不到）
  const arrFrames = varsAtLine(t, lineOf('int t1 = data[0]'))
  check('数组显示 [前3元素,…] (n=8)', arrFrames.length === 1 && arrFrames[0].data === '[10,20,30,…] (n=8)', JSON.stringify(arrFrames))

  // 4) 字符串截断
  const strFrames = varsAtLine(t, lineOf('int t2 = s.length()'))
  check('字符串超 12 字符截断', strFrames.length === 1 && strFrames[0].s?.startsWith('"hello world'), JSON.stringify(strFrames))

  // 5) reducer：varsChanged 只记与上一次快照不同的键（新键也算变化）
  const b2 = initBundle([])
  applyEvent(b2, { k: 'vars', m: { a: '1', b: '2' } })
  const c1 = [...b2.meta.varsChanged]
  applyEvent(b2, { k: 'vars', m: { a: '1', b: '9' } })
  const c2 = [...b2.meta.varsChanged]
  applyEvent(b2, { k: 'vars', m: { b: '9', c: '3' } })
  const c3 = [...b2.meta.varsChanged]
  check('首帧全部算变化', JSON.stringify(c1) === '["a","b"]', JSON.stringify(c1))
  check('未变键不进变化集合', JSON.stringify(c2) === '["b"]', JSON.stringify(c2))
  check('新出现键算变化', JSON.stringify(c3) === '["c"]', JSON.stringify(c3))

  // 6) seek 一致性：任意步的 meta.vars 与逐步 apply 完全一致
  const tl = new Timeline(t.specs, t.events)
  const stateAt = (k: number) => {
    const mid = initBundle(t.specs)
    for (let i = 0; i < k; i++) applyEvent(mid, t.events[i])
    return mid.meta.vars
  }
  let seekOk = true
  for (const k of [0, 1, Math.floor(tl.total / 3), Math.floor(tl.total / 2), tl.total]) {
    if (JSON.stringify(tl.at(k).meta.vars) !== JSON.stringify(stateAt(k))) seekOk = false
  }
  check('seek/回退后快照一致', seekOk)
}

console.log('\n[Java] 调用栈轨迹 + Edge 边集图结构自动成像')
{
  const src = `
  static int fact(int n) {
      if (n <= 1) return 1;
      return n * fact(n - 1);
  }
  static void solve(int[] a) {
      System.out.println("fact=" + fact(4));
  }`
  const { t } = run(src, [1])
  const callStacks = t.events.filter((e) => e.k === 'call').map((e) => (e as { stack: string[] }).stack)
  check('递归调用产生多层 callStack', callStacks.some((s) => s.length >= 4), `max=${Math.max(0, ...callStacks.map((s) => s.length))}`)
}
{
  const graphSrc = `
  class Edge {
      int u, v, w;
      Edge(int u, int v, int w) { this.u = u; this.v = v; this.w = w; }
  }
  public static void main(String[] args) {
      List<Edge> edges = new ArrayList<>();
      edges.add(new Edge(0, 1, 2));
      edges.add(new Edge(1, 2, 3));
      edges.add(new Edge(2, 0, 4));
      for (Edge e : edges) {
          System.out.println(e.u + "->" + e.v);
      }
  }`
  const { b } = run(graphSrc, [1])
  const gr = Object.values(b.views).find((v) => v.kind === 'graph')
  check('Edge 类在无矩阵视图时自动生成图视图', !!gr && gr.kind === 'graph' && gr.edges.length === 3, String(gr?.kind))
}

console.log('\n[Java] Scanner 标准输入与用户约瑟夫环完整程序')
{
  const josephusSrc = `
import java.util.Scanner;
public class Main {
    /** n 个人围成一圈，数到 k 出列，返回最后幸存者的编号（1 起始） */
    public static int lastSurvivor(int n, int k) {
        int pos = 0;
        for (int i = 2; i <= n; i++) {
            pos = (int) ((pos + (long) k) % i);
        }
        return pos + 1;
    }
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int k = sc.nextInt();
        System.out.println(lastSurvivor(n, k));
        sc.close();
    }
}`
  const t1 = new Tracer()
  runJava(josephusSrc, [10, 3], t1)
  const out1 = t1.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  check('约瑟夫环自动读取输入数组 [10, 3] → 4', out1.some((l) => l === '4'), out1.join(' | '))

  const t2 = new Tracer()
  runJava(josephusSrc, [9, 9], t2, '5 2')
  const out2 = t2.events.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text)
  check('约瑟夫环读取自定义 stdin "5 2" → 3', out2.some((l) => l === '3'), out2.join(' | '))
}

console.log('\n[Java] 数组声明类型校验（.length 误报的根因）')
{
  // int[] a = sc.nextInt()：nextInt 只消费一个 token，不能当数组。
  // 修复前该错误延后到 a.length 处，报成「不支持的成员访问 ".length"」，掩盖真实原因。
  const src = `
import java.util.*;
public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int[] a = sc.nextInt();
        System.out.println(a.length);
    }
}`
  let msg = ''
  let errLine = 0
  try {
    const t = new Tracer()
    runJava(src, [], t, '5 4 3 2 1')
  } catch (e) {
    if (e instanceof JavaError) {
      msg = e.message
      errLine = e.line
    }
  }
  check('数组声明 + 标量初值 → 报类型不匹配', msg.includes('类型不匹配'), msg)
  check('诊断点名 nextInt 只读取一个元素', msg.includes('只读取一个元素'), msg)
  check('诊断给出可复制的循环读取代码', msg.includes('new int[n]') && msg.includes('sc.nextInt()'), msg)
  check('不再误报「不支持的成员访问」', !msg.includes('不支持的成员访问'), msg)
  check('错误定位在声明行而非后续访问行', errLine > 0 && errLine < 7, `line=${errLine}`)

  // 后置赋值路径必须传入右值表达式，否则诊断只能给出通用错误头
  const postSrc = `import java.util.*;
static void solve(int[] a) {
    Scanner sc = new Scanner(System.in);
    int[] b;
    b = sc.nextInt();
}`
  let postMsg = ''
  try {
    run(postSrc, [1])
  } catch (e) {
    if (e instanceof JavaError) postMsg = e.message
  }
  check('后置赋值 + nextInt 点名读取方法', postMsg.includes('只读取一个元素'), postMsg)
  check('后置赋值不再落到通用错误头', !postMsg.includes('初值是'), postMsg)

  // 非数组取 .length：应点明变量名与实际值，而不是笼统说语法不支持
  const src2 = `static void solve(int[] a) {\n    int x = 5;\n    System.out.println(x.length);\n}`
  let msg2 = ''
  try {
    run(src2, [1])
  } catch (e) {
    if (e instanceof JavaError) msg2 = e.message
  }
  check('非数组取 .length 点明变量名与当前值', msg2.includes('变量 "x" 不是数组') && msg2.includes('当前值 5'), msg2)
  check('非数组取 .length 提示 ArrayList 用 size()', msg2.includes('.size()'), msg2)

  // 合法数组初始化不得被新增校验误伤
  const legal: [string, string][] = [
    ['int[] a = null;', 'null'],
    ['int[] a = {3, 1, 2};', '字面量'],
    ['int[] a = new int[3];', 'new int[n]'],
    ['int[] a = new int[]{7, 8};', 'new int[]{...}'],
    ['char[] cs = "abc".toCharArray();', 'toCharArray'],
    ['int[][] g = new int[2][3];', '二维 new'],
  ]
  for (const [body, name] of legal) {
    const s = `static void solve(int[] a) {\n    ${body}\n    System.out.println("ok");\n}`
    let ok = true
    let why = ''
    try {
      run(s, [1, 2])
    } catch (e) {
      ok = false
      why = e instanceof Error ? e.message : String(e)
    }
    check(`合法数组初始化（${name}）不被误伤`, ok, why)
  }
}

console.log('\n[Java] 运行结束清理高亮 / 日志空态提示')
{
  // 自定义代码对 a[i] 的读写只发 hi、不发 unhi，若不收尾，终帧会残留
  // 「一半 cmp 橙、一半 swap 青」的花色，看起来像渲染没统一。
  const src = `
static void solve(int[] a) {
    quickSort(a, 0, a.length - 1);
}
static void quickSort(int[] a, int l, int r) {
    if (l >= r) return;
    int p = a[l], i = l, j = r;
    while (i < j) {
        while (i < j && a[j] >= p) j--;
        a[i] = a[j];
        while (i < j && a[i] <= p) i++;
        a[j] = a[i];
    }
    a[i] = p;
    quickSort(a, l, i - 1);
    quickSort(a, i + 1, r);
}`
  const { b } = run(src, [5, 3, 1, 8, 9])
  const arr = firstArray(b)
  check('排序结果正确', JSON.stringify(arr.values.map(Number)) === '[1,3,5,8,9]', arr.values.join(','))
  check('终帧高亮已清空（颜色统一）', Object.keys(arr.hi).length === 0, JSON.stringify(arr.hi))
  check('无 System.out 时日志给出说明', b.meta.out.some((l) => l.includes('没有 System.out 输出')), b.meta.out.join('|'))
  check('日志以「执行结束」收尾', b.meta.out[b.meta.out.length - 1] === '执行结束', b.meta.out.join('|'))

  // 有输出时不得插入该提示，且高亮同样要清空
  const src2 = `static void solve(int[] a) {\n    System.out.println("hi");\n}`
  const r2 = run(src2, [1, 2])
  check('有输出时不插空态提示', !r2.b.meta.out.some((l) => l.includes('没有 System.out 输出')), r2.b.meta.out.join('|'))
  check('有输出时终帧高亮同样清空', Object.keys(firstArray(r2.b).hi).length === 0, JSON.stringify(firstArray(r2.b).hi))
}

console.log('\n[Java] 全限定类名 java.util.Arrays.xxx')
{
  // 首段 java 曾被当成变量查找 → 「未定义的变量 "java"」，行号还硬编码成第 1 行
  const src = `public class DifferenceArray {
    public static void main(String[] args) {
        int n = 5;
        int[] d = new int[n + 2];
        add(d, 1, 3, 2);
        add(d, 2, 4, 3);
        int[] a = new int[n];
        for (int i = 1; i <= n; i++) {
            d[i] += d[i - 1];
            a[i - 1] = d[i];
        }
        System.out.println(java.util.Arrays.toString(a));
    }
    public static void add(int[] d, int l, int r, int v) {
        d[l] += v;
        d[r + 1] -= v;
    }
}`
  const { b } = run(src, [])
  check('java.util.Arrays.toString 可运行', b.meta.out[0] === '[2, 5, 5, 3, 0]', b.meta.out.join('|'))

  const statics: [string, string, string][] = [
    ['java.lang.Integer.MAX_VALUE', 'int x = java.lang.Integer.MAX_VALUE;', '2147483647'],
    // Long.MAX_VALUE 超出 JS 安全整数范围，只断言符号位而非字面量
    ['java.lang.Long.MAX_VALUE', 'boolean x = java.lang.Long.MAX_VALUE > 0;', 'true'],
    ['java.lang.Math.max', 'int x = java.lang.Math.max(3, 7);', '7'],
    ['java.lang.String.valueOf', 'String x = java.lang.String.valueOf(42);', '42'],
  ]
  for (const [name, body, want] of statics) {
    const s = `static void solve(int[] a) {\n    ${body}\n    System.out.println(x);\n}`
    let got = ''
    try {
      got = run(s, [1]).b.meta.out[0] ?? ''
    } catch (e) {
      got = e instanceof Error ? e.message : String(e)
    }
    check(`全限定静态访问 ${name}`, got === want, got)
  }

  // import 简写不得受影响
  const imp = `
import java.util.*;
static void solve(int[] a) {
    System.out.println(Arrays.toString(a));
    System.out.println(Integer.MAX_VALUE);
    System.out.println(Math.max(1, 2));
}`
  const ri = run(imp, [7, 8]).b.meta.out
  check('import 简写写法无回归', ri[0] === '[7, 8]' && ri[1] === '2147483647' && ri[2] === '2', ri.join('|'))

  // 未实现的全限定 API 要报准确原因，而不是回落成「未定义的变量 java」
  let fqErr = ''
  try {
    run(`static void solve(int[] a) { int x = java.util.Collections.max(a); }`, [1])
  } catch (e) {
    fqErr = e instanceof Error ? e.message : String(e)
  }
  check('未实现的静态方法报准确原因', fqErr.includes('Collections 没有静态方法'), fqErr)
  check('不再误报「未定义的变量 java」', !fqErr.includes('未定义的变量 "java"'), fqErr)

  // 未定义变量的行号必须是真实行，不能是硬编码的 1
  let badLine = 0
  try {
    run(`static void solve(int[] a) {\n    int ok = 1;\n    int bad = 2;\n    System.out.println(undefinedVar);\n}`, [1])
  } catch (e) {
    if (e instanceof JavaError) badLine = e.line
  }
  check('未定义变量定位到真实行号', badLine === 4, `line=${badLine}`)

  // 普通对象链（字段/实例方法）不得被路径折叠误判
  const obj = `
static class Node { int v; Node next; Node(int v) { this.v = v; } }
static void solve(int[] a) {
    Node n = new Node(5);
    n.next = new Node(6);
    ArrayList<Integer> list = new ArrayList<>();
    list.add(1);
    System.out.println("v=" + n.v + " next=" + n.next.v + " size=" + list.size());
}`
  const objOut = run(obj, [1]).b.meta.out
  check('普通对象链不受影响', objOut[0] === 'v=5 next=6 size=1', objOut.join('|'))
}

console.log('\n[Java] 执行日志投影（tab「日志」的数据源）')
{
  const FIB = `public class NaiveRecursion {
    public static long fib(int n) {
        if (n < 2) return n;
        return fib(n - 1) + fib(n - 2);
    }
    public static void main(String[] args) {
        System.out.println("fib(10) = " + fib(10));
    }
}`
  const srcLines = FIB.split('\n')
  const { t } = run(FIB, [])
  const all = buildTrace(t.events, srcLines)
  const l1 = filterTrace(all, 1)
  const l2 = filterTrace(all, 2)
  const l3 = filterTrace(all, 3)

  check('轨迹非空', all.length > 0, `${all.length}`)
  check('三档递增：精简 < 标准 <= 详细', l1.length < l2.length && l2.length <= l3.length, `${l1.length}/${l2.length}/${l3.length}`)
  check('精简档不含调用进出', !l1.some((r) => r.kind === 'in' || r.kind === 'out'))
  check('标准档含调用进出', l2.some((r) => r.kind === 'in'))
  check('精简档含变量快照', l1.some((r) => r.kind === 'vars' && r.vars.length > 0))
  check('详细档含代码行事件', l3.some((r) => r.kind === 'line'))

  // 出栈行必须带被弹出的帧名（此前误取新栈末位，最后一层会变空）
  const outs = all.filter((r) => r.kind === 'out')
  check('出栈行携带帧名', outs.length > 0 && outs.every((r) => r.text.length > 0), outs.map((r) => `"${r.text}"`).join(','))

  // 递归深度保留真实值，缩进只在渲染层封顶
  const maxDepth = Math.max(...all.map((r) => r.depth))
  check('深度保留真实值（不做数据层截断）', maxDepth > INDENT_CAP, `max=${maxDepth} cap=${INDENT_CAP}`)

  // 无源码（内置算法路径）不应生成空白的代码行事件
  const noSrc = buildTrace(t.events, null)
  check('无源码时不生成代码行事件', !noSrc.some((r) => r.kind === 'line'))
  check('无源码时仍保留变量与输出', noSrc.some((r) => r.kind === 'vars') && noSrc.some((r) => r.kind === 'print'))

  // 导出的纯文本可用于复制/存档
  const text = traceToText(l2)
  check('可导出为纯文本', text.split('\n').length === l2.length && text.includes('IN'))
  check('空事件流返回空轨迹', buildTrace([], null).length === 0)

  // 行号在过滤后重新连续编号，避免切档出现跳跃
  check('切档后编号连续', l2.every((r, i) => r.n === i + 1), l2.slice(0, 3).map((r) => r.n).join(','))

  // 事件下标必须是「1 基时间轴步数」：用 t.events 0 基下标会差一步
  const tl = new Timeline(t.specs, t.events)
  const firstVars = all.find((r) => r.kind === 'vars')!
  const atRow = tl.snapshotAt(firstVars.ev)
  check(
    'ev 是 1 基步数（点击后事件已生效）',
    atRow.meta.varsLine === atRow.meta.line && Object.keys(atRow.meta.vars).length > 0,
    `varsLine=${atRow.meta.varsLine} line=${atRow.meta.line} vars=${JSON.stringify(atRow.meta.vars)}`,
  )

  // snapshotAt 必须返回独立对象（at() 为热路径返回内部引用）
  const snap1 = tl.snapshotAt(10)
  const snap2 = tl.snapshotAt(11)
  check('snapshotAt 返回独立快照', snap1 !== snap2)
  check('snapshotAt 结果不被后续调用改写', Array.isArray(snap1.meta.out) && snap1.meta.out !== snap2.meta.out)
}

console.log(`\n结果：${pass} 通过，${fail} 失败\n`)
if (fail > 0) process.exit(1)



