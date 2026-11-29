/**
 * Java 语法覆盖自测语料库
 * 目标：覆盖检查不靠用户喂代码——这里批量喂。每个用例对应一个刷题常见语法点。
 * 跑法：npx esbuild scripts/syntax.test.ts --bundle --platform=node --format=esm --outfile=.tmp/s.mjs && node .tmp/s.mjs
 */
import { Tracer } from '../src/core/tracer'
import { runJava } from '../src/java/interp'
import { JavaError } from '../src/java/parse'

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

/** 运行片段并收集 System.out 输出 */
function runOut(src: string, input: number[] = [1, 2, 3], stdinText?: string): { lines: string[]; err?: string; line?: number } {
  const t = new Tracer()
  try {
    runJava(src, input, t, stdinText)
    return {
      lines: t.events
        .filter((x) => x.k === 'out')
        .map((x) => (x as { text: string }).text)
        .filter((x) => x !== '执行结束'),
    }
  } catch (e) {
    return { lines: [], err: e instanceof Error ? e.message : String(e), line: (e as JavaError).line }
  }
}

const H = `
import java.util.*;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
`

console.log('\n[语法] Map 家族')
{
  const r = runOut(H + `
public static void main(String[] args) {
    Map<String, Integer> m = new HashMap<>();
    m.put("a", 1); m.put("b", 2);
    System.out.println(m.get("a") + m.get("b"));
    System.out.println(m.getOrDefault("c", 9));
    System.out.println(m.containsKey("a") + "" + m.containsValue(9));
    System.out.println(m.size());
    m.remove("a");
    System.out.println(m.size() + " " + m.get("a"));
}`)
  check('HashMap put/get/getOrDefault/contains/remove', r.lines.join('|') === '3|9|truefalse|2|1 null', r.lines.join('|') + (r.err ?? ''))
}
{
  const r = runOut(H + `
public static void main(String[] args) {
    TreeMap<Integer, String> t = new TreeMap<>();
    t.put(3, "c"); t.put(1, "a"); t.put(2, "b");
    List<Integer> ks = new ArrayList<>(t.keySet());
    System.out.println(ks);
    System.out.println(t.firstKey() + " " + t.lastKey());
}`)
  check('TreeMap 键升序 + firstKey/lastKey', r.lines.join('|') === '[1, 2, 3]|1 3', r.lines.join('|') + (r.err ?? ''))
}
{
  const r = runOut(H + `
public static void main(String[] args) {
    Map<String, Integer> m = new HashMap<>();
    m.put("x", 10); m.put("y", 20);
    int sum = 0;
    for (Map.Entry<String, Integer> e : m.entrySet()) {
        sum += e.getValue();
    }
    for (String k : m.keySet()) sum += k.length();
    System.out.println("sum=" + sum);
}`)
  // 10+20 + 键长 1+1 = 32
  check('entrySet/keySet 迭代', r.lines.join('|') === 'sum=32', r.lines.join('|') + (r.err ?? ''))
}

console.log('\n[语法] Set 家族')
{
  const r = runOut(H + `
public static void main(String[] args) {
    HashSet<Integer> s = new HashSet<>();
    System.out.println(s.add(1) + "" + s.add(1) + "" + s.contains(1));
    TreeSet<Integer> t = new TreeSet<>();
    t.add(5); t.add(1); t.add(3);
    System.out.println(new ArrayList<>(t));
}`)
  check('HashSet 去重 + TreeSet 有序', r.lines.join('|') === 'truefalsetrue|[1, 3, 5]', r.lines.join('|') + (r.err ?? ''))
}

console.log('\n[语法] switch')
{
  const r = runOut(`
public static void main(String[] args) {
    int x = 2;
    switch (x) {
        case 1: System.out.println("one"); break;
        case 2:
        case 3: System.out.println("two-or-three"); // 贯穿
        case 4: System.out.println("fall"); break;
        default: System.out.println("other");
    }
    String s = "b";
    switch (s) {
        case "a": System.out.println("A"); break;
        case "b": System.out.println("B"); break;
    }
    char c = 'k';
    switch (c) {
        case 'k': System.out.println("K"); break;
    }
}`)
  const j = r.lines.join('|')
  check('switch int/贯穿/String/char', j === 'two-or-three|fall|B|K', j + (r.err ?? ''))
}

console.log('\n[语法] try / catch / finally / throw')
{
  const r = runOut(`
public static void main(String[] args) {
    try {
        int[] a = new int[3];
        a[5] = 1;
        System.out.println("不会到这");
    } catch (Exception e) {
        System.out.println("捕获: " + e.getMessage().substring(0, 2));
    } finally {
        System.out.println("finally 执行");
    }
    try {
        throw new RuntimeException("自定义错误");
    } catch (Exception e) {
        System.out.println(e.getMessage());
    }
}`)
  const j = r.lines.join('|')
  check('try/catch 越界 + finally + throw 自定义', j === '捕获: 数组|finally 执行|自定义错误', j + (r.err ?? ''))
}

console.log('\n[语法] 匿名类 Comparator')
{
  const r = runOut(H + `
public static void main(String[] args) {
    int[][] pts = {{2, 5}, {1, 9}, {3, 1}};
    Arrays.sort(pts, new Comparator<int[]>() {
        public int compare(int[] a, int[] b) { return a[0] - b[0]; }
    });
    System.out.println(pts[0][0] + "," + pts[2][0]);
    PriorityQueue<int[]> pq = new PriorityQueue<>(new Comparator<int[]>() {
        public int compare(int[] a, int[] b) { return b[0] - a[0]; }
    });
    pq.offer(new int[]{3, 0}); pq.offer(new int[]{1, 0}); pq.offer(new int[]{2, 0});
    System.out.println(pq.poll()[0]);
}`)
  const j = r.lines.join('|')
  check('Arrays.sort + PriorityQueue 匿名 Comparator', j === '1,3|3', j + (r.err ?? ''))
}

console.log('\n[语法] 可变参数 / instanceof / 标签')
{
  const r = runOut(`
public static int sum(int... nums) {
    int s = 0;
    for (int x : nums) s += x;
    return s;
}
public static void main(String[] args) {
    System.out.println(sum(1, 2, 3) + " " + sum() + " " + sum(10));
    Object o = "hello";
    System.out.println(o instanceof String);
    outer:
    for (int i = 0; i < 3; i++) {
        for (int j = 0; j < 3; j++) {
            if (i * j == 2) break outer;
        }
    }
    System.out.println("labeled ok");
}`)
  const j = r.lines.join('|')
  check('varargs + instanceof + 标签 break', j === '6 0 10|true|labeled ok', j + (r.err ?? ''))
}

console.log('\n[语法] 枚举')
{
  const r = runOut(`
enum Color { RED, GREEN, BLUE }
public static void main(String[] args) {
    Color c = Color.GREEN;
    switch (c) {
        case RED: System.out.println("红"); break;
        case GREEN: System.out.println("绿"); break;
        case BLUE: System.out.println("蓝"); break;
    }
    System.out.println(c == Color.GREEN);
}`)
  const j = r.lines.join('|')
  check('enum 常量 + switch 匹配', j === '绿|true', j + (r.err ?? ''))
}

console.log('\n[语法] Character / Math / String 扩展')
{
  const r = runOut(`
public static void main(String[] args) {
    char ch = '7';
    System.out.println(Character.isDigit(ch) + "" + Character.getNumericValue(ch));
    System.out.println(Math.floorMod(-7, 3) + " " + Math.floorDiv(-7, 3));
    System.out.println(String.format("%d-%s-%.2f", 42, "x", 3.14159));
    String[] parts = "a,b,c".split(",");
    System.out.println(parts.length + " " + parts[1]);
    System.out.println(String.join("-", "x", "y", "z"));
}`)
  const j = r.lines.join('|')
  check('Character + floorMod/Div + format + split + join', j === 'true7|2 -3|42-x-3.14|3 b|x-y-z', j + (r.err ?? ''))
}

console.log('\n[语法] 之前四轮的能力保持（冒烟抽查）')
{
  const r = runOut(`
List<List<Integer>> g = new ArrayList<>();
g.add(new ArrayList<>(Arrays.asList(1, 2)));
Deque<Integer> st = new ArrayDeque<>();
st.push(1); st.push(2);
System.out.println(g.get(0) + " " + st.poll() + " " + st.peek());
`)
  // ArrayDeque.push = addFirst：push(1);push(2) → [2,1]，poll 出 2，peek 剩 1
  check('嵌套泛型 + Deque 保持', r.lines.join('|') === '[1, 2] 2 1', r.lines.join('|') + (r.err ?? ''))
}

console.log('\n[语法] 位运算复合赋值（回归：曾静默空操作）')
{
  const r = runOut(`
public static void main(String[] args) {
    int m = 0;
    m |= 1 << 2;   // 4
    m ^= 6;        // 2
    m &= 12;       // 0
    m |= 9;        // 9（1001）
    m >>= 1;       // 4
    m <<= 2;       // 16
    System.out.println("m=" + m);
    boolean flag = false;
    flag |= true;
    System.out.println("flag=" + flag);
}`)
  const j = r.lines.join('|')
  check('位运算 |= ^= &= >>= <<= 链式生效', j.includes('m=16'), j)
  check('布尔 |= 生效', j.includes('flag=true'), j)
}

console.log('\n[语法] char 算术与码位（回归：曾 NaN）')
{
  const r = runOut(`
public static void main(String[] args) {
    String s = "cab";
    int[] cnt = new int[26];
    for (int i = 0; i < s.length(); i++) cnt[s.charAt(i) - 'a']++;
    System.out.println("c=" + cnt[2] + " a=" + cnt[0] + " b=" + cnt[1]);
    char c = 'z';
    System.out.println("z-a=" + (c - 'a'));
    System.out.println("parseInt=" + Integer.parseInt("7") + " valueOf=" + Integer.valueOf("7"));
}`)
  const j = r.lines.join('|')
  check('字母下标映射 cnt[c-\'a\'] 正确', j.includes('c=1 a=1 b=1'), j)
  check('char 码位运算 z-a=25', j.includes('z-a=25'), j)
  check('parseInt 与 valueOf 单字符数字串一致（都是 7）', j.includes('parseInt=7 valueOf=7'), j)
}

console.log('\n[语法] Scanner 与 System.in / try-with-resources / Unicode 运算符')
{
  const r1 = runOut(`
import java.util.Scanner;
public class Main {
    static Scanner sc = new Scanner(System.in);
    public static void main(String[] args) {
        int n = sc.nextInt();
        long L = sc.nextLong();
        double d = sc.nextDouble();
        String w = sc.next();
        boolean b = sc.nextBoolean();
        System.out.println(n + "," + L + "," + d + "," + w + "," + b);
        System.out.println("hasMore=" + sc.hasNextInt());
    }
}`, [1], '7 10000000000 2.5 hello true')
  check('static Scanner + nextInt/Long/Double/next/Boolean + hasNextInt', r1.lines.join('|') === '7,10000000000,2.5,hello,true|hasMore=false', r1.lines.join('|') + (r1.err ?? ''))

  const r2 = runOut(`
public class Demo {
    public static void main(String[] args) {
        try (java.util.Scanner sc = new java.util.Scanner("10 20 30\\nsecond line")) {
            int sum = 0;
            while (sc.hasNextInt()) sum += sc.nextInt();
            sc.nextLine();
            String line2 = sc.nextLine();
            System.out.println("sum=" + sum + " line2=" + line2);
        }
        int x = 3;
        if (x ≤ 3 && x ≥ 2 && x ≠ 4) System.out.println("unicode-ok");
    }
}`)
  check('java.util.Scanner + 字符串构造 + try-with-resources + nextLine + Unicode 运算符', r2.lines.join('|') === 'sum=60 line2=second line|unicode-ok', r2.lines.join('|') + (r2.err ?? ''))
}

console.log('\n[语法] 用户 10 张速查表图片全量实测')
{
  // 图 1：Arrays.sort + Integer[] + lambda + Comparator.comparingInt + list.sort + reversed
  const r1 = runOut(`
Arrays.sort(a);
Arrays.sort(a, 1, 5);
Integer[] b = ...;
Arrays.sort(b, (x, y) -> y - x);
Arrays.sort(objs, (o1, o2) -> o1.score - o2.score);
list.sort(Comparator.comparingInt(o -> o.age));
System.out.println("b0=" + b[0] + " objs0=" + objs[0].score + " age0=" + list.get(0).age);
list.sort(Comparator.comparingInt(o -> o.age).reversed());
System.out.println("revAge0=" + list.get(0).age);
`, [9, 5, 2, 7, 1, 8])
  check('图1 Arrays.sort/Comparator.comparingInt/list.sort/reversed', r1.lines.join('|') === 'b0=4 objs0=78 age0=19|revAge0=25', r1.lines.join('|') + (r1.err ?? ''))

  // 图 2：boolean valid(String s) 单 String 参数方法入口
  const r2 = runOut(`
boolean valid(String s) {
    Deque<Character> st = new ArrayDeque<>();
    for (char c : s.toCharArray()) {
        if (c == '(') st.push(')');
        else if (c == '[') st.push(']');
        else if (c == '{') st.push('}');
        else if (st.isEmpty() || st.pop() != c) return false;
    }
    return st.isEmpty();
}`, [1], '({[]})')
  check('图2 valid(String s) 括号匹配', r2.lines.some((l) => l.includes('返回值：true')), r2.lines.join('|') + (r2.err ?? ''))

  // 图 3：单调栈裸片段（Deque 声明在首行）
  const r3 = runOut(`
Deque<Integer> st = new ArrayDeque<>();
int[] ans = new int[n];
for (int i = n - 1; i >= 0; i--) {
    while (!st.isEmpty() && st.peek() <= a[i]) st.pop();
    ans[i] = st.isEmpty() ? -1 : st.peek();
    st.push(a[i]);
}
System.out.println(Arrays.toString(ans));
`, [2, 1, 2, 4, 3])
  check('图3 单调栈裸片段', r3.lines.join('|') === '[4, 2, 4, -1, -1]', r3.lines.join('|') + (r3.err ?? ''))

  // 图 4：Scanner + 内置 DSU 并查集 + StringBuilder
  const r4 = runOut(`
public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(), q = sc.nextInt();
        DSU dsu = new DSU(n);
        StringBuilder sb = new StringBuilder();
        while (q-- > 0) {
            int op = sc.nextInt(), x = sc.nextInt() - 1, y = sc.nextInt() - 1;
            if (op == 1) dsu.union(x, y);
            else if (dsu.same(x, y))
                sb.append("Yes ").append(x + 1).append(" ").append(y + 1).append("\\n");
            else sb.append("No\\n");
        }
        System.out.print(sb);
    }
}`, [1], '4 3  1 1 2  2 1 2  2 1 3')
  check('图4 Scanner + DSU + StringBuilder', r4.lines[0]?.includes('Yes 1 2') && r4.lines[0]?.includes('No'), r4.lines.join('|') + (r4.err ?? ''))

  // 图 5：LIS DP 裸片段（int[] dp 声明在首行）
  const r5 = runOut(`
int[] dp = new int[n];
Arrays.fill(dp, 1);
int ans = 1;
for (int i = 1; i < n; i++) {
    for (int j = 0; j < i; j++)
        if (a[j] < a[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
    ans = Math.max(ans, dp[i]);
}
System.out.println("lis=" + ans);
`, [10, 9, 2, 5, 3, 7, 101, 18])
  check('图5 LIS 裸片段 lis=4', r5.lines.join('|') === 'lis=4', r5.lines.join('|') + (r5.err ?? ''))

  // 图 6：摆动序列裸片段
  const r6 = runOut(`
int up = 1, down = 1;
for (int i = 1; i < n; i++) {
    if (a[i] > a[i-1]) up = down + 1;
    else if (a[i] < a[i-1]) down = up + 1;
}
int ans = Math.max(up, down);
System.out.println("wiggle=" + ans);
`, [1, 7, 4, 9, 2, 5])
  check('图6 摆动序列裸片段 wiggle=6', r6.lines.join('|') === 'wiggle=6', r6.lines.join('|') + (r6.err ?? ''))

  // 图 7：全排列回溯多参数方法
  const r7 = runOut(`
List<List<Integer>> ans = new ArrayList<>();
void dfs(int[] a, Deque<Integer> path, boolean[] used) {
    if (path.size() == a.length) { ans.add(new ArrayList<>(path)); return; }
    for (int i = 0; i < a.length; i++) {
        if (used[i]) continue;
        used[i] = true; path.addLast(a[i]);
        dfs(a, path, used);
        used[i] = false; path.removeLast();
    }
}`, [1, 2, 3, 4, 5, 6])
  check('图7 全排列多参数入口不爆步数上限', !r7.err, r7.err ?? '')

  // 图 8：网格 BFS 裸片段（自动注入 g/m/sx/sy）
  const r8 = runOut(`
int[][] dist = new int[n][m];
for (int[] row : dist) Arrays.fill(row, -1);
Queue<int[]> q = new ArrayDeque<>();
q.offer(new int[]{sx, sy}); dist[sx][sy] = 0;
int[][] dirs = {{1,0},{-1,0},{0,1},{0,-1}};
while (!q.isEmpty()) {
    int[] cur = q.poll();
    for (int[] d : dirs) {
        int x = cur[0] + d[0], y = cur[1] + d[1];
        if (x>=0 && x<n && y>=0 && y<m && g[x][y]==0 && dist[x][y]==-1) {
            dist[x][y] = dist[cur[0]][cur[1]] + 1;
            q.offer(new int[]{x, y});
        }
    }
}
System.out.println("end=" + dist[n - 1][m - 1]);
`, [1, 2, 3])
  check('图8 网格 BFS 裸片段（end=6）', r8.lines.join('|') === 'end=6', r8.lines.join('|') + (r8.err ?? ''))

  // 图 9：堆优化 Dijkstra 裸片段（自动注入 edges）
  const r9 = runOut(`
long[] dist = new long[n];
Arrays.fill(dist, Long.MAX_VALUE);
dist[0] = 0;
PriorityQueue<long[]> pq = new PriorityQueue<>((a, b) -> Long.compare(a[1], b[1]));
pq.offer(new long[]{0, 0});
while (!pq.isEmpty()) {
    long[] cur = pq.poll();
    int u = (int) cur[0];
    if (cur[1] > dist[u]) continue;
    for (int[] e : edges[u]) {
        int v = e[0], w = e[1];
        if (dist[v] > dist[u] + w) {
            dist[v] = dist[u] + w;
            pq.offer(new long[]{v, dist[v]});
        }
    }
}
System.out.println("d3=" + dist[3]);
`, [1, 2, 3])
  check('图9 Dijkstra 裸片段（d3=5）', r9.lines.join('|') === 'd3=5', r9.lines.join('|') + (r9.err ?? ''))

  // 图 10：BufferedReader + InputStreamReader + readLine + split + Integer.parseInt + toCharArray + StringTokenizer
  const r10 = runOut(`
BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
String line = br.readLine();
String[] parts = line.split(" ");
int x = Integer.parseInt(parts[0]);
char[] chars = line.toCharArray();
StringTokenizer st = new StringTokenizer(br.readLine());
int y = Integer.parseInt(st.nextToken());
PrintWriter out = new PrintWriter(System.out);
out.println("x=" + x + " y=" + y + " len=" + chars.length);
`, [1], '42 99\n100')
  check('图10 BufferedReader + InputStreamReader + StringTokenizer + PrintWriter', r10.lines.join('|') === 'x=42 y=100 len=5', r10.lines.join('|') + (r10.err ?? ''))
}

console.log('\n[语法] 二维矩阵入口（transpose）与不规则二维数组')
{
  const transposeSrc = `
public static int[][] transpose(int[][] a) {
    int m = a.length;
    int n = a[0].length;
    int[][] b = new int[n][m];
    for (int i = 0; i < m; i++) {
        for (int j = 0; j < n; j++) {
            b[j][i] = a[i][j];
        }
    }
    return b;
}`
  const rT1 = runOut(transposeSrc, [1, 2, 3, 4, 5, 6])
  check('transpose(int[][] a) 自动折成 2x3 并转置为 3x2', rT1.lines.some((l) => l.includes('[[1, 4], [2, 5], [3, 6]]')), rT1.lines.join('|') + (rT1.err ?? ''))

  const rT2 = runOut(transposeSrc, [1], '1 2 3\n4 5 6')
  check('transpose(int[][] a) 多行 stdin 矩阵转置', rT2.lines.some((l) => l.includes('[[1, 4], [2, 5], [3, 6]]')), rT2.lines.join('|') + (rT2.err ?? ''))

  const rJagged = runOut(`
public static void main(String[] args) {
    int[][] g = new int[3][];
    g[0] = new int[]{1, 2};
    g[1] = new int[]{3, 4, 5};
    System.out.println(g.length + "," + g[1].length + "," + (g[2] == null));
}`)
  check('new int[3][] 尾部空维度不规则数组', rJagged.lines.join('|') === '3,3,true', rJagged.lines.join('|') + (rJagged.err ?? ''))
}

console.log(`\n========== 语法覆盖：${pass} 通过，${fail} 失败 ==========`)
if (fail > 0) process.exit(1)

