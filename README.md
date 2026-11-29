# AlgoLab · 算法动态可视化

面向**考研 408 + 算法竞赛备赛**的纯前端算法可视化沙盘。零后端、断网可用、单文件分发。

## 在线使用

| 方式 | 入口 | 说明 |
| --- | --- | --- |
| 在线版 | <https://musan87.github.io/algo-lab/> | 打开即用，无需安装 |
| 离线版 | `dist/index.html` | 单文件（约 700 KB），双击即开，断网可用 |
| 源码 | <https://github.com/musan87/algo-lab> | MIT 许可 |

> 在线版与本地版使用不同的 origin，`localStorage` 相互隔离：主题、上次算法、代码收藏不会互通。
> `github.io` 在国内可能访问不稳定，此时请改用离线单文件。

## 快速开始

```bash
npm install
npm run dev      # http://127.0.0.1:3200
npm run build    # 产出 dist/index.html（单文件，双击即开）
```

`dist/index.html` 把 JS/CSS 全部内联，可以直接拷走、丢 U 盘、放手机上打开。

## 用起来

| 操作 | 快捷键 |
| --- | --- |
| 播放 / 暂停 | `空格` |
| 单步前进 / 后退 | `→` / `←` |
| 快进 / 快退（大跳） | `Shift + →` / `Shift + ←` |
| 按行单步（跳到下一行代码） | `Shift + ↓` |
| 回到开头 / 跳到结尾 | `Home` / `End` |

- **代码面板（真调试器）**：当前执行行高亮；点击任意行跳到该行的**下一次执行**（循环/递归里到底后回绕到首次执行，不再一点击就退回第 1 圈）；行号左侧小圆点打**断点**，播放到断点自动暂停；控制栏「按行单步」（`Shift + ↓`）一步对齐源码一行（顺带消费紧随的变量事件，等价 IDE 的 F10）；**变量快照悬挂子行**——当前行下方 `↳` 显示该行引用的变量值，值变化的变量橙色加亮。
- **统计面板**：比较 / 交换 / 写入等**全量动态计数**，与理论量级同图对照；另有**执行足迹**（触达行覆盖度）、**代码热度 TOP5**（最热代码行排行）、**操作分布直方图**（主操作按进度 12 段分布）、**输入摘要**（元素数 / 重复值 / 相邻逆序对 + 自动洞察）。
- **考点面板**：每个算法标注 408 命题点与常见坑。
- **输入面板**：随机 / 已有序 / 逆序 / 近乎有序 / 大量重复 / 自定义数组，固定种子可复现同一组数据；**每个算法都有专属输入区**——数组类用规模+自定义数组，图类按边表 `u v w` 输入（二部图自动左右双列、DAG 自动拓扑分层），字符串类输入真实文本/模式串，树类用层序 `A B C D # E F` 建树，背包/区间/矩阵各有表格格式，并查集与队列用指令流（`u v` / `? u v` / `+x` / `-`）。
- **并排对比**：2~4 个算法分屏、按进度百分比对齐；**每栏可单独换数据模式**——固定同一个算法、左「随机」右「已有序」，408 的最好/最坏情况一眼见高下；主操作次数最少的一栏自动挂「最少 …」角标。
- **步骤解说条**：可视化区顶部实时显示当前步骤的讲解文字（长文本自动换行）。
- **场景悬浮看板**：顶部「场景 · …」chip 鼠标移入弹出完整场景描述，移出自动收回。
- **播放速度**：0.05× ~ 16× 九档（0.05× ≈ 每秒 3 个事件，逐事件精读）。
- **分享当前画面**：顶栏「复制链接」把 `algo / step / mode / n / seed / spec / src` 全编码进 URL——调出一个反例（如自定义图 + 停在某步）一键发给同学复现。
- **课堂提问开关**：控制栏「提问 开/关」——开着时播到考点弹题并暂停（刷题自测），关掉即沉浸看动画。

深链参数（顶栏「复制链接」会自动拼好）：`?algo=quick&step=120&mode=random&n=24&seed=7&spec=<专属输入>`，另有 `&compare=1`、`&theme=light`、`&src=<Java 源码>`。

## 写自己的 Java 代码

侧栏「我的代码」→「源码」标签，粘贴代码后点「运行」。支持**两种写法**：

**① 完整程序（推荐）**——直接贴你平时刷题的代码，数据写在 `main` 里：

```java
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
        public UnionFind(int n) { parent = new int[n]; for (int i = 0; i < n; i++) parent[i] = i; }
        public int find(int x) { if (parent[x] != x) parent[x] = find(parent[x]); return parent[x]; }
        public boolean union(int x, int y) { /* ... */ return true; }
    }
    public static void main(String[] args) {
        int[][] graph = { {0,2,3,Integer.MAX_VALUE}, {2,0,1,4}, {3,1,0,5}, {Integer.MAX_VALUE,4,5,0} };
        kruskal(graph);
    }
    // ...
}
```

**② 简写**——只写 `static void solve(int[] a)`，输入数组从「输入」面板注入：

```java
static void solve(int[] a) {
    quickSort(a, 0, a.length - 1);
    System.out.println("完成：" + Arrays.toString(a));
}
```

**支持**：`int/long/double/boolean/char/String`（含 `Long.MAX_VALUE`）、一维/二维数组（字面量与 `new int[]{...}` 都生成矩阵视图）、`ArrayList` / `Deque` / `Queue` / `Stack` / `PriorityQueue`（含 `(a, b) -> lambda` 与**匿名 Comparator**）、**`HashMap` / `TreeMap` / `LinkedHashMap` / `HashSet` / `TreeSet`**（`put/get/getOrDefault/containsKey/keySet/values/entrySet`）、嵌套泛型 `List<List<Integer>>`、`StringBuilder`、**`switch`**（int/char/String）、**`try/catch/finally` + `throw`**（越界等运行时错误同样可捕获）、**匿名类**、**可变参数 `int...`**、**`instanceof`**、**标签 `break/continue`**、**`enum`**、`Character` / `Math.floorMod` / `String.format` / `split` / `join`、`Math`/`Arrays`/`Integer`/`Long`/`Collections` 常用方法、**自定义类**（字段 / 构造器 / 实例方法 / `this` / `implements Comparable` + 你自己的 `compareTo`）、静态常量（类内与顶层皆可）、**标准输入输出**（`Scanner` 的 `nextInt` / `nextLong` / `nextDouble` / `next` / `nextLine` / `hasNext*`，可读 `System.in` 或字符串；`BufferedReader` + `InputStreamReader` + `StringTokenizer`；`PrintWriter` / `BufferedWriter`，含 `try-with-resources`）、`main` 入口。

**三种贴法**：① 完整程序；② 只写方法（首参为数组即可，其余参数自动填默认值——`dfs(a, path, used)` 直接跑）；③ 只贴方法体裸语句（自动包成入口方法，变量 `a` 是输入数组）。

**不支持**（会明确报错到行号）：泛型通配符与自定义泛型类、lambda 用作比较器之外的函数值、方法引用 `::`、Stream API、多线程、文件 IO（`File` / `FileReader` / `FileWriter`）、继承与 `super`、接口 default 方法、`String` 正则方法。`scripts/syntax.test.ts` 是语法覆盖自测语料库——每个语法点一条断言，改解释器后跑一遍就知道有没有退化。

> **易踩坑**：`Scanner.nextInt()` 每次只消费一个整数，`int[] a = sc.nextInt();` 并不等于「读入整个数组」。读数组请先读长度再循环赋值：`int n = sc.nextInt(); int[] a = new int[n]; for (int i = 0; i < n; i++) a[i] = sc.nextInt();`；也可以直接写 `solve(int[] a)` 由输入面板注入。这类写法会在**声明行**直接报「类型不匹配」并附上上述修复代码，而不是延后到 `a.length` 处报「不支持的成员访问」。


**模板库**：源码面板「载入模板…」内置 7 个典型模板——快速排序、0-1 背包（二维 dp 矩阵自动成像）、并查集（自定义类字段数组成像）、单调栈、二分查找、链表反转、二叉树遍历，一眼看到解释器能跑多复杂的东西。

动画不需要你写：解释器在每条语句、每次数组读写处自动埋点。类里的数组字段（如并查集 `parent`）同样生成视图，路径压缩全程可见；**自定义引用结构也会自动成像**——类字段含 `val + next` 自动生成链表视图，含 `val + left/right` 自动生成二叉树视图，手写链表反转、二叉树递归时结构随代码逐帧生长（模板库里就有这两个例子）。数组越界、死循环（步数上限 25 万）都会被拦截并提示行号；报错前已执行的语句动画完整保留，可回放"错之前发生了什么"。

深链：`?src=<encodeURIComponent(Java 源码)>` 直接带代码打开并运行，动画可分享。

## 组件化与嵌入封装（iframe / React / 无头 SDK）

1. **极简嵌入模式（`?embed=1`）**：
   - 在任意分享链接后加上 `&embed=1`（或 `&minimal=1`），页面将隐藏左侧算法目录并切换为紧凑顶栏，支持一键「收起/展开面板」全宽演示动画。
   - 顶栏「复制 iframe 嵌入代码」（`</>` 图标）可直接生成带当前算法、步数、主题与自定义输入/源码的 `<iframe>` 标签，粘贴到 Obsidian / Notion / VitePress 博客或教学课件中即可使用。
2. **React 播放器组件（`src/ui/AlgoPlayer.tsx`）**：
   - `<AlgoPlayer />` 为受控播放器组件，支持 `globalHotkeys={false}` 将快捷键收敛到组件容器，允许多实例共存。
   - `<StandaloneAlgoPlayer initialAlgoId="kmp" embed />` 开箱即用，可一行代码嵌入任意 React 页面。
3. **无头内核 SDK 与插件化注册表（`src/core/index.ts` & `src/algos/index.ts`）**：
   - `src/core/`（`Tracer`、`Timeline` 懒关键帧时间轴、`applyEvent`、`runAlgoTrace`）已完全脱离 React/DOM 依赖，可在 Node、Worker 或测试脚本中独立执行算法录制与步进回放。
   - `registerAlgo(def)` / `getAlgo(id)` / `listAlgos(filter)` 支持按需动态注册或检索算法。

## 当前覆盖（88 个 + 自定义代码）

| 分类 | 数量 | 算法 |
| --- | --- | --- |
| 排序 | 10 | 快速 · 归并 · 堆 · 直接插入 · 希尔 · 冒泡 · 选择 · 计数 · 基数 · **败者树与多路归并** |
| 查找 | 6 | 折半 · 分块 · B 树插入与分裂 · **B 树删除（借/合并）** · 散列表（链地址） · **散列表（开放定址：线性 vs 平方探测）** |
| 线性结构 | 6 | 单链表反转 · 双向链表插删 · 顺序表插删 · 循环队列 · 括号匹配 · 中缀转后缀 |
| 树与堆 | 11 | 前序 · 中序 · 后序 · 层序遍历 · 中序线索二叉树 · BST 增删 · 哈夫曼树 · AVL 旋转 · 并查集 · **LCA（倍增）** · **树链剖分（重链剖分）** |
| 图 | 15 | DFS · BFS · Dijkstra · Bellman-Ford · **SPFA** · 拓扑 · Prim · Kruskal · Floyd · 关键路径 · Dinic · 二分图匹配 · Tarjan · 割点 · **Flood Fill** |
| 字符串 | 6 | KMP · Trie · Z 函数 · 字符串哈希 · **Manacher** · **AC 自动机** |
| 进阶数据结构 | 6 | 单调栈 · 单调队列 · 树状数组 · 线段树 · 线段树 lazy · ST 表 |
| 基础技巧 | 11 | **GCD/LCM** · **扩展欧几里得与模逆元** · **进制转换** · 二分边界 · **二分答案** · 双指针 · **区间调度** · **找零(贪心vsDP)** · 前缀和差分 · 快速幂 · 埃氏筛 |
| 动态规划 | 12 | **爬楼梯** · 0-1 背包 · 完全背包 · **路径DP** · 区间 DP · 状压 DP · **取石子博弈（P/N 状态）** · **交替子序列（状态机）** · 数位 DP · 树形 DP · LIS · LCS |
| 回溯 | 3 | N 皇后 · 全排列 · 子集枚举 |
| **计算几何** | 2 | 凸包（Andrew 单调链） · 叉积与点线距离 |
| 自定义 | — | 粘贴 Java 代码自动生成动画 |

`scripts/coverage.ts` 会把 93 项技术清单逐条映射到算法 id，跑一遍输出覆盖报告。

## 路线图

**版本计划**（完整规划见 [docs/ROADMAP.md](docs/ROADMAP.md)）：

| 版本 | 主题 | 状态 |
| --- | --- | --- |
| v0.2.0 | 公开发布：仓库 + Pages + CI 质量门 | 已完成 |
| v0.3.0 | 模块基座：运行期插入算法模块 + 自检门禁 | 进行中 |
| v0.4.0 | AI 协作：模块生成提示词 + 防漂移测试 | 计划中 |
| v0.5.0 | 隔离与生态：Worker 沙箱、分享门禁 | 待决策 |

**算法补充方向**（竞赛向，408 已闭环）：

- 图论：割边（桥）、费用流 MCMF、Hopcroft-Karp、SCC 缩点 DAG DP
- 字符串：后缀数组（哈希 ✅、Manacher ✅、AC 自动机 ✅ 已实现）
- 数据结构：单调队列优化 DP、线段树合并、可持久化线段树（树链剖分 ✅、LCA 倍增 ✅、败者树 ✅ 已实现）
- 基础技巧：三分、离散化、组合数（杨辉 / Lucas）、矩阵快速幂
- 回溯：图着色（全排列 ✅、子集枚举 ✅ 已实现）

**已冻结**：公网封装打磨（og 分享卡、访问统计、PWA）与桌面版，暂不排期。

## 部署与发布

- **自动部署**：push 到 `main` 触发 [deploy.yml](.github/workflows/deploy.yml)——`npm ci` → `npm test` → `npm run build`，再把 `dist/` 作为 Pages 产物发布。
- **PR 门禁**：拉取请求触发 [ci.yml](.github/workflows/ci.yml)，只跑测试，不部署。
- **产物形态**：构建结果是单个 `index.html`，JS/CSS 全部内联，页面不发起任何第三方请求。
- **平台限制**：GitHub Pages 不支持自定义响应头，因此没有配置 CSP / HSTS；站点无账号、无 Cookie、无后端，风险面仅限静态内容。
- **版本标记**：以 `v*` 标签发布（当前 `v0.2.0`）。

## 自测

```bash
npm test            # 一键：tsc --noEmit + audit / engine / java / syntax 四套
npm run test:fast   # 只跑 audit（改算法后最快的一次体检）
```

四套测试分别覆盖：

- **audit**（88 个算法体检）：元信息完整性、分类与场景锚点、伪代码行映射、事件预算、vars 快照卫生、专属输入解析器断言。
- **engine**（167 条）：排序结果正确性、归并输出完整性、seek/回退一致性、关键帧与顺序重放等价、边界输入、全算法冒烟。
- **java**（99 条）：解释器语义、错误行号、死循环拦截、变量快照一致性。
- **syntax**（31 条断言）：语法覆盖语料库，改解释器后跑一遍就知道有没有退化。

engine 里的重头戏是与暴力解对拍：KMP 匹配位置与 next 数组、单调栈、树状数组前缀和、并查集连通性、
线段树区间和、拓扑序约束、中序 / 层序序列、Prim 最小生成树权重、Manacher 回文长度、AC 自动机命中位置。

## 许可证

[MIT](LICENSE)

