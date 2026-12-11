<div align="center">

# AlgoLab · 算法动态可视化

**面向考研 408 与算法竞赛备赛的纯前端算法可视化沙盘**

把算法执行过程变成可单步、可回退、可打断点、可并排对比的动态演示；内置 **99** 个算法，支持粘贴自己的 Java 代码零埋点自动成像。

[![在线体验](https://img.shields.io/badge/在线体验-GitHub_Pages-0ea5e9?style=flat-square&logo=githubpages&logoColor=white)](https://musan87.github.io/algo-lab/)
[![Deploy](https://img.shields.io/github/actions/workflow/status/musan87/algo-lab/deploy.yml?branch=main&label=部署状态&style=flat-square)](https://github.com/musan87/algo-lab/actions/workflows/deploy.yml)
[![Algorithms](https://img.shields.io/badge/内置算法-99_个-10b981?style=flat-square)](#内置算法一览)
[![License](https://img.shields.io/badge/License-MIT-6366f1?style=flat-square)](LICENSE)

**[立即在线使用](https://musan87.github.io/algo-lab/)** · [画面预览](#画面预览) · [快速开始](#快速开始) · [运行自己的 Java 代码](#运行自己的-java-代码) · [内置算法一览](#内置算法一览) · [更新日志](CHANGELOG.md)

</div>

<p align="center">
  <img src="docs/assets/preview-hero.png" alt="AlgoLab 主界面：快速排序动态可视化、代码调试器与 408 考点提问" width="100%" />
</p>

## 核心特性

- **真调试器式代码回放**：任意步前进/回退，`Shift + ↓` 按源码行单步推进；行号左侧打点设**断点**，点击任意代码行直达该行的下一次执行；当前行下方 `↳` 悬挂实时**变量快照**，数值变化橙色高亮。
- **专为 408 与刷题打磨**：每个算法附带伪代码、步骤解说、真实场景与 **408 考点批注**，开启「课堂提问」可在关键步骤自动弹题自测；统计面板将实际比较 / 交换 / 写入次数与理论复杂度画在同一张图上，附带执行足迹、代码热度 TOP5 与操作分布直方图。
- **粘贴 Java 代码，零埋点自动成像**：内置 Java 子集解释器，直接粘贴平时刷题的代码即可逐帧回放——数组自动绘柱状图，自定义类含 `val + next` 自动生成链表视图，含 `val + left/right` 自动生成二叉树视图。
- **并排对比 · 分享嵌入 · 离线可用**：支持 2–4 栏分屏并排对比（各栏可独立切换数据模式，同算法对比最好/最坏情况）；支持深链分享当前画面、`?embed=1` 生成 `<iframe>` 嵌入博客/笔记、导出 SVG / PNG 快照；构建产物为单个约 700 KB 的 `index.html`，双击即开、断网可用。

## 画面预览

### 图论与 408 考点互动（Dijkstra 最短路）

支持图边表、字符串、树层序、背包/矩阵表格、并查集指令流等专属输入区；二部图自动左右双列，DAG 自动拓扑分层。

<p align="center">
  <img src="docs/assets/preview-graph.png" alt="Dijkstra 最短路可视化与 408 考点提问" width="100%" />
</p>

### 多算法同屏并排对比

2–4 个算法按进度百分比同步推进，每栏可单独切换数据分布（例如同一算法左栏「随机」、右栏「已有序」），主操作最少的一栏自动高亮标注。

<p align="center">
  <img src="docs/assets/preview-compare.png" alt="四种排序算法同屏并排对比" width="100%" />
</p>

### 手写 Java 代码自动生成数据结构动画

无需编写任何可视化代码，解释器在执行期自动捕捉数组与对象引用，直接画出随代码逐帧生长的链表与二叉树。

<p align="center">
  <img src="docs/assets/preview-java.png" alt="自定义 Java 代码自动渲染二叉树与调用栈" width="100%" />
</p>

## 快速开始

### 在线使用（推荐）

直接打开 **[https://musan87.github.io/algo-lab/](https://musan87.github.io/algo-lab/)**，纯前端运行，零后端依赖。

### 本地运行与离线单文件构建

需要 **Node.js 20+** 环境：

```bash
git clone https://github.com/musan87/algo-lab.git
cd algo-lab
npm install

npm run dev      # 启动本地开发服务器：http://127.0.0.1:3200
npm run build    # 构建单文件产物：dist/index.html（约 700 KB，JS/CSS 全部内联）
npm test         # 运行类型检查与 engine / java / syntax / audit 四套测试
```

构建生成的 `dist/index.html` 不依赖任何外部资源，可直接拷到 U 盘或手机中双击打开、断网使用。

> [!NOTE]
> 在线版与本地单文件版属于不同的浏览器 origin，本地存储相互隔离：主题、上次浏览的算法和代码收藏夹各自独立。

## 运行自己的 Java 代码

在左侧栏选择 **「我的代码 → 我的 Java 代码」**，切到右侧 **「源码」** 标签粘贴代码后点击 **「运行」**。支持三种粘贴写法：

1. **完整程序**：直接贴平时刷题的完整类，测试数据写在 `main` 中。
2. **只写方法**：首参为数组即可，其余参数自动补默认值（如 `dfs(a, path, used)`）。
3. **只贴方法体裸语句**：自动包成入口方法，默认变量 `a` 即当前输入数组。

```java
static void solve(int[] a) {
    quickSort(a, 0, a.length - 1);
    System.out.println("完成：" + Arrays.toString(a));
}
```

- **开箱即用模板**：源码面板「载入模板…」内置 **8 个模板**（快速排序、0-1 背包、并查集、单调栈、二分查找、链表反转、二叉树遍历、图边集最短路）。
- **自动数据结构成像**：普通数组与类字段数组（如并查集 `parent`）自动成像；含 `val + next` 自动渲染链表；含 `val + left/right` 自动渲染二叉树。
- **安全报错与保留现场**：数组越界、空指针或死循环（25 万步上限）会精准提示行号，报错前已执行的动画帧完整保留。

<details>
<summary><strong>展开查看：支持的 Java 语法清单、限制与常见踩坑</strong></summary>

- **已支持的语法**：`int / long / double / boolean / char / String`、一维与二维数组、`ArrayList` / `Deque` / `Queue` / `Stack` / `PriorityQueue`（含 lambda 与匿名 `Comparator`）、`HashMap` / `TreeMap` / `LinkedHashMap` / `HashSet` / `TreeSet`、嵌套泛型、`StringBuilder`、`switch`、`try / catch / finally` + `throw`、匿名类、可变参数、`instanceof`、标签 `break / continue`、`enum`、`Character` / `Math` / `Arrays` / `Integer` / `Long` / `Collections` 常用方法、自定义类（字段 / 构造器 / 实例方法 / `this` / `implements Comparable`）、`Scanner` 与 `BufferedReader` 系列、`PrintWriter` / `BufferedWriter`、`try-with-resources`。
- **暂不支持（会明确报错到行号）**：泛型通配符与自定义泛型类、lambda 用作比较器之外的函数值、方法引用 `::`、Stream API、多线程、文件 IO、继承与 `super`、接口 `default` 方法、`String` 正则方法。
- **常见踩坑**：`Scanner.nextInt()` 每次只读一个整数，`int[] a = sc.nextInt();` 不能直接读入整个数组；请先读长度再循环赋值，或直接写 `solve(int[] a)` 由左侧输入面板注入数组。

</details>

## 内置算法一览

涵盖 **12 个算法分类**（另有「我的代码」），完整覆盖考研 408 核心数据结构、算法与操作系统（进程调度 + 磁盘寻道），同时包含常见竞赛向图论、字符串、进阶数据结构与动态规划算法。

<details>
<summary><strong>展开查看全部 99 个内置算法列表</strong></summary>

| 分类 | 数量 | 算法 |
| --- | :---: | --- |
| 排序 | 10 | 快速 · 归并 · 堆 · 直接插入 · 希尔 · 冒泡 · 选择 · 计数 · 基数 · 败者树与多路归并 |
| 查找 | 6 | 折半 · 分块 · B 树插入与分裂 · B 树删除 · 散列表（链地址） · 散列表（开放定址） |
| 线性结构 | 6 | 单链表反转 · 双向链表插删 · 顺序表插删 · 循环队列 · 括号匹配 · 中缀转后缀 |
| 树与堆 | 11 | 前序 · 中序 · 后序 · 层序 · 中序线索二叉树 · BST 增删 · 哈夫曼树 · AVL 旋转 · 并查集 · LCA（倍增） · 树链剖分 |
| 图 | 15 | DFS · BFS · Dijkstra · Bellman-Ford · SPFA · 拓扑排序 · Prim · Kruskal · Floyd · 关键路径 · Dinic · 二分图匹配 · Tarjan · 割点 · Flood Fill |
| 字符串 | 6 | KMP · Trie · Z 函数 · 字符串哈希 · Manacher · AC 自动机 |
| 进阶数据结构 | 6 | 单调栈 · 单调队列 · 树状数组 · 线段树 · 线段树 lazy · ST 表 |
| 基础技巧 | 11 | GCD/LCM · 扩展欧几里得与模逆元 · 进制转换 · 二分边界 · 二分答案 · 双指针 · 区间调度 · 找零（贪心 vs DP） · 前缀和差分 · 快速幂 · 埃氏筛 |
| 动态规划 | 12 | 爬楼梯 · 0-1 背包 · 完全背包 · 路径 DP · 区间 DP · 状压 DP · 取石子博弈 · 交替子序列 · 数位 DP · 树形 DP · LIS · LCS |
| 计算几何 | 2 | 凸包（Andrew 单调链） · 叉积与点线距离 |
| 回溯 | 3 | N 皇后 · 全排列 · 子集枚举 |
| 操作系统 | 11 | 进程：FCFS · SJF · 静态优先级 · RR · MLFQ；磁盘：FCFS · SSTF · SCAN · C-SCAN · LOOK · C-LOOK |

</details>

## 使用技巧与快捷键

| 操作 | 快捷键 |
| --- | --- |
| 播放 / 暂停 | `Space` |
| 单步前进 / 后退 | `→` / `←` |
| 快进 / 快退（大步跳转） | `Shift + →` / `Shift + ←` |
| 按行单步（等价 IDE 的 F10） | `Shift + ↓` |
| 回到开头 / 跳到结尾 | `Home` / `End` |

- **数据与规模**：提供随机 / 已有序 / 逆序 / 近乎有序 / 大量重复 / 自定义 6 种数据模式，固定随机种子可精确复现。部分算法设有演示规模上限与事件总量预算，超大输入会自动裁剪或截断并提示，确保画面与统计口径一致且不卡顿。
- **结果与日志分栏**：右侧面板将程序输出（结果）与逐步执行轨迹（日志）拆分为独立页签，轨迹日志支持三档过滤。
- **分享与嵌入**：顶栏一键复制包含当前算法、步数、输入与源码的分享链接；点击 `</>` 可直接生成极简模式（`&embed=1`）的 `<iframe>` 代码贴入 Obsidian / Notion / 博客 / 课件；支持将当前帧导出为 SVG / PNG。
- **移动端适配**：手机浏览器可正常使用所有功能按钮（不支持键盘快捷键）。

## 技术栈与项目结构

基于 **React 18 + TypeScript + Vite** 构建，使用 `vite-plugin-singlefile` 打包为单文件；事件录制与回放内核（`src/core`）完全脱离 React 与 DOM 依赖，便于独立测试与二次扩展。

```text
src/
├── core/        # 事件录制、时间轴回放、状态归约（零 DOM 依赖）
├── algos/       # 99 个算法定义、408 考点元数据与专属输入解析
├── java/        # Java 子集词法/语法解析器与自动埋点解释器
├── viz/         # 数组、树、图、链表、字符串、二维平面等可视化渲染器
└── ui/          # 播放器（AlgoPlayer / StandaloneAlgoPlayer）、并排对比、日志与快照导出
scripts/         # 自动化测试套件（audit / engine / java / syntax）
```

> 如需在自己的 React 项目中源码级复用播放器组件，可参考 [src/ui/AlgoPlayer.tsx](src/ui/AlgoPlayer.tsx) 导出的 `AlgoPlayer` 与 `StandaloneAlgoPlayer`。

## 反馈与许可

- 遇到语法支持问题、发现 Bug 或有希望补充的新算法，欢迎提交 [GitHub Issue](https://github.com/musan87/algo-lab/issues)。
- 版本变更记录见 [CHANGELOG.md](CHANGELOG.md)。
- 本项目基于 [MIT License](LICENSE) 开源。
