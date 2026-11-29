import type { AlgoDef } from './types'
import { runJava } from '../java/interp'

export const SAMPLE_JAVA = `// 入口方法：一个 int[] 参数，数据从左侧「输入」面板注入
static void solve(int[] a) {
    quickSort(a, 0, a.length - 1);
    System.out.println("排序完成：" + Arrays.toString(a));
}

static void quickSort(int[] a, int lo, int hi) {
    if (lo >= hi) return;
    int p = partition(a, lo, hi);
    quickSort(a, lo, p - 1);
    quickSort(a, p + 1, hi);
}

static int partition(int[] a, int lo, int hi) {
    int pivot = a[hi];
    int i = lo;
    for (int j = lo; j < hi; j++) {
        if (a[j] < pivot) {
            int t = a[i];
            a[i] = a[j];
            a[j] = t;
            i++;
        }
    }
    int t = a[i];
    a[i] = a[hi];
    a[hi] = t;
    return i;
}`

export function makeCustomDef(src: string): AlgoDef {
  const lines = src.replace(/\r\n/g, '\n').split('\n')
  return {
    id: 'custom',
    name: '我的 Java 代码',
    cat: 'custom',
    blurb: '贴入你写的 Java 方法，自动生成动画。入口写 static void solve(int[] a)。',
    code: lines,
    complexity: { time: '取决于你的代码', space: '—' },
    input: 'array',
    notes: [
      {
        title: '入口方法怎么写',
        body:
          '三种贴法都可以：① 完整程序（import / class 包裹 / 自定义类 / main）；② 只写方法（solve(int[] a) 或任意首参为数组的方法，其余参数自动填默认值）；③ 只贴方法体语句（for / while / Arrays.fill(...) 等裸语句自动包成入口，变量 a 是输入数组）。',
        exam: '例：static void solve(int[] a) { ... } 或 public static void main(String[] args) { ... }',
      },
      {
        title: '支持哪些语法',
        body:
          '基本类型（含 Long/Double.MAX_VALUE）、一维/二维数组（字面量与 new int[]{...} 都生成矩阵视图）、ArrayList / Deque / Queue / Stack / PriorityQueue（含 (a,b)->lambda、Comparator.comparingInt/reverseOrder 与 list.sort）、HashMap / TreeMap / LinkedHashMap / HashSet / TreeSet（put/get/getOrDefault/containsKey/keySet/values/entrySet）、嵌套泛型 List<List<Integer>>、StringBuilder、Scanner / BufferedReader / InputStreamReader / StringTokenizer / PrintWriter（nextInt/nextLong/nextDouble/next/nextLine/readLine/hasNext*）、内置 DSU 并查集兜底类、switch（int/char/String）、try-with-resources / try/catch/finally + throw、匿名类、可变参数 int...、instanceof、标签 break/continue、enum、Character/Math/String.format/split/join、System.out.println/printf，以及自定义类：字段（含 static final 常量）、构造器、实例方法、this、implements Comparable + 你写的 compareTo。',
      },
      {
        title: '不支持哪些',
        body:
          '泛型通配符与自定义泛型类、lambda 用作比较器之外的函数值、方法引用 ::、Stream API、多线程、文件/网络 IO、继承与 super、接口 default 方法、String 正则方法（split 的分隔符按字面量处理）。遇到不支持的语法会给出具体行号。',
      },
      {
        title: '动画从哪来',
        body:
          '解释器在每条语句执行、每次数组读写处自动埋点：数组越界、比较次数、写入位置都会实时高亮，所以不需要你手写任何可视化代码。类里的数组字段（如并查集的 parent）同样生成视图。',
      },
    ],
    run(t, input) {
      const stdin = typeof input.custom?.stdin === 'string' ? input.custom.stdin : undefined
      runJava(src, input.arr, t, stdin)
    },
  }
}


/* ------------------------------ 多场景模板库 ------------------------------ */

/** 0-1 背包：二维 dp 自动生成矩阵视图 */
const TPL_KNAPSACK = `// 0-1 背包：二维 dp 表自动生成矩阵视图，逐格填充看得见
static void solve(int[] a) {
    int n = Math.min(a.length, 4);
    int W = 10;
    int[] w = new int[n];
    int[] v = new int[n];
    for (int i = 0; i < n; i++) {
        w[i] = Math.abs(a[i]) % 4 + 1;
        v[i] = Math.abs(a[i]) % 9 + 1;
    }
    int[][] dp = new int[n + 1][W + 1];
    for (int i = 1; i <= n; i++) {
        for (int j = 0; j <= W; j++) {
            dp[i][j] = dp[i - 1][j];
            if (j >= w[i - 1]) {
                int cand = dp[i - 1][j - w[i - 1]] + v[i - 1];
                if (cand > dp[i][j]) dp[i][j] = cand;
            }
        }
    }
    System.out.println("最大价值 = " + dp[n][W]);
}`

/** 并查集：自定义类的 parent 数组字段自动成像 */
const TPL_UNIONFIND = `// 并查集：自定义类的数组字段（parent / rank）同样自动生成视图
class UnionFind {
    int[] parent;
    int[] rank;
    UnionFind(int n) {
        parent = new int[n];
        rank = new int[n];
        for (int i = 0; i < n; i++) parent[i] = i;
    }
    int find(int x) {
        if (parent[x] != x) parent[x] = find(parent[x]);
        return parent[x];
    }
    boolean union(int a, int b) {
        int ra = find(a);
        int rb = find(b);
        if (ra == rb) return false;
        if (rank[ra] < rank[rb]) {
            int t = ra;
            ra = rb;
            rb = t;
        }
        parent[rb] = ra;
        if (rank[ra] == rank[rb]) rank[ra]++;
        return true;
    }
}

static void solve(int[] a) {
    UnionFind uf = new UnionFind(8);
    for (int i = 0; i + 1 < a.length; i++) {
        uf.union(Math.abs(a[i]) % 8, Math.abs(a[i + 1]) % 8);
    }
    System.out.println("0 与 7 同集合？" + (uf.find(0) == uf.find(7)));
}`

/** 单调栈：栈状态 + 答案数组双视图 */
const TPL_MONOSTACK = `// 单调栈：求每个元素的「下一个更大元素」
static void solve(int[] a) {
    int n = a.length;
    int[] ans = new int[n];
    Deque<Integer> st = new ArrayDeque<>();
    for (int i = 0; i < n; i++) {
        while (!st.isEmpty() && a[st.peek()] < a[i]) {
            int j = st.pop();
            ans[j] = a[i];
        }
        st.push(i);
    }
    while (!st.isEmpty()) {
        ans[st.pop()] = -1;
    }
    System.out.println("下一个更大元素：" + Arrays.toString(ans));
}`

/** 二分查找：先排序再二分，lo/hi/mid 逐帧收缩 */
const TPL_BINARY = `// 二分查找：先排序，再二分找中位数
static void solve(int[] a) {
    Arrays.sort(a);
    int target = a[a.length / 2];
    int lo = 0;
    int hi = a.length - 1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == target) {
            System.out.println("找到 " + target + "，下标 " + mid);
            return;
        }
        if (a[mid] < target) lo = mid + 1;
        else hi = mid - 1;
    }
    System.out.println("未找到 " + target);
}`

/** 链表反转：ListNode 结构自动长成链表视图（val + next 启发式识别） */
const TPL_LINKED = `// 链表反转：class 里有 val + next 字段时，链表视图会自动出现
class ListNode {
    int val;
    ListNode next;
    ListNode(int v) {
        val = v;
    }
}

static void solve(int[] a) {
    ListNode head = null;
    for (int i = 0; i < a.length && i < 6; i++) {
        ListNode n = new ListNode(a[i]);
        n.next = head;
        head = n;
    }
    ListNode prev = null;
    ListNode cur = head;
    while (cur != null) {
        ListNode nxt = cur.next;
        cur.next = prev;
        prev = cur;
        cur = nxt;
    }
    head = prev;
    System.out.println("反转完成，新头结点 = " + head.val);
}`

/** 二叉树遍历：TreeNode 结构自动长成树视图（val + left/right 启发式识别） */
const TPL_TREE = `// 二叉排序树：class 里有 val + left/right 字段时，树视图会自动出现
class TreeNode {
    int val;
    TreeNode left;
    TreeNode right;
    TreeNode(int v) {
        val = v;
    }
}

static TreeNode insert(TreeNode r, int v) {
    if (r == null) return new TreeNode(v);
    if (v < r.val) r.left = insert(r.left, v);
    else r.right = insert(r.right, v);
    return r;
}

static void inorder(TreeNode r, StringBuilder sb) {
    if (r == null) return;
    inorder(r.left, sb);
    sb.append(r.val).append(" ");
    inorder(r.right, sb);
}

static void solve(int[] a) {
    TreeNode root = null;
    for (int i = 0; i < a.length && i < 7; i++) {
        root = insert(root, a[i]);
    }
    StringBuilder sb = new StringBuilder();
    inorder(root, sb);
    System.out.println("中序（必递增）：" + sb.toString());
}`

/** 图边集遍历：Edge 类（u/v/w）在无矩阵视图时自动长成图视图 */
const TPL_GRAPH = `// 图结构自动成像：class 里含 u/v（或 from/to）字段且建出边集，自动生成拓扑图
class Edge {
    int u, v, w;
    Edge(int u, int v, int w) { this.u = u; this.v = v; this.w = w; }
}

public static void main(String[] args) {
    List<Edge> edges = new ArrayList<>();
    edges.add(new Edge(0, 1, 2));
    edges.add(new Edge(0, 2, 5));
    edges.add(new Edge(1, 2, 1));
    edges.add(new Edge(1, 3, 4));
    edges.add(new Edge(2, 3, 2));
    int[] dist = new int[4];
    Arrays.fill(dist, 999);
    dist[0] = 0;
    for (int i = 0; i < 3; i++) {
        for (Edge e : edges) {
            if (dist[e.u] + e.w < dist[e.v]) {
                dist[e.v] = dist[e.u] + e.w;
            }
        }
    }
    System.out.println("最短路 dist = " + Arrays.toString(dist));
}`

export interface JavaTemplate {
  id: string
  name: string
  code: string
}

/** 「源码」面板的模板下拉：每个模板演示一类解释器能力 */
export const JAVA_TEMPLATES: JavaTemplate[] = [
  { id: 'quick', name: '快速排序（一维数组）', code: SAMPLE_JAVA },
  { id: 'knapsack', name: '0-1 背包（二维 dp 矩阵）', code: TPL_KNAPSACK },
  { id: 'uf', name: '并查集（自定义类 + 字段数组）', code: TPL_UNIONFIND },
  { id: 'monostack', name: '单调栈（下一个更大元素）', code: TPL_MONOSTACK },
  { id: 'binary', name: '二分查找', code: TPL_BINARY },
  { id: 'linked', name: '链表反转（自动成像）', code: TPL_LINKED },
  { id: 'tree', name: '二叉树遍历（自动成像）', code: TPL_TREE },
  { id: 'graph', name: '图边集最短路（Edge 自动成像）', code: TPL_GRAPH },
]
