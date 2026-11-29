import type { Tracer, ArrayH, MatrixH, TreeH, LinkedH, GraphH } from '../core/tracer'
import {
  JavaError,
  parseJava,
  type ClassDecl,
  type ClassField,
  type Expr,
  type MethodDecl,
  type PType,
  type Program,
  type Stmt,
} from './parse'
import type { GEdge, GNode, Value } from '../core/types'

/* --------------------------------- 运行时值 -------------------------------- */

interface JArr {
  arr: true
  elems: (JVal | JArr)[]
  elemType: PType
  view?: ArrayH | MatrixH
  viewKind?: 'array' | 'matrix'
  rows?: number
  cols?: number
  /** 二维数组的行：指向父矩阵视图与自己所在的行号 */
  owner?: { view: MatrixH; r: number }
}
interface JList {
  list: true
  items: JVal[]
  elemType: PType
  /** 容器语义：普通 list / 双端队列 / 栈 / 优先队列 / 集合 */
  kind?: 'deque' | 'stack' | 'pq' | 'set' | 'treeset'
  /** 优先队列比较器：lambda / 匿名 Comparator 对象 / reverseOrder 标记，缺省为自然序 */
  cmp?: JLambda | JVal | 'reverse' | null
}
interface JSb {
  sb: true
  s: string
}
/** 用户类的实例 */
interface JObj {
  obj: true
  cls: string
  fields: Map<string, JVal>
}
/** lambda 值（Comparator / PriorityQueue / Arrays.sort / list.sort 使用） */
interface JLambda {
  lambda: true
  params: string[]
  body: Expr | Stmt
  keyExtract?: boolean
  rev?: boolean
  nextCmp?: JLambda
}
/** Map：entries 保持插入序（TreeMap 按键升序——与 Java 的哈希序不同，但确定可复现） */
interface JMap {
  map: true
  entries: { k: JVal; v: JVal }[]
  sorted?: boolean
}
/** Map.Entry */
interface JEntry {
  entry: true
  k: JVal
  v: JVal
}
/** Scanner / BufferedReader / StringTokenizer */
interface JScanner {
  scanner: true
  raw: string
  pos: number
  autoFallback?: boolean
  fallbackIdx: number
  kind?: 'scanner' | 'reader' | 'tokenizer'
  delim?: string
}
/** System.in 标记 */
interface JSysIn {
  sysIn: true
}
/** PrintWriter / BufferedWriter / OutputStreamWriter */
interface JWriter {
  writer: true
}
type JVal = number | boolean | string | null | JArr | JList | JSb | JObj | JLambda | JMap | JEntry | JScanner | JSysIn | JWriter | RevMarker | undefined

const isArr = (v: JVal): v is JArr => typeof v === 'object' && v !== null && (v as JArr).arr === true
const isList = (v: JVal): v is JList => typeof v === 'object' && v !== null && (v as JList).list === true
const isSb = (v: JVal): v is JSb => typeof v === 'object' && v !== null && (v as JSb).sb === true
const isObj = (v: JVal): v is JObj => typeof v === 'object' && v !== null && (v as JObj).obj === true
const isLambda = (v: JVal): v is JLambda =>
  typeof v === 'object' && v !== null && (v as JLambda).lambda === true
const isMap = (v: JVal): v is JMap => typeof v === 'object' && v !== null && (v as JMap).map === true
const isEntry = (v: JVal): v is JEntry => typeof v === 'object' && v !== null && (v as JEntry).entry === true
const isScanner = (v: JVal): v is JScanner => typeof v === 'object' && v !== null && (v as JScanner).scanner === true
const isSysIn = (v: JVal): v is JSysIn => typeof v === 'object' && v !== null && (v as JSysIn).sysIn === true
const isWriter = (v: JVal): v is JWriter => typeof v === 'object' && v !== null && (v as JWriter).writer === true
/** Collections.reverseOrder() / Comparator.reverseOrder() 的返回标记 */
interface RevMarker {
  revOrder: true
}
const isRevMarker = (v: JVal): v is RevMarker => typeof v === 'object' && v !== null && (v as RevMarker).revOrder === true

class ReturnSig {
  constructor(readonly v: JVal) {}
}
class BreakSig {
  constructor(readonly label?: string) {}
}
class ContinueSig {
  constructor(readonly label?: string) {}
}
/** throw 语句抛出的用户异常 */
class ThrowSig {
  constructor(readonly message: string) {}
}

const MAX_STEPS = 250_000

function primName(t: PType): string {
  if (t.k === 'prim') return t.name
  if (t.k === 'string') return 'String'
  if (t.k === 'list') return 'ArrayList'
  if (t.k === 'array') return primName(t.of) + '[]'
  if (t.k === 'obj') return t.name
  return 'void'
}

function isNumericType(t: PType): boolean {
  if (t.k === 'array') return isNumericType(t.of)
  if (t.k === 'obj') return t.name === 'Integer' || t.name === 'Long' || t.name === 'Double'
  return t.k === 'prim' && (t.name === 'int' || t.name === 'long' || t.name === 'double')
}

function isCharType(t: PType): boolean {
  if (t.k === 'array') return isCharType(t.of)
  return (t.k === 'prim' && t.name === 'char') || (t.k === 'obj' && t.name === 'Character')
}

function defaultValue(t: PType): JVal {
  if (t.k === 'prim') {
    if (t.name === 'boolean') return false
    return 0
  }
  return null
}

function toNum(v: JVal): number {
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'string') {
    // char 语义：单字符 = UTF-16 码位（'c'-'a'===2，与 Java 一致）
    if (v.length === 1) return v.charCodeAt(0)
    return Number(v)
  }
  return 0
}

function truthy(v: JVal): boolean {
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return v !== 0
  return v !== null
}

function show(v: JVal): string {
  if (v === null || v === undefined) return 'null'
  if (isArr(v)) return '[' + v.elems.map((e) => show(e as JVal)).join(', ') + ']'
  if (isList(v)) return '[' + v.items.map(show).join(', ') + ']'
  if (isSb(v)) return v.s
  if (isLambda(v)) return '(lambda)'
  if (isMap(v)) return '{' + v.entries.map((e) => `${show(e.k)}=${show(e.v)}`).join(', ') + '}'
  if (isEntry(v)) return `${show(v.k)}=${show(v.v)}`
  if (isScanner(v)) return v.kind === 'reader' ? 'BufferedReader' : v.kind === 'tokenizer' ? 'StringTokenizer' : 'Scanner'
  if (isSysIn(v)) return 'System.in'
  if (isWriter(v)) return 'PrintWriter'
  if (isRevMarker(v)) return 'reverseOrder'
  if (isObj(v)) {
    const parts = [...v.fields.entries()].map(([k, x]) => `${k}=${show(x)}`).join(', ')
    return `${v.cls}{${parts}}`
  }
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v)
  return String(v)
}

/** 内置静态工具类：可出现在点分路径的任意一段，用来支持 java.util.Arrays 这类全限定名 */
const STATIC_CLASSES = new Set([
  'Integer',
  'Long',
  'Double',
  'Math',
  'System',
  'Arrays',
  'String',
  'Character',
  'List',
  'Collections',
  'Comparator',
])

/** 纯标识符链展开成点分路径（java.util.Arrays）；链中含调用/下标等则返回 null */
function dottedPathOf(e: Expr): string | null {
  if (e.k === 'id') return e.name
  if (e.k === 'member') {
    const p = dottedPathOf(e.obj)
    return p === null ? null : `${p}.${e.name}`
  }
  return null
}

/**
 * 在点分路径中定位「内置类 + 其余成员路径」。
 * 从前往后找第一个内置类段，跳过包名前缀。
 *   java.util.Arrays.toString → { cls: 'Arrays', rest: 'toString' }
 *   java.lang.Integer         → { cls: 'Integer', rest: null }
 *   myObj.field               → null（首段不是内置类，不误伤普通对象链）
 */
function splitStaticPath(path: string): { cls: string; rest: string | null } | null {
  const segs = path.split('.')
  for (let i = 0; i < segs.length; i++) {
    if (STATIC_CLASSES.has(segs[i])) {
      const rest = segs.slice(i + 1).join('.')
      return { cls: segs[i], rest: rest || null }
    }
  }
  return null
}

/** 一次只消费一个 token / 一行的读取方法：误用于数组初始化时给出针对性提示 */
const SINGLE_TOKEN_READERS = new Set([
  'next',
  'nextInt',
  'nextLong',
  'nextShort',
  'nextByte',
  'nextDouble',
  'nextFloat',
  'nextBoolean',
  'nextBigInteger',
  'nextBigDecimal',
  'nextLine',
  'readLine',
])

/** 值的 Java 类型名粗判，仅用于错误诊断措辞（不做语义推断） */
function valKind(v: JVal): string {
  if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'double'
  if (typeof v === 'boolean') return 'boolean'
  if (typeof v === 'string') return 'String'
  if (v === null || v === undefined) return 'null'
  if (isScanner(v)) return show(v)
  if (isList(v)) return 'ArrayList'
  if (isSb(v)) return 'StringBuilder'
  if (isMap(v)) return 'Map'
  if (isObj(v)) return v.cls
  if (isArr(v)) return 'array'
  return 'Object'
}

/** 变量快照的简短显示：容器截断到前几个元素、字符串截 12 字符，防行尾撑爆；depth 防自引用环 */
function fmtBrief(v: JVal, depth = 0): string {
  if (depth >= 2) return '…'
  if (isArr(v)) {
    const n = v.elems.length
    const head = v.elems.slice(0, 3).map((e) => fmtBrief(e as JVal, depth + 1)).join(',')
    return n <= 3 ? `[${head}] (n=${n})` : `[${head},…] (n=${n})`
  }
  if (isList(v)) {
    const n = v.items.length
    const head = v.items.slice(0, 3).map((e) => fmtBrief(e, depth + 1)).join(',')
    return n <= 3 ? `[${head}] (n=${n})` : `[${head},…] (n=${n})`
  }
  if (isMap(v)) {
    const n = v.entries.length
    const head = v.entries.slice(0, 2).map((e) => `${fmtBrief(e.k, depth + 1)}=${fmtBrief(e.v, depth + 1)}`).join(', ')
    return n <= 2 ? `{${head}} (n=${n})` : `{${head},…} (n=${n})`
  }
  if (isObj(v)) {
    const parts = [...v.fields.entries()].slice(0, 3).map(([k, x]) => `${k}=${fmtBrief(x, depth + 1)}`).join(', ')
    const more = v.fields.size > 3 ? ',…' : ''
    return `${v.cls}{${parts}${more}}`
  }
  if (isSb(v)) {
    const s = v.s.length > 12 ? v.s.slice(0, 12) + '…' : v.s
    return `"${s}" (len=${v.s.length})`
  }
  if (isScanner(v)) {
    const tag = v.kind === 'reader' ? 'Reader' : v.kind === 'tokenizer' ? 'Tokenizer' : 'Scanner'
    let i = v.pos
    while (i < v.raw.length && /\s/.test(v.raw[i])) i++
    if (i >= v.raw.length) return `${tag}(eof)`
    let j = i
    while (j < v.raw.length && !/\s/.test(v.raw[j])) j++
    const tok = v.raw.slice(i, j)
    const clipped = tok.length > 8 ? tok.slice(0, 8) + '…' : tok
    return `${tag}(next=${clipped})`
  }
  if (isSysIn(v)) return 'System.in'
  if (isWriter(v)) return 'PrintWriter'
  if (typeof v === 'string') {
    return v.length > 12 ? `"${v.slice(0, 12)}…"` : `"${v}"`
  }
  return show(v)
}

/* --------------------------------- 解释器 --------------------------------- */

export function runJava(src: string, inputArr: number[], t: Tracer, stdinText?: string): void {
  const prog: Program = parseJava(src)
  if (!prog.methods.length && !prog.classes.length) throw new JavaError('没有找到任何方法或类定义', 1)

  const interp = new Interp(prog, t, inputArr, stdinText)
  interp.runEntry(inputArr)
}

class Interp {
  private byName = new Map<string, MethodDecl[]>()
  private classMap = new Map<string, ClassDecl>()
  private scopes: { vars: Map<string, JVal>; types: Map<string, PType>; cls?: string }[] = []
  private steps = 0
  private callDepth = 0
  /** 声明变量时给出名字提示，让数组视图显示变量名而不是 int[10] */
  private hint = ''
  /** 处于外层数组字面量的元素求值中：内层数组不再各自建视图 */
  private noLitView = false

  /* ---------------- 自定义引用结构成像（ListNode / TreeNode） ---------------- */
  /** 含 val + next 字段的类：自动生成链表视图 */
  private linkCls: string | null = null
  /** 含 val + left/right 字段的类：自动生成二叉树视图 */
  private treeCls: string | null = null
  /** 含 (u,v) 或 (from,to) 字段的类：在无矩阵视图时自动生成图视图 */
  private edgeCls: string | null = null
  private llH: LinkedH | null = null
  private trH: TreeH | null = null
  private grH: GraphH | null = null
  private grEdges: { from: string; to: string }[] = []
  private lastGrActive = ''
  /** 对象身份 → 视图结点 id（同一对象在不同步之间复用同一结点，动画才连续） */
  private llIds = new Map<JObj, number>()
  private llVals = new Map<JObj, Value>()
  private lastLlSig = ''
  private trIds = new Map<JObj, number>()
  private trVals = new Map<JObj, Value>()
  private lastTrSig = ''
  /** 当前打在图上的指针变量名（消失的要清掉，否则残留 nxt / cur 标签） */
  private llPtrNames = new Set<string>()
  /** 对象身份序号：写进结构签名，值相同但对象被替换时也能触发重绘 */
  private structSeqs = new Map<JObj, number>()

  /** 类的静态字段：key = 类名 */
  private statics = new Map<string, Map<string, JVal>>()
  /** 顶层（无类包裹）全局字段 */
  private globalStatics = new Map<string, JVal>()
  /** 标准输入流（System.in）与输入数组兜底 */
  private inputArr: number[]
  private stdinRaw: string
  private hasCustomStdin: boolean

  constructor(
    prog: Program,
    private t: Tracer,
    inputArr: number[] = [],
    stdinText?: string,
  ) {
    this.inputArr = inputArr
    this.hasCustomStdin = !!(stdinText && stdinText.trim().length > 0)
    this.stdinRaw = this.hasCustomStdin ? (stdinText as string) : inputArr.join(' ')
    const add = (m: MethodDecl) => {
      const arr = this.byName.get(m.name) ?? []
      arr.push(m)
      this.byName.set(m.name, arr)
    }
    for (const m of prog.methods) add(m)
    for (const c of prog.classes) {
      this.classMap.set(c.name, c)
      for (const m of c.methods) add(m)
    }
    // 引用结构识别：字段签名含 val+next → 链表；含 val+left/right → 二叉树；含 u+v / from+to → 图边集
    for (const c of prog.classes) {
      const fs = new Set(c.fields.filter((f) => !f.isStatic).map((f) => f.name))
      if (fs.has('val') && (fs.has('left') || fs.has('right'))) this.treeCls ??= c.name
      else if (fs.has('val') && fs.has('next')) this.linkCls ??= c.name
      else if ((fs.has('u') && fs.has('v')) || (fs.has('from') && fs.has('to'))) this.edgeCls ??= c.name
    }
    this.initStatics(prog.classes.flatMap((c) => c.fields.filter((f) => f.isStatic).map((f) => ({ cls: c.name, f }))), prog.globals)
    // 枚举：常量 → 名字字符串（Color.RED 与裸 RED 都可用）
    for (const en of prog.enums) {
      const m = new Map<string, JVal>()
      for (const c of en.constants) {
        m.set(c, c)
        this.globalStatics.set(c, c)
      }
      this.statics.set(en.name, m)
    }
  }

  /** 静态字段在程序启动时按声明顺序初始化一次 */
  private initStatics(
    items: { cls: string; f: ClassField }[],
    globals: ClassField[],
  ) {
    this.push()
    try {
      for (const { cls, f } of items) {
        this.hint = f.name
        const v = f.init ? this.eval(f.init) : defaultValue(f.type)
        this.hint = ''
        let m = this.statics.get(cls)
        if (!m) {
          m = new Map()
          this.statics.set(cls, m)
        }
        m.set(f.name, v)
      }
      for (const f of globals) {
        this.hint = f.name
        const v = f.init ? this.eval(f.init) : defaultValue(f.type)
        this.hint = ''
        this.globalStatics.set(f.name, v)
      }
    } finally {
      this.pop()
    }
  }

  /**
   * 运行结束前清空所有视图的临时高亮。
   * 解释器对 a[i] 读写只发 hi、从不发 unhi（hi 记录的是「当前操作位置」而非历史），
   * 若不在此收尾，终帧会停留在最后几次读写的残留颜色上——同一数组一半 cmp 橙、一半 swap 青，
   * 看起来像「渲染没统一」，实际是高亮没有生命周期终点。
   */
  private clearAllHi() {
    for (const sp of this.t.specs) {
      if (sp.kind === 'graph') {
        // graph 视图的无参 unhi 在 reducer 里只清节点配色（nst），
        // 边高亮（est）必须显式带 edges 才清 —— 只发一次会留下终帧残影
        this.t.emit({ k: 'unhi', v: sp.id })
        this.t.emit({ k: 'unhi', v: sp.id, edges: true })
        continue
      }
      if (
        sp.kind === 'array' ||
        sp.kind === 'matrix' ||
        sp.kind === 'tree' ||
        sp.kind === 'linked' ||
        sp.kind === 'sq' ||
        sp.kind === 'str'
      ) {
        this.t.emit({ k: 'unhi', v: sp.id })
      }
    }
  }

  /**
   * 统一收尾：清空临时高亮 + 输出结束标记。
   * 若整次执行没有任何 System.out 输出，补一行说明——否则「日志」面板只剩「执行结束」一行，
   * 很容易被误判成日志功能故障（实际只是代码里没有输出语句）。
   */
  private finishRun() {
    this.clearAllHi()
    const outN = this.t.events.reduce((n, e) => (e.k === 'out' ? n + 1 : n), 0)
    if (outN === 0) {
      this.t.out('本次执行没有 System.out 输出（过程请看可视化动画；要打印日志请在代码里写 System.out.println(...)）')
    }
    this.t.out('执行结束')
  }

  runEntry(inputArr: number[]) {
    // 完整程序优先用 main（数据写在代码里）；其次才是 solve/run 注入输入数组
    const main = this.byName.get('main')?.find((m) => m.params.length <= 1)
    if (main) {
      const args: JVal[] = []
      if (main.params.length === 1) {
        args.push({ arr: true, elems: [], elemType: { k: 'string' } } as JArr)
      }
      this.scopes.push({ vars: new Map(), types: new Map() })
      // callMethod 内部已把 ReturnSig 转成返回值（见其 catch），异常不会外泄，
      // 原先这里的 catch (e) { if (e instanceof ReturnSig) ... } 是不可达死代码
      this.callMethod(main, args)
      this.finishRun()
      return
    }

    // 入口优先级：main → solve/run → 单数组参数方法 → __main__（顶层裸语句）→ 首参为数组的方法 → 任意方法
    const all = [...this.byName.values()].flat()
    const pick =
      this.byName.get('solve')?.find((m) => m.params.length === 1 && !m.cls) ??
      this.byName.get('run')?.find((m) => m.params.length === 1 && !m.cls) ??
      all.find((m) => m.name !== '__main__' && m.params.length === 1 && m.params[0].type.k === 'array') ??
      this.byName.get('__main__')?.[0] ??
      all.find((m) => m.params.length >= 1 && m.params[0].type.k === 'array' && isNumericType((m.params[0].type as { of: PType }).of)) ??
      all.find((m) => m.params.length === 0) ??
      all.find((m) => m.name !== '__main__')

    if (!pick) {
      throw new JavaError(
        '找不到入口方法。写完整程序请提供 main 方法，或写一个带数组参数的方法：static void solve(int[] a) { ... }',
        1,
      )
    }

    const effectiveInput = pick.params.length > 1 && inputArr.length > 4 ? inputArr.slice(0, 4) : inputArr
    const args: JVal[] = []
    if (pick.params.length >= 1) {
      pick.params.forEach((p, i) => {
        const pt = p.type
        if (i === 0 && pt.k === 'array' && isNumericType(pt.of)) {
          args.push(this.makeArrayFromInput(p.name, pt, effectiveInput, pick.body))
          return
        }
        if (i === 0 && pt.k === 'array' && isCharType(pt.of)) {
          args.push(this.makeCharArrayFromInput(p.name, pt))
          return
        }
        // 第 1 参数之后的参数用默认值（片段式代码 dfs(a, path, used) 的兜底）
        this.hint = p.name
        args.push(this.defaultFor(pt, effectiveInput.length))
        this.hint = ''
      })
      if (pick.params.length > 1) {
        this.t.out(`入口 ${pick.name}(...)：第 2 个起的参数用默认值填充`)
      }
    }

    this.scopes.push({ vars: new Map(), types: new Map() })
    if (pick.name === '__main__') {
      this.seedImplicitEnv(pick.body, inputArr)
    }
    // 同上：ReturnSig 已在 callMethod 内转为返回值，此处只处理正常返回
    const ret = this.callMethod(pick, args)
    if (pick.ret.k !== 'void' && ret !== null && ret !== undefined) {
      this.t.out(`返回值：${show(ret)}`)
    }
    this.finishRun()
  }

  /** 递归收集语句体内引用的标识符及已声明的变量名，供顶层裸片段预置模板上下文 */
  private scanBodyIds(s: Stmt, refs: Set<string>, decls: Set<string>): void {
    switch (s.k) {
      case 'block':
        for (const b of s.body) this.scanBodyIds(b, refs, decls)
        return
      case 'var':
        for (const it of s.items) {
          decls.add(it.name)
          if (it.init) this.collectExprIds(it.init, refs)
        }
        return
      case 'expr':
        this.collectExprIds(s.e, refs)
        return
      case 'if':
        this.collectExprIds(s.c, refs)
        this.scanBodyIds(s.t, refs, decls)
        if (s.f) this.scanBodyIds(s.f, refs, decls)
        return
      case 'while':
      case 'do':
        this.collectExprIds(s.c, refs)
        this.scanBodyIds(s.body, refs, decls)
        return
      case 'for':
        if (s.init) this.scanBodyIds(s.init, refs, decls)
        if (s.c) this.collectExprIds(s.c, refs)
        for (const u of s.upd) this.collectExprIds(u, refs)
        this.scanBodyIds(s.body, refs, decls)
        return
      case 'foreach':
        decls.add(s.name)
        this.collectExprIds(s.it, refs)
        this.scanBodyIds(s.body, refs, decls)
        return
      case 'switch':
        this.collectExprIds(s.disc, refs)
        for (const c of s.cases) for (const st of c.body) this.scanBodyIds(st, refs, decls)
        return
      case 'try':
        this.scanBodyIds(s.body, refs, decls)
        for (const c of s.catches) this.scanBodyIds(c.body, refs, decls)
        if (s.fin) this.scanBodyIds(s.fin, refs, decls)
        return
      case 'throw':
        this.collectExprIds(s.e, refs)
        return
      case 'return':
        if (s.e) this.collectExprIds(s.e, refs)
        return
    }
  }

  /** 为顶层裸片段按需注入 n / g / m / sx / sy / edges / objs / list 等示例上下文 */
  private seedImplicitEnv(body: Stmt, inputArr: number[]): void {
    const refs = new Set<string>()
    const decls = new Set<string>()
    this.scanBodyIds(body, refs, decls)
    const need = (name: string) => refs.has(name) && !decls.has(name) && !this.tryLookup(name).hit

    const isGrid = need('g') || need('sx') || need('sy') || need('m')
    const isGraphAdj = need('edges')

    if (need('n')) {
      const nVal = isGrid ? 4 : isGraphAdj ? 4 : inputArr.length
      this.declare('n', { k: 'prim', name: 'int' }, nVal)
    }
    if (isGrid) {
      if (need('m')) this.declare('m', { k: 'prim', name: 'int' }, 4)
      if (need('sx')) this.declare('sx', { k: 'prim', name: 'int' }, 0)
      if (need('sy')) this.declare('sy', { k: 'prim', name: 'int' }, 0)
      if (need('g')) {
        const gridData = [
          [0, 0, 1, 0],
          [1, 0, 0, 0],
          [0, 0, 1, 0],
          [0, 1, 0, 0],
        ]
        const h = this.t.matrix('g_grid', 4, 4, { label: 'g（示例网格）', values: gridData })
        const mat: JArr = {
          arr: true,
          elems: gridData.map((row, ri) => ({
            arr: true,
            elems: row,
            elemType: { k: 'prim', name: 'int' },
            owner: { view: h, r: ri },
          } as JArr)),
          elemType: { k: 'array', of: { k: 'prim', name: 'int' } },
          view: h,
          viewKind: 'matrix',
          rows: 4,
          cols: 4,
        }
        this.declare('g', { k: 'array', of: { k: 'array', of: { k: 'prim', name: 'int' } } }, mat)
      }
    }
    if (isGraphAdj) {
      // 4 结点带权邻接表 int[][][]：edges[u] = { {v, w}, ... }
      const rawAdj = [
        [[1, 2], [2, 5]],
        [[2, 1], [3, 4]],
        [[3, 2]],
        [],
      ]
      const adj: JArr = {
        arr: true,
        elemType: { k: 'array', of: { k: 'array', of: { k: 'prim', name: 'int' } } },
        elems: rawAdj.map((list) => ({
          arr: true,
          elemType: { k: 'array', of: { k: 'prim', name: 'int' } },
          elems: list.map((pair) => ({
            arr: true,
            elemType: { k: 'prim', name: 'int' },
            elems: pair,
          } as JArr)),
        } as JArr)),
      }
      this.declare('edges', { k: 'array', of: { k: 'array', of: { k: 'array', of: { k: 'prim', name: 'int' } } } }, adj)
    }
    const makeSampleObjs = (): JObj[] => [
      { obj: true, cls: 'Item', fields: new Map<string, JVal>([['score', 85], ['age', 22]]) },
      { obj: true, cls: 'Item', fields: new Map<string, JVal>([['score', 92], ['age', 19]]) },
      { obj: true, cls: 'Item', fields: new Map<string, JVal>([['score', 78], ['age', 25]]) },
    ]
    if (need('objs')) {
      const arr: JArr = {
        arr: true,
        elems: makeSampleObjs(),
        elemType: { k: 'obj', name: 'Item' },
      }
      this.declare('objs', { k: 'array', of: { k: 'obj', name: 'Item' } }, arr)
    }
    if (need('list')) {
      const ls: JList = {
        list: true,
        items: makeSampleObjs(),
        elemType: { k: 'obj', name: 'Item' },
      }
      this.declare('list', { k: 'list', of: { k: 'obj', name: 'Item' } }, ls)
    }
  }

  /** 检测语句体中是否访问了 arr[0].length（用于判断矩形矩阵场景） */
  private hasColLenAccess(s: Stmt): boolean {
    const checkExpr = (e: Expr): boolean => {
      switch (e.k) {
        case 'member':
          if (e.name === 'length' && e.obj.k === 'index') return true
          return checkExpr(e.obj)
        case 'bin':
          return checkExpr(e.l) || checkExpr(e.r)
        case 'un':
        case 'cast':
        case 'instanceof':
          return checkExpr(e.e)
        case 'assign':
          return checkExpr(e.target) || checkExpr(e.value)
        case 'ternary':
          return checkExpr(e.c) || checkExpr(e.a) || checkExpr(e.b)
        case 'index':
          return checkExpr(e.arr) || checkExpr(e.idx)
        case 'call':
          return checkExpr(e.callee) || e.args.some(checkExpr)
        case 'newArr':
          return e.dims.some(checkExpr)
        case 'newList':
        case 'newObj':
          return e.args.some(checkExpr)
        case 'arrlit':
          return e.items.some(checkExpr)
        default:
          return false
      }
    }
    switch (s.k) {
      case 'block':
        return s.body.some((b) => this.hasColLenAccess(b))
      case 'var':
        return s.items.some((it) => (it.init ? checkExpr(it.init) : false))
      case 'expr':
      case 'throw':
        return checkExpr(s.e)
      case 'return':
        return s.e ? checkExpr(s.e) : false
      case 'if':
        return checkExpr(s.c) || this.hasColLenAccess(s.t) || (s.f ? this.hasColLenAccess(s.f) : false)
      case 'while':
      case 'do':
        return checkExpr(s.c) || this.hasColLenAccess(s.body)
      case 'for':
        return (
          (s.init ? this.hasColLenAccess(s.init) : false) ||
          (s.c ? checkExpr(s.c) : false) ||
          s.upd.some(checkExpr) ||
          this.hasColLenAccess(s.body)
        )
      case 'foreach':
        return checkExpr(s.it) || this.hasColLenAccess(s.body)
      case 'switch':
        return checkExpr(s.disc) || s.cases.some((c) => c.body.some((st) => this.hasColLenAccess(st)))
      case 'try':
        return (
          this.hasColLenAccess(s.body) ||
          s.catches.some((c) => this.hasColLenAccess(c.body)) ||
          (s.fin ? this.hasColLenAccess(s.fin) : false)
        )
      default:
        return false
    }
  }

  private makeArrayFromInput(name: string, ty: PType, input: number[], entryBody?: Stmt): JArr {
    if (ty.k === 'array' && ty.of.k === 'array') {
      let values: number[][] | null = null
      if (this.hasCustomStdin) {
        const rowsRaw = this.stdinRaw
          .trim()
          .split(/\r?\n/)
          .map((line) =>
            line
              .trim()
              .split(/[\s,]+/)
              .filter(Boolean)
              .map(Number),
          )
          .filter((r) => r.length > 0)
        if (
          rowsRaw.length > 0 &&
          rowsRaw.every((r) => r.length === rowsRaw[0].length && r.every((x) => Number.isFinite(x)))
        ) {
          values = rowsRaw
        }
      }
      if (!values) {
        const useRect = entryBody ? this.hasColLenAccess(entryBody) : false
        let rows = 3
        let cols = 4
        if (useRect) {
          if (input.length === 6) {
            rows = 2
            cols = 3
          } else if (input.length === 8) {
            rows = 2
            cols = 4
          } else if (input.length === 4) {
            rows = 2
            cols = 2
          } else if (input.length === 9) {
            rows = 3
            cols = 3
          } else if (input.length === 16) {
            rows = 4
            cols = 4
          } else {
            rows = 3
            cols = 4
          }
        } else {
          const side = Math.max(2, Math.min(4, Math.floor(Math.sqrt(Math.max(4, input.length)))))
          rows = side
          cols = side
        }
        const src = input.length ? input : [1, 2, 3, 4, 5, 6]
        values = Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (_, c) => src[(r * cols + c) % src.length]),
        )
      }
      const rows = values.length
      const cols = values[0].length
      const h = this.t.matrix(name, rows, cols, { label: `${name}（输入矩阵）`, values })
      const rowType = ty.of
      return {
        arr: true,
        elems: values.map(
          (row, ri) =>
            ({
              arr: true,
              elems: row.slice(),
              elemType: rowType.of,
              owner: { view: h, r: ri },
            }) as JArr,
        ),
        elemType: rowType,
        view: h,
        viewKind: 'matrix',
        rows,
        cols,
      }
    }
    const handle = this.t.array(name, input.slice(), { label: `${name}（输入数组）` })
    const a: JArr = { arr: true, elems: handle.a as JVal[], elemType: ty, view: handle, viewKind: 'array' }
    return a
  }

  private makeCharArrayFromInput(name: string, ty: PType): JArr {
    if (ty.k === 'array' && ty.of.k === 'array') {
      const lines = this.hasCustomStdin
        ? this.stdinRaw
            .trim()
            .split(/\r?\n/)
            .map((l) => l.trim().split(''))
            .filter((r) => r.length > 0)
        : [
            ['1', '1', '0', '0'],
            ['1', '1', '0', '0'],
            ['0', '0', '1', '0'],
            ['0', '0', '0', '1'],
          ]
      const rows = lines.length
      const cols = lines[0]?.length ?? 1
      const h = this.t.matrix(name, rows, cols, { label: `${name}（字符矩阵）`, values: lines })
      return {
        arr: true,
        elems: lines.map(
          (row, ri) =>
            ({
              arr: true,
              elems: row,
              elemType: { k: 'prim', name: 'char' },
              owner: { view: h, r: ri },
            }) as JArr,
        ),
        elemType: ty.of,
        view: h,
        viewKind: 'matrix',
        rows,
        cols,
      }
    }
    const chars = this.hasCustomStdin ? this.stdinRaw.trim().split('') : ['h', 'e', 'l', 'l', 'o']
    const handle = this.t.array(name, chars.slice(), { label: `${name}（字符数组）` })
    return { arr: true, elems: handle.a as JVal[], elemType: ty, view: handle, viewKind: 'array' }
  }

  /** 参数默认值：0 / false / 定长数组 / 空容器 / null */
  private defaultFor(pt: PType, sizeHint: number): JVal {
    if (pt.k === 'prim') return pt.name === 'boolean' ? false : 0
    if (pt.k === 'string') return this.hasCustomStdin ? this.stdinRaw.trim() : '([]){}'
    if (pt.k === 'array') {
      if (pt.of.k === 'array') {
        const s = Math.max(2, Math.min(4, sizeHint))
        return this.makeArray(pt.of.of, [s, s], 1)
      }
      return this.makeArray(pt.of, [sizeHint], 1)
    }
    if (pt.k === 'list') return { list: true, items: [], elemType: pt.of, kind: pt.kind } as JList
    return null
  }

  /* ------------------------------ 作用域 ------------------------------ */

  private push() {
    this.scopes.push({ vars: new Map(), types: new Map() })
  }
  private pop() {
    this.scopes.pop()
  }
  private declare(name: string, type: PType, val: JVal) {
    const s = this.scopes[this.scopes.length - 1]
    s.vars.set(name, val)
    s.types.set(name, type)
  }
  /**
   * 数组声明却用标量初始化时给出可操作诊断。
   * 典型触发：int[] a = sc.nextInt() —— 把「read 一个 token」误当成「read 整个数组」。
   */
  private arrayInitHint(name: string, type: { k: 'array'; of: PType }, init: Expr | null, v: JVal): string {
    const want = primName(type)
    const reader = this.singleTokenReaderOf(init)
    const head = reader
      ? `类型不匹配：变量 "${name}" 声明为 ${want}，但 ${reader} 每次只读取一个元素（本次得到 ${show(v)}），不能当作数组`
      : `类型不匹配：变量 "${name}" 声明为 ${want}，但初值是 ${show(v)}（${valKind(v)}），不是数组`
    const out = [head]
    if (type.of.k !== 'array') {
      const elem = primName(type.of)
      out.push(
        `读入整个数组请先读长度再逐个读取：`,
        `    int n = sc.nextInt();`,
        `    ${want} ${name} = new ${elem}[n];`,
        `    for (int i = 0; i < n; i++) ${name}[i] = sc.nextInt();`,
        `或改用入口 static void solve(${want} ${name})，由「输入」面板直接注入数组（推荐）`,
      )
    } else {
      out.push(`多维数组请用 new ${want.slice(0, want.length - 2)}[n][] 逐层创建，或直接写字面量 { ... }`)
    }
    return out.join('\n')
  }
  /** 识别 nextInt()/readLine() 这类「只读一个 token」的调用，用于给出针对性诊断 */
  private singleTokenReaderOf(e: Expr | null): string | null {
    if (!e || e.k !== 'call' || e.callee.k !== 'member') return null
    const m = e.callee
    if (!SINGLE_TOKEN_READERS.has(m.name)) return null
    return `${m.obj.k === 'id' ? m.obj.name : 'sc'}.${m.name}()`
  }
  /** 不抛异常的查找：snapVars 热路径专用（Math/quickSort 等方法名不在作用域表，绝不能高频抛 Error） */
  private tryLookup(name: string): { hit: true; val: JVal } | { hit: false } {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const s = this.scopes[i]
      if (s.vars.has(name)) return { hit: true, val: s.vars.get(name) as JVal }
    }
    const recv = this.currentThis()
    if (recv && recv.fields.has(name)) return { hit: true, val: recv.fields.get(name) as JVal }
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const cn = this.scopes[i].cls
      if (!cn) continue
      const m = this.statics.get(cn)
      if (m?.has(name)) return { hit: true, val: m.get(name) as JVal }
    }
    if (this.globalStatics.has(name)) return { hit: true, val: this.globalStatics.get(name) as JVal }
    return { hit: false }
  }
  /** 内置类的静态字段：Integer.MAX_VALUE / System.in 等；未命中返回 NOT_HANDLED */
  private staticFieldOf(cls: string, name: string): JVal | typeof NOT_HANDLED {
    const st = this.statics.get(cls)
    if (st?.has(name)) return st.get(name) as JVal
    if (cls === 'Integer' && name === 'MAX_VALUE') return 2147483647
    if (cls === 'Integer' && name === 'MIN_VALUE') return -2147483648
    if (cls === 'Long' && name === 'MAX_VALUE') return 9223372036854775807
    if (cls === 'Long' && name === 'MIN_VALUE') return -9223372036854775807
    if (cls === 'Double' && name === 'MAX_VALUE') return 1.7976931348623157e308
    if (cls === 'Double' && name === 'MIN_VALUE') return 5e-324
    if (cls === 'System' && name === 'in') return { sysIn: true } as JSysIn
    if (cls === 'System' && (name === 'out' || name === 'err')) return { writer: true } as JWriter
    return NOT_HANDLED
  }
  private lookup(name: string, line = 1): JVal {
    const r = this.tryLookup(name)
    if (!r.hit) throw new JavaError(`未定义的变量 "${name}"`, line)
    return r.val
  }
  /** 最近的 this 接收者（从内层作用域向外找） */
  private currentThis(): JObj | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const v = this.scopes[i].vars.get('this')
      if (v !== undefined && isObj(v)) return v
    }
    return undefined
  }
  private lookupType(name: string): PType | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const s = this.scopes[i]
      if (s.types.has(name)) return s.types.get(name)
    }
    return undefined
  }
  private assignVar(name: string, v: JVal, line = 1) {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const s = this.scopes[i]
      if (s.vars.has(name)) {
        s.vars.set(name, v)
        return
      }
    }
    const recv = this.currentThis()
    if (recv) {
      recv.fields.set(name, v)
      return
    }
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const cn = this.scopes[i].cls
      if (!cn) continue
      const m = this.statics.get(cn)
      if (m?.has(name)) {
        m.set(name, v)
        return
      }
    }
    if (this.globalStatics.has(name)) {
      this.globalStatics.set(name, v)
      return
    }
    throw new JavaError(`未定义的变量 "${name}"`, line)
  }

  /* --------------------------- 变量快照（行尾内嵌） --------------------------- */

  /** 语句 → 该行引用的变量名（不含 body 块——块内语句各自发快照） */
  private stmtIdsCache = new WeakMap<Stmt, string[]>()
  /** 循环头变量栈：循环体内每条语句的快照附带 i/n 等头变量，让演变逐帧可见 */
  private loopIds: string[][] = []
  /** 静默执行标记：quiet 期间 execStmt 不发 line/快照（如 for 的 init，避免首圈连发） */
  private quietLine = false

  private collectExprIds(e: Expr, out: Set<string>): void {
    switch (e.k) {
      case 'id':
        out.add(e.name)
        return
      case 'bin':
        this.collectExprIds(e.l, out)
        this.collectExprIds(e.r, out)
        return
      case 'un':
        this.collectExprIds(e.e, out)
        return
      case 'assign':
        this.collectExprIds(e.target, out)
        this.collectExprIds(e.value, out)
        return
      case 'ternary':
        this.collectExprIds(e.c, out)
        this.collectExprIds(e.a, out)
        this.collectExprIds(e.b, out)
        return
      case 'index':
        this.collectExprIds(e.arr, out)
        this.collectExprIds(e.idx, out)
        return
      case 'member':
        this.collectExprIds(e.obj, out)
        return
      case 'call':
        this.collectExprIds(e.callee, out)
        for (const a of e.args) this.collectExprIds(a, out)
        return
      case 'newArr':
        for (const d of e.dims) this.collectExprIds(d, out)
        return
      case 'newList':
        for (const a of e.args) this.collectExprIds(a, out)
        return
      case 'newObj':
        for (const a of e.args) this.collectExprIds(a, out)
        return
      case 'instanceof':
        this.collectExprIds(e.e, out)
        return
      case 'cast':
        this.collectExprIds(e.e, out)
        return
      case 'arrlit':
        for (const it of e.items) this.collectExprIds(it, out)
        return
      default:
        return // 字面量 / lambda（独立作用域）
    }
  }

  private collectStmtIds(s: Stmt, out: Set<string>): void {
    switch (s.k) {
      case 'var':
        for (const it of s.items) if (it.init) this.collectExprIds(it.init, out)
        return
      case 'expr':
        this.collectExprIds(s.e, out)
        return
      case 'if':
        this.collectExprIds(s.c, out)
        return
      case 'while':
      case 'do':
        this.collectExprIds(s.c, out)
        return
      case 'for':
        if (s.c) this.collectExprIds(s.c, out)
        for (const u of s.upd) this.collectExprIds(u, out)
        return
      case 'foreach':
        this.collectExprIds(s.it, out)
        return
      case 'switch':
        this.collectExprIds(s.disc, out)
        return
      case 'throw':
        this.collectExprIds(s.e, out)
        return
      case 'return':
        if (s.e) this.collectExprIds(s.e, out)
        return
      default:
        return // block（块内各自发）/ try / break / continue
    }
  }

  private stmtRefIds(s: Stmt): string[] {
    let ids = this.stmtIdsCache.get(s)
    if (!ids) {
      const set = new Set<string>()
      this.collectStmtIds(s, set)
      ids = [...set]
      this.stmtIdsCache.set(s, ids)
    }
    return ids
  }

  /** 当前语句可见的全部变量：局部链（内层优先）→ this 字段 → 所属类 statics → 全局常量 */
  /** 每条语句执行前发出快照：行内引用 + 循环头变量，按名字反查作用域（tryLookup 零异常，不做全量拷贝） */
  private snapVars(s: Stmt): void {
    if (s.k === 'block') return
    const names = new Set<string>(this.stmtRefIds(s))
    for (const frame of this.loopIds) for (const n of frame) names.add(n)
    const m: Record<string, string> = {}
    for (const name of names) {
      const r = this.tryLookup(name)
      if (!r.hit) continue // 方法名/Math 等不在作用域表的标识符：静默跳过
      m[name] = fmtBrief(r.val)
    }
    if (Object.keys(m).length) this.t.vars(m)
  }

  /* -------------------------- 引用结构自动成像 -------------------------- */

  /** 作用域里所有可作根的引用（同名去重，按内层→外层顺序） */
  private structRoots(): { name: string; v: JObj }[] {
    const out: { name: string; v: JObj }[] = []
    const seen = new Set<JObj>()
    const add = (name: string, v: JVal) => {
      if (name === 'this' || !isObj(v) || seen.has(v)) return
      if (v.cls !== this.linkCls && v.cls !== this.treeCls) return
      seen.add(v)
      out.push({ name, v })
    }
    for (const sc of this.scopes) for (const [k, v] of sc.vars) add(k, v)
    const recv = this.currentThis()
    if (recv) for (const [k, v] of recv.fields) add(k, v)
    for (const [, m] of this.statics) for (const [k, v] of m) add(k, v)
    for (const [k, v] of this.globalStatics) add(k, v)
    return out
  }

  private static readonly ROOTISH = /^(head|root|list|l|h)$/i

  private syncStructViews(): void {
    if (this.edgeCls) this.syncGraphEdges()
    if (!this.linkCls && !this.treeCls) return
    const cands = this.structRoots()
    if (!cands.length) return
    if (this.linkCls) {
      const ll = cands.filter((c) => c.v.cls === this.linkCls)
      if (ll.length) this.syncLinked(ll)
    }
    if (this.treeCls) {
      const tr = cands.filter((c) => c.v.cls === this.treeCls)
      if (tr.length) this.syncTree(tr)
    }
  }

  /** Edge 边集自动成像：若不存在二维矩阵视图，则把 Edge 集合画成图视图，并高亮当前活跃边 */
  private syncGraphEdges(): void {
    if (!this.edgeCls) return
    if (!this.grH && this.t.specs.some((s) => s.kind === 'matrix')) return

    const readEdge = (o: JObj): { u: string; v: string; w?: number } | null => {
      const uVal = o.fields.get('u') ?? o.fields.get('from')
      const vVal = o.fields.get('v') ?? o.fields.get('to')
      if (uVal === undefined || vVal === undefined || uVal === null || vVal === null) return null
      const wVal = o.fields.get('w') ?? o.fields.get('weight')
      const w = typeof wVal === 'number' && Number.isFinite(wVal) ? wVal : undefined
      return { u: show(uVal), v: show(vVal), w }
    }

    const collected: { u: string; v: string; w?: number }[] = []
    const collectFrom = (v: JVal) => {
      if (isList(v)) {
        for (const it of v.items) {
          if (isObj(it) && it.cls === this.edgeCls) {
            const e = readEdge(it)
            if (e) collected.push(e)
          }
        }
      } else if (isArr(v)) {
        for (const it of v.elems) {
          if (isObj(it as JVal) && (it as JObj).cls === this.edgeCls) {
            const e = readEdge(it as JObj)
            if (e) collected.push(e)
          }
        }
      }
    }
    for (const sc of this.scopes) for (const [, v] of sc.vars) collectFrom(v)

    if (collected.length >= 2 && collected.length <= 60 && collected.length !== this.grEdges.length) {
      const names: string[] = []
      for (const e of collected) {
        if (!names.includes(e.u)) names.push(e.u)
        if (!names.includes(e.v)) names.push(e.v)
      }
      if (names.length >= 2 && names.length <= 26) {
        const cx = 200
        const cy = 165
        const R = 125
        const nodes: GNode[] = names.map((nm, i) => {
          const ang = (i / names.length) * Math.PI * 2 - Math.PI / 2
          return {
            id: nm,
            label: nm,
            x: Math.round(cx + R * Math.cos(ang)),
            y: Math.round(cy + R * Math.sin(ang)),
          }
        })
        const edges: GEdge[] = collected.map((e) => ({ from: e.u, to: e.v, w: e.w, dir: true }))
        this.grEdges = edges.map((e) => ({ from: String(e.from), to: String(e.to) }))
        if (!this.grH) {
          this.grH = this.t.graph('gr', nodes, edges, { label: '图（Edge 自动成像）' })
        } else {
          this.grH.setGraph(nodes, edges)
        }
      }
    }

    if (!this.grH) return
    let activeEdge: { u: string; v: string } | null = null
    for (let i = this.scopes.length - 1; i >= 0 && !activeEdge; i--) {
      for (const [k, v] of this.scopes[i].vars) {
        if (k === 'this') continue
        if (isObj(v) && v.cls === this.edgeCls) {
          const e = readEdge(v)
          if (e && this.grEdges.some((ge) => ge.from === e.u && ge.to === e.v)) {
            activeEdge = { u: e.u, v: e.v }
            break
          }
        }
      }
    }
    const sig = activeEdge ? `${activeEdge.u}->${activeEdge.v}` : ''
    if (sig !== this.lastGrActive) {
      this.grH.unhi({ edges: true })
      this.grH.unhi()
      if (activeEdge) {
        this.grH.est(activeEdge.u, activeEdge.v, 'active')
        this.grH.nst([activeEdge.u, activeEdge.v], 'active')
      }
      this.lastGrActive = sig
    }
  }

  private chainOf(r: JObj): JObj[] {
    const out: JObj[] = []
    const seen = new Set<JObj>()
    let cur: JVal = r
    while (isObj(cur) && cur.cls === this.linkCls && !seen.has(cur) && out.length < 80) {
      seen.add(cur)
      out.push(cur)
      cur = cur.fields.get('next') ?? null
    }
    return out
  }

  private syncLinked(cands: { name: string; v: JObj }[]): void {
    // 合并**所有活跃引用**可达的结点：反转链表时 head / prev / cur / nxt 各自牵着一段，
    // 只画其中最长的一条会把另外几段当成「掉链」删掉——画面会在循环里坍缩成一个孤立点。
    const nodes: JObj[] = []
    const seen = new Set<JObj>()
    const ptrOf = new Map<string, JObj>() // 变量名 → 它指向的结点
    for (const c of cands) {
      const chain = this.chainOf(c.v)
      if (!chain.length) continue
      ptrOf.set(c.name, c.v)
      for (const o of chain) {
        if (seen.has(o)) continue
        seen.add(o)
        nodes.push(o)
      }
    }
    if (!nodes.length) return
    const idx = new Map(nodes.map((o, i) => [o, i]))
    // 签名带对象身份：交换两个同值结点（值串相同）也必须重绘
    const sig =
      nodes
        .map((o) => {
          const nx = o.fields.get('next')
          const ni = isObj(nx) && idx.has(nx) ? idx.get(nx) : null
          return `${this.structSerial(o)}:${String(o.fields.get('val'))}>${ni ?? '-'}`
        })
        .join('|') +
      '#' +
      [...ptrOf].map(([n, o]) => `${n}=${this.structSerial(o)}`).join(',')
    if (sig === this.lastLlSig) return
    this.lastLlSig = sig

    const h = (this.llH ??= this.t.linked('ll', { label: '链表（自动成像）' }))
    const ids: number[] = []
    for (const o of nodes) {
      let id = this.llIds.get(o)
      const val = (o.fields.get('val') ?? 0) as Value
      if (id === undefined) {
        id = h.node(val) as number
        this.llIds.set(o, id)
        this.llVals.set(o, val)
      } else if (this.llVals.get(o) !== val) {
        h.setVal(id, val)
        this.llVals.set(o, val)
      }
      ids.push(id)
    }
    for (let i = 0; i < nodes.length; i++) {
      const nx = nodes[i].fields.get('next')
      const ni = isObj(nx) && idx.has(nx) ? ids[idx.get(nx) as number] : null
      h.setNext(ids[i], ni)
    }
    // 头指针：优先 head/root 这类惯用名，否则取第一个活跃引用
    const rootName =
      cands.find((c) => Interp.ROOTISH.test(c.name) && ptrOf.has(c.name))?.name ??
      ([...ptrOf.keys()][0] as string | undefined)
    const rootObj = rootName ? ptrOf.get(rootName) : undefined
    h.head(rootObj ? (this.llIds.get(rootObj) as number) : ids[0])
    // 变量名直接标到结点上：prev / cur / nxt 一眼可见，逐帧反转才看得懂
    for (const [n, o] of ptrOf) {
      const id = this.llIds.get(o)
      if (id !== undefined) h.ptr(n, id)
    }
    // 已离开作用域（或已指向别处）的变量：清掉指针标注，避免残留误导
    for (const n of this.llPtrNames) {
      if (!ptrOf.has(n)) h.ptr(n, null)
    }
    this.llPtrNames = new Set(ptrOf.keys())
    // 只删「所有活跃引用都到不了」的结点（真正被摘掉的那些）
    for (const [o, id] of [...this.llIds]) {
      if (seen.has(o)) continue
      h.del(id)
      this.llIds.delete(o)
      this.llVals.delete(o)
    }
  }

  /** 对象身份 → 稳定序号（只用于结构签名，不参与渲染） */
  private structSerial(o: JObj): number {
    let s = this.structSeqs.get(o)
    if (s === undefined) {
      s = this.structSeqs.size + 1
      this.structSeqs.set(o, s)
    }
    return s
  }

  private treeWalk(r: JObj): JObj[] {
    const out: JObj[] = []
    const seen = new Set<JObj>()
    const q: JObj[] = [r]
    while (q.length && out.length < 63) {
      const o = q.shift() as JObj
      if (seen.has(o)) continue
      seen.add(o)
      out.push(o)
      for (const k of ['left', 'right']) {
        const c = o.fields.get(k)
        if (isObj(c) && c.cls === this.treeCls) q.push(c)
      }
    }
    return out
  }

  private syncTree(cands: { name: string; v: JObj }[]): void {
    let best: { name: string; nodes: JObj[] } | null = null
    for (const c of cands) {
      const nodes = this.treeWalk(c.v)
      if (!nodes.length) continue
      const pref = Interp.ROOTISH.test(c.name)
      const bestPref = best ? Interp.ROOTISH.test(best.name) : false
      if (!best || (pref && !bestPref) || (pref === bestPref && nodes.length > best.nodes.length)) {
        best = { name: c.name, nodes }
      }
    }
    if (!best) return
    const nodes = best.nodes
    const idx = new Map(nodes.map((o, i) => [o, i]))
    const sig = nodes
      .map((o) => {
        const L = o.fields.get('left')
        const R = o.fields.get('right')
        const li = isObj(L) && idx.has(L) ? idx.get(L) : null
        const ri = isObj(R) && idx.has(R) ? idx.get(R) : null
        return `${String(o.fields.get('val'))}:${li ?? '-'},${ri ?? '-'}`
      })
      .join('|')
    if (sig === this.lastTrSig) return
    this.lastTrSig = sig

    const h = (this.trH ??= this.t.tree('tr', { label: '二叉树（自动成像）' }))
    const ids: number[] = []
    for (const o of nodes) {
      let id = this.trIds.get(o)
      const val = (o.fields.get('val') ?? 0) as Value
      if (id === undefined) {
        id = h.node(val) as number
        this.trIds.set(o, id)
        this.trVals.set(o, val)
      } else if (this.trVals.get(o) !== val) {
        h.setVal(id, val)
        this.trVals.set(o, val)
      }
      ids.push(id)
    }
    for (let i = 0; i < nodes.length; i++) {
      const L = nodes[i].fields.get('left')
      const R = nodes[i].fields.get('right')
      const li = isObj(L) && idx.has(L) ? ids[idx.get(L) as number] : null
      const ri = isObj(R) && idx.has(R) ? ids[idx.get(R) as number] : null
      h.setLeft(ids[i], li)
      h.setRight(ids[i], ri)
    }
    h.root(ids[0])
    // 与链表一致：脱离根的子树的结点要删掉，否则残留成「幽灵子树」
    const alive = new Set(nodes)
    for (const [o, id] of [...this.trIds]) {
      if (alive.has(o)) continue
      h.del(id)
      this.trIds.delete(o)
      this.trVals.delete(o)
    }
  }

  /* ------------------------------ 执行语句 ---------------------------- */

  /** 循环头变量压栈执行 fn（body 内语句快照附带 i/n 等头变量）；Sig 穿过时 finally 保证弹栈 */
  private withLoop<T>(ids: string[], fn: () => T): T {
    this.loopIds.push(ids)
    try {
      return fn()
    } finally {
      this.loopIds.pop()
    }
  }

  private exprIds(e: Expr): string[] {
    const set = new Set<string>()
    this.collectExprIds(e, set)
    return [...set]
  }

  execStmt(s: Stmt): void {
    this.execStmtInner(s)
    // 每条语句执行后同步引用结构视图（链表反转、二叉树递归会逐帧生长）
    this.syncStructViews()
  }

  private execStmtInner(s: Stmt): void {
    if (++this.steps > MAX_STEPS) {
      throw new JavaError(
        `执行步数超过 ${MAX_STEPS.toLocaleString()} 上限，可能存在死循环`,
        'line' in s ? s.line : 1,
      )
    }
    // 统一「先亮行、后发快照」：vars 快照发出时 meta.line 已指向本语句行，
    // 渲染层用 varsLine === line 精确匹配悬挂子行，避免快照停留在错误行。
    // 循环语句（while/do/for/foreach）跳过外层预发射——由循环内部每圈条件重判时发射，
    // 否则首圈会连发 2~3 条同行 line（单步顿挫 + 热度虚高）
    const isLoop = s.k === 'while' || s.k === 'do' || s.k === 'for' || s.k === 'foreach'
    if (!isLoop && s.k !== 'block' && !this.quietLine) {
      this.t.line('line' in s ? s.line : 1)
      this.snapVars(s)
    }
    switch (s.k) {
      case 'block': {
        this.push()
        try {
          for (const b of s.body) this.execStmt(b)
        } finally {
          this.pop()
        }
        return
      }
      case 'var': {

        for (const it of s.items) {
          this.hint = it.name
          const v = it.init ? this.eval(it.init) : defaultValue(s.type)
          this.hint = ''
          if (s.type.k === 'array' && !it.init && !isArr(v)) {
            this.declare(it.name, s.type, null)
          } else if (s.type.k === 'array' && it.init && v !== null && v !== undefined && !isArr(v)) {
            // 数组声明 + 标量初值：Java 里除 null 外没有合法写法。
            // 必须就地拦截，否则错误会延后到 a.length 处报成「不支持的成员访问」，
            // 把「类型不匹配」误判成「语法不支持」，掩盖真实原因且行号偏移。
            throw new JavaError(this.arrayInitHint(it.name, s.type, it.init, v), s.line)
          } else if (
            s.type.k === 'array' &&
            s.type.of.k === 'array' &&
            it.init?.k === 'newArr' &&
            it.init.dims.length === 1 &&
            it.init.of.k !== 'array'
          ) {
            // int[][] g = new int[3]：外层声明两维，右侧只建了一维。
            // 若放过，错误会延后到 g[0].length 才报「该表达式不是数组」，掩盖真实原因。
            throw new JavaError(
              `类型不匹配：变量 "${it.name}" 声明为 ${primName(s.type)}，但右侧 new 只创建了一维数组\n` +
                `多维数组请写 new ${primName(it.init.of)}[n][] 逐层创建，或直接使用字面量 { ... }`,
              s.line,
            )
          } else {
            this.declare(it.name, s.type, v)
          }
        }
        return
      }
      case 'expr': {

        this.eval(s.e)
        return
      }
      case 'if': {

        const c = this.eval(s.c)
        if (truthy(c)) this.execStmt(s.t)
        else if (s.f) this.execStmt(s.f)
        return
      }
      case 'while': {

        return this.withLoop(this.exprIds(s.c), () => {
          // 每圈条件重判前回踩循环头：line + 快照（值未变时 vars 自动去重跳过）
          for (;;) {
            this.t.line(s.line)
            this.snapVars(s)
            if (!truthy(this.eval(s.c))) break
            try {
              this.execStmt(s.body)
            } catch (e) {
              if (e instanceof BreakSig && (!e.label || e.label === s.label)) break
              if (e instanceof ContinueSig && (!e.label || e.label === s.label)) continue
              throw e
            }
            if (++this.steps > MAX_STEPS) throw new JavaError('循环执行次数超出上限', s.line)
          }
        })
      }
      case 'do': {

        return this.withLoop(this.exprIds(s.c), () => {
          do {
            try {
              this.execStmt(s.body)
            } catch (e) {
              if (e instanceof BreakSig && (!e.label || e.label === s.label)) break
              if (e instanceof ContinueSig && (!e.label || e.label === s.label)) continue
              throw e
            }
            this.t.line(s.line) // 尾判前回踩循环头
            this.snapVars(s)
          } while (truthy(this.eval(s.c)))
        })
      }
      case 'for': {

        this.push()
        this.loopIds.push([
          ...(s.c ? this.exprIds(s.c) : []),
          ...s.upd.flatMap((u) => this.exprIds(u)),
        ])
        try {
          // init 静默执行：for 行的 line/快照由每圈条件重判时发，避免首圈连发
          if (s.init) {
            this.quietLine = true
            try {
              this.execStmt(s.init)
            } finally {
              this.quietLine = false
            }
          }
          for (;;) {
            this.t.line(s.line) // 每圈条件重判前回踩循环头
            this.snapVars(s)
            if (s.c && !truthy(this.eval(s.c))) break
            try {
              this.execStmt(s.body)
            } catch (e) {
              if (e instanceof BreakSig && (!e.label || e.label === s.label)) break
              if (e instanceof ContinueSig && (!e.label || e.label === s.label)) {
                // fallthrough to update
              } else throw e
            }
            for (const u of s.upd) this.eval(u)
            if (++this.steps > MAX_STEPS) throw new JavaError('循环执行次数超出上限', s.line)
          }
        } finally {
          this.loopIds.pop()
          this.pop()
        }
        return
      }
      case 'foreach': {

        const it = this.eval(s.it)
        let seq: JVal[] = []
        if (isArr(it)) seq = it.elems as JVal[]
        else if (isList(it)) seq = it.items
        else throw new JavaError('for-each 只能遍历数组或 List', s.line)
        this.push()
        this.loopIds.push([...this.exprIds(s.it), s.name])
        try {
          for (const v of seq) {
            this.declare(s.name, s.type, v)
            this.t.line(s.line) // 每轮绑定新值后回踩循环头
            this.snapVars(s)
            try {
              this.execStmt(s.body)
            } catch (e) {
              if (e instanceof BreakSig && (!e.label || e.label === s.label)) break
              if (e instanceof ContinueSig && (!e.label || e.label === s.label)) continue
              throw e
            }
          }
        } finally {
          this.loopIds.pop()
          this.pop()
        }
        return
      }
      case 'return': {

        throw new ReturnSig(s.e ? this.eval(s.e) : null)
      }
      case 'switch': {

        return this.withLoop(this.exprIds(s.disc), () => {
          const dv = this.eval(s.disc)
          const cases = s.cases
          let start = -1
          for (let i = 0; i < cases.length; i++) {
            const c = cases[i]
            if (c.match === null) continue
            const mv = this.eval(c.match)
            const eq =
              typeof dv === 'string' || typeof mv === 'string' || typeof mv === 'number' && typeof dv === 'number'
                ? show(dv) === show(mv)
                : dv === mv
            if (eq) {
              start = i
              break
            }
          }
          if (start < 0) start = cases.findIndex((c) => c.match === null)
          if (start < 0) return
          this.push()
          try {
            for (let i = start; i < cases.length; i++) {
              for (const st of cases[i].body) this.execStmt(st)
            }
          } catch (e) {
            if (e instanceof BreakSig && (!e.label || e.label === s.label)) {
              return // fallthrough pop 在 finally
            }
            throw e
          } finally {
            this.pop()
          }
        })
      }
      case 'throw': {

        const v = this.eval(s.e)
        if (isObj(v)) {
          const msg = v.fields.get('message')
          throw new ThrowSig(msg !== undefined && msg !== null ? show(msg) : v.cls)
        }
        throw new ThrowSig(show(v))
      }
      case 'try': {

        let pending: unknown = undefined
        try {
          this.execStmt(s.body)
        } catch (err) {
          const catchable = err instanceof ThrowSig || err instanceof JavaError
          if (!catchable || !s.catches.length) pending = err
          else {
            const msg =
              err instanceof ThrowSig
                ? err.message
                : err instanceof Error
                  ? err.message
                  : String(err)
            let handled = false
            for (const c of s.catches) {
              if (handled) break
              this.push()
              try {
                this.declare(c.varName, { k: 'obj', name: 'Exception' }, msg)
                this.execStmt(c.body)
                handled = true
              } finally {
                this.pop()
              }
            }
            if (!handled) pending = err
          }
        }
        // finally 永远执行；若 catch 内又抛异常，先跑 finally 再抛出
        if (s.fin) {
          try {
            this.push()
            this.execStmt(s.fin)
          } finally {
            this.pop()
          }
        }
        if (pending !== undefined) throw pending
        return
      }
      case 'break': {

        throw new BreakSig(s.label)
      }
      case 'continue': {

        throw new ContinueSig(s.label)
      }
    }
  }

  /* ------------------------------ 求值 -------------------------------- */

  eval(e: Expr): JVal {
    switch (e.k) {
      case 'num':
        return e.v
      case 'bool':
        return e.v
      case 'str':
        return e.v
      case 'chr':
        return e.v
      case 'null':
        return null
      case 'id': {
        if (
          e.name === 'Integer' ||
          e.name === 'Long' ||
          e.name === 'Double' ||
          e.name === 'Math' ||
          e.name === 'System' ||
          e.name === 'Arrays' ||
          e.name === 'String' ||
          e.name === 'Character' ||
          e.name === 'List' ||
          e.name === 'Collections' ||
          e.name === 'Comparator'
        ) {
          return e.name as unknown as JVal
        }
        return this.lookup(e.name, e.line)
      }
      case 'index': {
        const base = this.eval(e.arr)
        const i = Math.trunc(toNum(this.eval(e.idx)))
        if (!isArr(base)) throw new JavaError('对非数组使用了下标访问', e.line)
        if (i < 0 || i >= base.elems.length)
          throw new JavaError(`数组下标越界：${i}（长度 ${base.elems.length}）`, e.line)
        if (base.view && base.viewKind === 'array') {
          ;(base.view as ArrayH).hi(i, 'cmp')
        }
        if (base.owner) base.owner.view.hi(base.owner.r, i, 'cmp')
        return base.elems[i] as JVal
      }
      case 'member': {
        // 全限定类名：java.lang.Integer.MAX_VALUE / java.util.Arrays.toString
        // 不先折叠，首段 java 就会被当成变量去查，报「未定义的变量 "java"」
        if (e.obj.k !== 'id') {
          const path = dottedPathOf(e)
          const sp = path ? splitStaticPath(path) : null
          if (sp && sp.rest && !sp.rest.includes('.')) {
            const sv = this.staticFieldOf(sp.cls, sp.rest)
            if (sv !== NOT_HANDLED) return sv
            throw new JavaError(`${sp.cls} 没有静态字段 "${sp.rest}"`, e.line)
          }
        }
        if (e.obj.k === 'id') {
          // 用户类静态字段（PrimAlgorithm.INF）与内置静态字段（Integer.MAX_VALUE / System.in）
          const sv = this.staticFieldOf(e.obj.name, e.name)
          if (sv !== NOT_HANDLED) return sv
        }
        const obj = this.eval(e.obj)
        if (e.name === 'length') {
          if (isArr(obj)) return obj.elems.length
          if (typeof obj === 'string') return obj.length
          if (isSb(obj)) return obj.s.length
          if (isList(obj)) return obj.items.length
          // 接收者不是任何容器：点明「不是数组 + 当前实际值」，
          // 而不是笼统的「不支持的成员访问」——后者会让人误以为语法不受支持
          const who = e.obj.k === 'id' ? `变量 "${e.obj.name}"` : '该表达式'
          throw new JavaError(
            `${who} 不是数组（当前值 ${fmtBrief(obj)}，类型 ${valKind(obj)}），没有 .length\n` +
              `数组长度用 .length；ArrayList 用 .size()`,
            e.line,
          )
        }
        // 用户类实例：读字段
        if (isObj(obj)) {
          if (obj.fields.has(e.name)) return obj.fields.get(e.name) as JVal
          throw new JavaError(`类 ${obj.cls} 没有字段 "${e.name}"`, e.line)
        }
        throw new JavaError(`不支持的成员访问 ".${e.name}"`, e.line)
      }
      case 'un': {
        if (e.op === '!') return !truthy(this.eval(e.e))
        if (e.op === '-') return -toNum(this.eval(e.e))
        if (e.op === '+') return toNum(this.eval(e.e))
        if (e.op === '~') return ~toNum(this.eval(e.e))
        if (e.op === '++' || e.op === '--') {
          const cur = toNum(this.eval(e.e))
          const nv = e.op === '++' ? cur + 1 : cur - 1
          this.assignTo(e.e, nv, e.line)
          return e.prefix ? nv : cur
        }
        throw new JavaError(`不支持的运算符 ${e.op}`, e.line)
      }
      case 'cast':
        return e.to.k === 'prim' && e.to.name !== 'boolean'
          ? Math.trunc(toNum(this.eval(e.e)))
          : this.eval(e.e)
      case 'ternary':
        return truthy(this.eval(e.c)) ? this.eval(e.a) : this.eval(e.b)
      case 'assign': {
        if (e.op === '=') {
          // 赋值目标名作为数组视图的标签提示（parent = new int[n] → 视图叫 parent）
          if (e.target.k === 'id') this.hint = e.target.name
          const v = this.eval(e.value)
          this.hint = ''
          this.assignTo(e.target, v, e.line, e.value)
          return v
        }
        const curV = this.eval(e.target)
        const rhsV = this.eval(e.value)
        // Java 的布尔复合赋值：flag |= true 结果仍是 boolean
        if (typeof curV === 'boolean' && typeof rhsV === 'boolean') {
          if (e.op === '|=' || e.op === '&=' || e.op === '^=') {
            const bv = e.op === '|=' ? curV || rhsV : e.op === '&=' ? curV && rhsV : curV !== rhsV
            this.assignTo(e.target, bv, e.line)
            return bv
          }
        }
        const cur = toNum(curV)
        const rhs = toNum(rhsV)
        let nv = 0
        switch (e.op) {
          case '+=':
            nv = cur + rhs
            break
          case '-=':
            nv = cur - rhs
            break
          case '*=':
            nv = cur * rhs
            break
          case '/=':
            nv = Math.trunc(cur / rhs)
            break
          case '%=':
            nv = cur % rhs
            break
          case '&=':
            nv = toNum(cur) & toNum(rhs)
            break
          case '|=':
            nv = toNum(cur) | toNum(rhs)
            break
          case '^=':
            nv = toNum(cur) ^ toNum(rhs)
            break
          case '<<=':
            nv = toNum(cur) << toNum(rhs)
            break
          case '>>=':
            nv = toNum(cur) >> toNum(rhs)
            break
          case '>>>=':
            nv = toNum(cur) >>> toNum(rhs)
            break
          default:
            nv = cur
        }
        this.assignTo(e.target, nv, e.line)
        return nv
      }
      case 'bin': {
        const op = e.op
        if (op === '&&') return truthy(this.eval(e.l)) && truthy(this.eval(e.r))
        if (op === '||') return truthy(this.eval(e.l)) || truthy(this.eval(e.r))
        const a = this.eval(e.l)
        const b = this.eval(e.r)
        if (['<', '>', '<=', '>=', '==', '!='].includes(op)) {
          this.t.cnt('比较')
        }
        switch (op) {
          case '+':
            if (typeof a === 'string' || typeof b === 'string') return show(a) + show(b)
            return toNum(a) + toNum(b)
          case '-':
            return toNum(a) - toNum(b)
          case '*':
            return toNum(a) * toNum(b)
          case '/': {
            const d = toNum(b)
            if (d === 0) throw new JavaError('除数为 0', e.line)
            return Math.trunc(toNum(a) / d)
          }
          case '%': {
            const d = toNum(b)
            if (d === 0) throw new JavaError('取模的除数为 0', e.line)
            return toNum(a) % d
          }
          case '<':
            return toNum(a) < toNum(b)
          case '>':
            return toNum(a) > toNum(b)
          case '<=':
            return toNum(a) <= toNum(b)
          case '>=':
            return toNum(a) >= toNum(b)
          case '==':
            if (typeof a === 'string' || typeof b === 'string') return show(a) === show(b)
            if (isArr(a) || isArr(b)) return a === b
            return a === b
          case '!=':
            if (typeof a === 'string' || typeof b === 'string') return show(a) !== show(b)
            if (isArr(a) || isArr(b)) return a !== b
            return a !== b
          case '&':
            return toNum(a) & toNum(b)
          case '|':
            return toNum(a) | toNum(b)
          case '^':
            return toNum(a) ^ toNum(b)
          case '<<':
            return toNum(a) << toNum(b)
          case '>>':
            return toNum(a) >> toNum(b)
          case '>>>':
            return toNum(a) >>> toNum(b)
        }
        throw new JavaError(`不支持的运算符 ${op}`, e.line)
      }
      case 'arrlit': {
        // 嵌套字面量：内层数组不建视图。必须保存/恢复标志——
        // 内层求值结束时若直接置 false，会把外层的抑制状态也冲掉
        const items = e.items.map((x) => {
          const prev = this.noLitView
          this.noLitView = true
          const v = this.eval(x)
          this.noLitView = prev
          return v
        })
        const nested = items.length > 0 && items.every((x) => isArr(x as JVal))
        // 二维数组字面量 → 矩阵视图（初始值一次性就位）
        if (nested && !this.noLitView) {
          const rowsArr = items as unknown as JArr[]
          const cols = rowsArr[0]?.elems.length ?? 0
          const uniform =
            rowsArr.length > 0 &&
            rowsArr.every(
              (r) => r.elems.length === cols && r.elems.every((x) => typeof x === 'number'),
            )
          // 有名字提示才建视图：q.offer(new int[]{x,y}) 这类临时字面量不该产生视图
          if (uniform && rowsArr.length * cols <= 3000 && this.hint) {
            const values = rowsArr.map((r) => r.elems.map((x) => Number(x)))
            const h = this.t.matrix(`m${this.arrSeq++}`, rowsArr.length, cols, {
              label: this.hint,
              values,
            })
            const out: JArr = {
              arr: true,
              elems: [],
              elemType: { k: 'array', of: { k: 'prim', name: 'int' } },
              view: h,
              viewKind: 'matrix',
              rows: rowsArr.length,
              cols,
            }
            rowsArr.forEach((r, ri) => {
              out.elems.push({
                arr: true,
                elems: r.elems,
                elemType: { k: 'prim', name: 'int' },
                owner: { view: h, r: ri },
              } as JArr)
            })
            return out
          }
        }
        const elemType: PType = nested
          ? { k: 'array', of: { k: 'prim', name: 'int' } }
          : { k: 'prim', name: 'int' }
        const out: JArr = { arr: true, elems: items as JVal[], elemType, viewKind: undefined }
        if (
          !nested &&
          !this.noLitView &&
          this.hint &&
          items.every((x) => typeof x === 'number') &&
          items.length <= 8192
        ) {
          const h = this.t.array(
            `a${this.arrSeq++}`,
            items as number[],
            { label: this.hint, showIndex: items.length <= 64 },
          )
          out.view = h
          out.viewKind = 'array'
          out.elems = h.a as JVal[]
        }
        return out
      }
      case 'newArr': {
        const dims = e.dims.map((d) => Math.trunc(toNum(this.eval(d))))
        return this.makeArray(e.of, dims, e.line)
      }
      case 'newList': {
        if (e.of.k === 'obj' && e.of.name === 'StringBuilder') return { sb: true, s: '' } as JSb
        if (e.of.k === 'map') {
          const mArgs = (e.args ?? []).map((x) => this.eval(x))
          if (isMap(mArgs[0])) {
            return { map: true, entries: mArgs[0].entries.map((e2) => ({ ...e2 })), sorted: e.of.sorted } as JMap
          }
          return { map: true, entries: [], sorted: e.of.sorted } as JMap
        }
        const kind = e.of.k === 'list' ? e.of.kind : undefined
        const args = (e.args ?? []).map((x) => this.eval(x))
        const first = args[0]
        // 拷贝构造：new ArrayList<>(otherListOrArray)
        if (isList(first)) {
          return {
            list: true,
            items: first.items.slice(),
            elemType: e.of,
            kind: kind ?? first.kind,
            cmp: undefined,
          } as JList
        }
        if (isArr(first)) {
          return {
            list: true,
            items: first.elems.slice() as JVal[],
            elemType: e.of,
            kind,
            cmp: undefined,
          } as JList
        }
        // 比较器：new PriorityQueue<>((a, b) -> ...) 或 Collections.reverseOrder()
        let cmp: JLambda | JVal | 'reverse' | null = null
        if (isLambda(first)) cmp = first
        else if (isObj(first)) cmp = first
        else if (first !== null && first !== undefined && typeof first === 'object' && (first as unknown as RevMarker).revOrder)
          cmp = 'reverse'
        return { list: true, items: [], elemType: e.of, kind, cmp } as JList
      }
      case 'lambda': {
        return { lambda: true, params: e.params, body: e.body } as JLambda
      }
      case 'instanceof': {
        const v = this.eval(e.e)
        const tn = e.typeName
        if (isObj(v)) return v.cls === tn || tn === 'Object' || tn.endsWith('Exception') || tn.endsWith('Error')
        if (isArr(v)) return tn === 'Object' || tn === 'int' || tn === 'long' || tn === 'double' || tn === 'char' || tn === 'boolean' || tn === 'String' || tn === 'Integer'
        if (tn === 'String') return typeof v === 'string'
        if (tn === 'Integer') return typeof v === 'number'
        if (tn === 'Object') return v !== null && v !== undefined
        if (isList(v)) return tn === 'List' || tn === 'Object' || tn === 'Deque' || tn === 'Queue'
        if (isMap(v)) return tn === 'Map' || tn === 'Object'
        if (isScanner(v)) return tn === 'Scanner' || tn === 'Object' || tn === 'AutoCloseable' || tn === 'Closeable'
        return false
      }
      case 'newObj': {
        if (e.cls === 'StringBuilder') return { sb: true, s: '' } as JSb
        if (e.cls === 'Scanner') {
          const args = e.args.map((a) => this.eval(a))
          if (typeof args[0] === 'string') {
            return { scanner: true, raw: args[0], pos: 0, autoFallback: false, fallbackIdx: 0, kind: 'scanner' } as JScanner
          }
          if (isScanner(args[0])) return args[0]
          return {
            scanner: true,
            raw: this.stdinRaw,
            pos: 0,
            autoFallback: !this.hasCustomStdin,
            fallbackIdx: 0,
            kind: 'scanner',
          } as JScanner
        }
        if (e.cls === 'InputStreamReader' || e.cls === 'BufferedInputStream' || e.cls === 'StringReader') {
          const args = e.args.map((a) => this.eval(a))
          if (typeof args[0] === 'string') {
            return { scanner: true, raw: args[0], pos: 0, autoFallback: false, fallbackIdx: 0, kind: 'reader' } as JScanner
          }
          if (isScanner(args[0])) return args[0]
          return { sysIn: true } as JSysIn
        }
        if (e.cls === 'BufferedReader') {
          const args = e.args.map((a) => this.eval(a))
          if (isScanner(args[0])) return { ...args[0], kind: 'reader' } as JScanner
          if (typeof args[0] === 'string') {
            return { scanner: true, raw: args[0], pos: 0, autoFallback: false, fallbackIdx: 0, kind: 'reader' } as JScanner
          }
          return {
            scanner: true,
            raw: this.stdinRaw,
            pos: 0,
            autoFallback: !this.hasCustomStdin,
            fallbackIdx: 0,
            kind: 'reader',
          } as JScanner
        }
        if (e.cls === 'StringTokenizer') {
          const args = e.args.map((a) => this.eval(a))
          const raw = typeof args[0] === 'string' ? args[0] : ''
          const delim = typeof args[1] === 'string' ? args[1] : undefined
          return { scanner: true, raw, pos: 0, autoFallback: false, fallbackIdx: 0, kind: 'tokenizer', delim } as JScanner
        }
        if (e.cls === 'PrintWriter' || e.cls === 'BufferedWriter' || e.cls === 'OutputStreamWriter') {
          e.args.forEach((a) => this.eval(a))
          return { writer: true } as JWriter
        }
        // 匿名类：new Comparator<int[]>() {...} —— 以生成的 Anon 名注册
        if (e.anon) {
          this.classMap.set(e.anon.name, e.anon)
          const aArgs = e.args.map((x) => this.eval(x))
          const aObj: JObj = { obj: true, cls: e.anon.name, fields: new Map() }
          for (const f of e.anon.fields) {
            if (f.isStatic) continue
            aObj.fields.set(f.name, f.init ? this.eval(f.init) : defaultValue(f.type))
          }
          const aCtor = e.anon.methods.find((m) => m.ctor && m.params.length === aArgs.length)
          if (aCtor) this.callMethod(aCtor, aArgs, aObj)
          return aObj
        }
        // 内建异常类：RuntimeException("msg") 这类没有用户定义
        if (!this.classMap.has(e.cls) && /Exception|Error|Throwable/.test(e.cls)) {
          const args = e.args.map((x) => this.eval(x))
          const exc: JObj = { obj: true, cls: e.cls, fields: new Map() }
          exc.fields.set('message', args[0] ?? null)
          return exc
        }
        const cls = this.classMap.get(e.cls)
        if (!cls && (e.cls === 'DSU' || e.cls === 'UnionFind')) {
          const args = e.args.map((a) => this.eval(a))
          const rawN = Math.max(1, Math.min(2000, Math.trunc(toNum(args[0] ?? 10))))
          const prevHint = this.hint
          this.hint = 'parent'
          const pArr = this.makeArray({ k: 'prim', name: 'int' }, [rawN], e.line)
          this.hint = prevHint
          for (let i = 0; i < rawN; i++) {
            pArr.elems[i] = i
            if (pArr.view && pArr.viewKind === 'array') (pArr.view as ArrayH).set(i, i)
          }
          const szArr: JArr = { arr: true, elems: new Array(rawN).fill(1), elemType: { k: 'prim', name: 'int' } }
          const obj: JObj = { obj: true, cls: e.cls, fields: new Map() }
          obj.fields.set('__dsu__', true)
          obj.fields.set('parent', pArr)
          obj.fields.set('sz', szArr)
          obj.fields.set('comps', rawN)
          return obj
        }
        if (!cls) throw new JavaError(`不存在类 "${e.cls}"（new 一个未定义的类型）`, e.line)
        const obj: JObj = { obj: true, cls: e.cls, fields: new Map() }
        for (const f of cls.fields) {
          if (f.isStatic) continue // 静态字段已在程序启动时初始化，不属于实例
          obj.fields.set(f.name, f.init ? this.eval(f.init) : defaultValue(f.type))
        }
        const args = e.args.map((a) => this.eval(a))
        const ctor = cls.methods.find((m) => m.ctor && m.params.length === args.length)
        if (ctor) this.callMethod(ctor, args, obj)
        return obj
      }
      case 'call':
        return this.call(e)
    }
    throw new JavaError('无法求值的表达式', 1)
  }

  private makeArray(of: PType, dims: number[], line: number): JArr {
    if (dims.length === 0) throw new JavaError('new 数组缺少维度', line)
    const n = dims[0]
    if (n < 0 || n > 2_000_000) throw new JavaError(`非法的数组长度 ${n}`, line)

    if (dims.length >= 2) {
      const rows = dims[0]
      const cols = dims[1]
      const handle =
        rows * cols <= 3000 && isNumericType(of)
          ? this.t.matrix(`m${this.arrSeq++}`, rows, cols, {
              label: this.hint || `二维数组 ${primName(of)}[${rows}][${cols}]`,
              fill: 0,
            })
          : undefined
      const out: JArr = { arr: true, elems: [], elemType: { k: 'array', of }, view: handle, viewKind: 'matrix', rows, cols }
      for (let r = 0; r < rows; r++) {
        out.elems.push({
          arr: true,
          elems: new Array(cols).fill(defaultValue(of)) as JVal[],
          elemType: of,
          owner: handle ? { view: handle, r } : undefined,
        } as JArr)
      }
      return out
    }

    const numeric = isNumericType(of) && of.k !== 'array'
    const make = (label: string) => {
      if (numeric && n <= 8192) {
        return this.t.array(`a${this.arrSeq++}`, new Array(n).fill(0), { label, showIndex: n <= 64 })
      }
      return null
    }
    const handle = make(this.hint || `${primName(of)}[${n}]`)
    const elems = handle ? (handle.a as JVal[]) : (new Array(n).fill(defaultValue(of)) as JVal[])
    return { arr: true, elems, elemType: of, view: handle ?? undefined, viewKind: handle ? 'array' : undefined }
  }

  private arrSeq = 0

  /**
   * @param target 赋值左值（用于取出变量名）
   * @param v      已求值的右值
   * @param line   报错行号
   * @param rhs    右值表达式本身——诊断需要它来识别 sc.nextInt() 这类「只读一个元素」的调用，
   *               只传左值会让 `int[] b; b = sc.nextInt();` 落到通用错误头，丢失针对性提示
   */
  private assignTo(target: Expr, v: JVal, line: number, rhs?: Expr): void {
    if (target.k === 'id') {
      // 先声明后赋值（int[] b; b = sc.nextInt();）不走声明处校验，必须在此拦住，
      // 否则错误会延后到 b.length 才暴露，报成「不支持的成员访问」
      const t = this.lookupType(target.name)
      if (t && t.k === 'array' && v !== null && v !== undefined && !isArr(v)) {
        throw new JavaError(this.arrayInitHint(target.name, t, rhs ?? null, v), line)
      }
      this.assignVar(target.name, v, line)
      return
    }
    if (target.k === 'index') {
      const base = this.eval(target.arr)
      const i = Math.trunc(toNum(this.eval(target.idx)))
      if (!isArr(base)) throw new JavaError('对非数组赋值', line)
      if (i < 0 || i >= base.elems.length)
        throw new JavaError(`数组下标越界：${i}（长度 ${base.elems.length}）`, line)
      // 二维数组或不规则二维数组
      if (isArr(v) && (base.elemType.k === 'array' || base.elems.every((x) => isArr(x as JVal)))) {
        base.elems[i] = v
        return
      }
      base.elems[i] = v
      if (base.view && base.viewKind === 'array') {
        ;(base.view as ArrayH).set(i, typeof v === 'number' || typeof v === 'string' ? v : 0)
      }
      if (base.owner) {
        base.owner.view.cell(base.owner.r, i, typeof v === 'number' || typeof v === 'string' ? v : 0, 'swap')
      }
      return
    }
    if (target.k === 'member') {
      const obj = this.eval(target.obj)
      if (isArr(obj) && target.name === 'length') throw new JavaError('数组长度不可修改', line)
      // 用户类实例：写字段（this.u = u / edge.weight = ...）
      if (isObj(obj)) {
        obj.fields.set(target.name, v)
        return
      }
      throw new JavaError(`不支持的赋值目标 ".${target.name}"`, line)
    }
    throw new JavaError('不支持的赋值目标', line)
  }

  /* ------------------------------ 方法调用 ---------------------------- */

  private call(e: Extract<Expr, { k: 'call' }>): JVal {
    const callee = e.callee

    if (callee.k === 'member') {
      // 全限定类名调用：java.util.Arrays.toString(...) / java.lang.Math.max(...)
      // rest === null 表示这段路径本身就是类名（允许带包前缀）
      if (callee.obj.k !== 'id') {
        const fqPath = dottedPathOf(callee.obj)
        const fq = fqPath ? splitStaticPath(fqPath) : null
        if (fq && fq.rest === null) {
          const r = this.builtinStatic(fq.cls, callee.name, e)
          if (r !== NOT_HANDLED) return r
          // 不再回落到求值 obj：否则会一路下钻到首段包名，报成「未定义的变量 "java"」
          throw new JavaError(`${fq.cls} 没有静态方法 "${callee.name}"（该 API 尚未实现）`, e.line)
        }
      }
      // 类名式调用：System.out.println / Math.max / Arrays.sort
      if (callee.obj.k === 'id') {
        const cls = callee.obj.name
        if (cls === 'System') {
          const chain = callee.name
          if (chain === 'println' || chain === 'print') {
            // System.out.println 被解析成 member(System.out).println
          }
        }
        const r = this.builtinStatic(cls, callee.name, e)
        if (r !== NOT_HANDLED) return r
      }
      // System.out.println(...) / System.out.printf(...) / System.err.println(...)
      if (callee.obj.k === 'member' && callee.obj.obj.k === 'id' && callee.obj.obj.name === 'System') {
        const stream = callee.obj.name
        if (stream === 'out' || stream === 'err') {
          const args = e.args.map((a) => this.eval(a))
          if (callee.name === 'printf' || callee.name === 'format') {
            const text = args.length ? jFormat(show(args[0]), args.slice(1)).replace(/\r?\n$/, '') : ''
            this.t.out(text)
            return null
          }
          const text = args.map(show).join('')
          this.t.out(text)
          return null
        }
      }
      // 实例方法：用户类实例优先走类定义
      const base = this.eval(callee.obj)
      if (isObj(base)) return this.callInstance(base, callee.name, e)
      return this.builtinInstance(base, callee.name, e)
    }

    if (callee.k === 'id') {
      const name = callee.name
      const cands = this.byName.get(name)
      if (cands?.length) {
        const args = e.args.map((a) => this.eval(a))
        const m =
          cands.find((x) => (x.va !== undefined ? args.length >= x.params.length - 1 : x.params.length === args.length)) ??
          cands[0]
        // 类方法：若当前 this 的类与方法所属类一致，隐式绑定接收者
        let recv: JObj | undefined
        if (m.cls) {
          const cur = this.currentThis()
          if (cur && cur.cls === m.cls) recv = cur
        }
        return this.callMethod(m, args, recv)
      }
      // 无接收者的内建函数
      const r = this.builtinStatic(name, '', e)
      if (r !== NOT_HANDLED) return r
      throw new JavaError(`未知的方法 "${name}"`, e.line)
    }
    throw new JavaError('不支持的调用形式', e.line)
  }

  /** 调用用户类定义的实例方法（this = recv） */
  private callInstance(recv: JObj, name: string, e: Extract<Expr, { k: 'call' }>): JVal {
    const args = e.args.map((a) => this.eval(a))
    return this.callInstanceValue(recv, name, args, e.line)
  }

  private callInstanceValue(recv: JObj, name: string, args: JVal[], line = 1): JVal {
    const cls = this.classMap.get(recv.cls)
    const cands = cls?.methods.filter((m) => m.name === name && !m.ctor)
    if (cands?.length) {
      const m =
        cands.find((x) => (x.va !== undefined ? args.length >= x.params.length - 1 : x.params.length === args.length)) ??
        cands[0]
      return this.callMethod(m, args, recv)
    }
    if (recv.fields.get('__dsu__') === true) {
      return this.callBuiltinDsu(recv, name, args, line)
    }
    throw new JavaError(`类 ${recv.cls} 没有方法 "${name}"`, line)
  }

  /** 内置兜底 DSU / UnionFind 方法 */
  private callBuiltinDsu(dsu: JObj, name: string, args: JVal[], line: number): JVal {
    const pArr = dsu.fields.get('parent') as JArr
    const szArr = dsu.fields.get('sz') as JArr
    const len = pArr.elems.length
    const normIdx = (raw: JVal): number => {
      let x = Math.trunc(toNum(raw))
      if (x < 0 || x >= len) {
        if (!this.hasCustomStdin) return ((x % len) + len) % len
        throw new JavaError(`DSU 下标越界：${x}（长度 ${len}）`, line)
      }
      return x
    }
    const find = (x: number): number => {
      let r = x
      while (toNum(pArr.elems[r]) !== r) r = toNum(pArr.elems[r])
      let cur = x
      while (cur !== r) {
        const nxt = toNum(pArr.elems[cur])
        pArr.elems[cur] = r
        if (pArr.view && pArr.viewKind === 'array') (pArr.view as ArrayH).set(cur, r)
        cur = nxt
      }
      return r
    }
    switch (name) {
      case 'find':
        return find(normIdx(args[0]))
      case 'same':
      case 'connected':
      case 'isConnected':
        this.t.cnt('比较')
        return find(normIdx(args[0])) === find(normIdx(args[1]))
      case 'union':
      case 'merge': {
        const rx = find(normIdx(args[0]))
        const ry = find(normIdx(args[1]))
        if (rx === ry) return false
        const sx = toNum(szArr.elems[rx])
        const sy = toNum(szArr.elems[ry])
        if (sx < sy) {
          pArr.elems[rx] = ry
          if (pArr.view && pArr.viewKind === 'array') (pArr.view as ArrayH).set(rx, ry)
          szArr.elems[ry] = sx + sy
        } else {
          pArr.elems[ry] = rx
          if (pArr.view && pArr.viewKind === 'array') (pArr.view as ArrayH).set(ry, rx)
          szArr.elems[rx] = sx + sy
        }
        dsu.fields.set('comps', toNum(dsu.fields.get('comps')) - 1)
        return true
      }
      case 'size':
        return toNum(szArr.elems[find(normIdx(args[0]))])
      case 'count':
        return toNum(dsu.fields.get('comps'))
    }
    throw new JavaError(`类 ${dsu.cls} 没有方法 "${name}"`, line)
  }

  private callMethod(m: MethodDecl, args: JVal[], receiver?: JVal): JVal {
    if (++this.callDepth > 400) throw new JavaError('递归深度过深（>400）', m.line)
    // 参数数组需要接入可视化视图
    let bound = args.map((a, i) => {
      const pt = m.params[i]?.type
      if (pt && pt.k === 'array' && isNumericType(pt.of) && isArr(a) && !a.view) {
        return a
      }
      return a
    })
    // 可变参数：多余的实参打包成数组
    if (m.va !== undefined && m.va < m.params.length) {
      const vi = m.va
      const vaT = m.params[vi].type
      const extra = args.slice(vi)
      const packed: JArr = {
        arr: true,
        elems: extra as (JVal | JArr)[],
        elemType: vaT.k === 'array' ? vaT.of : { k: 'prim', name: 'int' },
      }
      bound = [...args.slice(0, vi), packed]
    }
    const mName = m.name === '__main__' ? 'main' : m.ctor ? `new ${m.cls}` : m.name
    const argLabel = bound
      .slice(0, 3)
      .map((a) => (isArr(a) ? `arr(${a.elems.length})` : fmtBrief(a, 1)))
      .join(', ')
    const frameRaw = `${mName}(${argLabel}${bound.length > 3 ? ',…' : ''})`
    const frameLabel = frameRaw.length > 34 ? frameRaw.slice(0, 33) + '…' : frameRaw

    this.push()
    this.t.pushFrame(frameLabel)
    try {
      // 记录方法所属类：未限定的名字要能解析到该类的静态字段
      if (m.cls) this.scopes[this.scopes.length - 1].cls = m.cls
      m.params.forEach((p, i) => this.declare(p.name, p.type, bound[i] ?? defaultValue(p.type)))
      // 类方法且带接收者：绑定 this（作用域链上未限定的字段/方法调用都靠它）
      if (m.cls && receiver && isObj(receiver)) {
        this.declare('this', { k: 'obj', name: m.cls }, receiver)
      }
      try {
        this.execStmt(m.body)
      } catch (e) {
        if (e instanceof ReturnSig) return e.v
        throw e
      }
      return null
    } finally {
      this.t.popFrame()
      this.pop()
      this.callDepth--
    }
  }

  private builtinStatic(cls: string, name: string, e: Extract<Expr, { k: 'call' }>): JVal | typeof NOT_HANDLED {
    const A = () => e.args.map((a) => this.eval(a))
    if (cls === 'Math') {
      const nums = A().map(toNum)
      switch (name) {
        case 'max':
          return Math.max(...nums)
        case 'min':
          return Math.min(...nums)
        case 'abs':
          return Math.abs(nums[0])
        case 'sqrt':
          return Math.sqrt(nums[0])
        case 'pow':
          return Math.pow(nums[0], nums[1])
        case 'floor':
          return Math.floor(nums[0])
        case 'ceil':
          return Math.ceil(nums[0])
        case 'round':
          return Math.round(nums[0])
        case 'log':
          return Math.log(nums[0])
        case 'random':
          return Math.random()
        case 'floorMod':
          return ((nums[0] % nums[1]) + nums[1]) % nums[1]
        case 'floorDiv': {
          const q = Math.trunc(nums[0] / nums[1])
          return nums[0] % nums[1] !== 0 && (nums[0] < 0) !== (nums[1] < 0) ? q - 1 : q
        }
        case 'hypot':
          return Math.hypot(nums[0], nums[1])
      }
    }
    if (cls === 'Character') {
      const a = A()
      const c = typeof a[0] === 'string' ? (a[0] as string) : show(a[0])
      switch (name) {
        case 'isDigit':
          return /^[0-9]$/.test(c)
        case 'isLetter':
          return /^[A-Za-z\u4e00-\u9fa5]$/.test(c)
        case 'isLetterOrDigit':
          return /^[0-9A-Za-z\u4e00-\u9fa5]$/.test(c)
        case 'isUpperCase':
          return c >= 'A' && c <= 'Z'
        case 'isLowerCase':
          return c >= 'a' && c <= 'z'
        case 'isWhitespace':
          return /^\s$/.test(c)
        case 'toUpperCase':
          return c.toUpperCase()
        case 'toLowerCase':
          return c.toLowerCase()
        case 'getNumericValue': {
          if (/^[0-9]$/.test(c)) return Number(c)
          if (c >= 'a' && c <= 'z') return c.charCodeAt(0) - 87
          if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55
          return -1
        }
      }
    }
    if (cls === 'String') {
      if (name === 'format') {
        const a = A()
        return jFormat(show(a[0]), a.slice(1))
      }
      if (name === 'join') {
        const a = A()
        const sep = show(a[0])
        const src = a.length === 2 && isList(a[1]) ? a[1].items : a.slice(1)
        return src.map(show).join(sep)
      }
    }
    if (cls === 'Integer' || cls === 'Long' || cls === 'Double') {
      const a = A()
      if (name === 'parseInt' || name === 'parseLong' || name === 'parseDouble') {
        const raw = a[0]
        const n = typeof raw === 'string' ? Number(raw) : toNum(raw)
        return Number.isNaN(n) ? 0 : n
      }
      if (name === 'valueOf') {
        // 与 parseInt 同一条数值解析路径（单字符数字串不能走 char 码位）
        const raw = a[0]
        const n = typeof raw === 'string' ? Number(raw) : toNum(raw)
        return Number.isNaN(n) ? 0 : n
      }
      if (name === 'toString') return show(a[0])
      if (name === 'compare') return Math.sign(toNum(a[0]) - toNum(a[1]))
      if (name === 'max') return Math.max(...a.map(toNum))
      if (name === 'min') return Math.min(...a.map(toNum))
    }
    if (cls === 'Comparator') {
      const a = A()
      if (name === 'comparingInt' || name === 'comparingLong' || name === 'comparingDouble' || name === 'comparing') {
        const fn = a[0]
        if (isLambda(fn)) return { ...fn, keyExtract: true } as JLambda
        return null
      }
      if (name === 'reverseOrder') return { revOrder: true } as RevMarker
      if (name === 'naturalOrder') return null
    }
    if (cls === 'Arrays') {
      const a = A()
      const arr = a[0]
      if (name === 'sort' && isArr(arr) && a.length === 2) {
        const cmp = a[1]
        const sorted = arr.elems.slice().sort((x, y) => this.compareWithCmp(x as JVal, y as JVal, cmp))
        sorted.forEach((v, i) => {
          arr.elems[i] = v
          if (arr.view && arr.viewKind === 'array') (arr.view as ArrayH).set(i, toNum(v as JVal))
        })
        return null
      }
      if (name === 'sort' && isArr(arr)) {
        if (a.length === 1) {
          const sorted = arr.elems.slice().sort((x, y) => this.compareWithCmp(x as JVal, y as JVal, null))
          sorted.forEach((v, i) => {
            arr.elems[i] = v
            if (arr.view && arr.viewKind === 'array') (arr.view as ArrayH).set(i, toNum(v as JVal))
          })
          return null
        }
        const from = Math.trunc(toNum(a[1]))
        const to = Math.trunc(toNum(a[2]))
        const part = arr.elems.slice(from, to).sort((x, y) => this.compareWithCmp(x as JVal, y as JVal, null))
        for (let i = 0; i < part.length; i++) {
          arr.elems[from + i] = part[i]
          if (arr.view && arr.viewKind === 'array') (arr.view as ArrayH).set(from + i, toNum(part[i] as JVal))
        }
        return null
      }
      if (name === 'fill' && isArr(arr)) {
        const v = toNum(a[1])
        for (let i = 0; i < arr.elems.length; i++) {
          arr.elems[i] = v
          if (arr.view && arr.viewKind === 'array') (arr.view as ArrayH).set(i, v)
        }
        return null
      }
      if (name === 'asList') {
        // asList(1, 2, 3) / asList(数组)
        const src = a.length === 1 && isArr(a[0]) ? (a[0].elems as JVal[]) : (a as JVal[])
        return { list: true, items: src.slice(), elemType: { k: 'obj', name: 'Object' } } as JList
      }
      if (name === 'toString' && isArr(arr)) return show(arr)
      if (name === 'copyOf' && isArr(arr)) {
        const n = Math.trunc(toNum(a[1]))
        const out: JArr = { arr: true, elems: [], elemType: arr.elemType }
        for (let i = 0; i < n; i++) out.elems.push((arr.elems[i] as JVal) ?? defaultValue(arr.elemType))
        return out
      }
    }
    if (cls === 'String' && name === 'valueOf') return show(this.eval(e.args[0]))
    if (cls === 'Collections') {
      const a = A()
      const list = a[0]
      if (name === 'sort' && isList(list)) {
        if (a.length === 2) list.cmp = isRevMarker(a[1]) ? 'reverse' : a[1]
        this.sortList(list)
        list.cmp = null
        return null
      }
      if (name === 'reverse' && isList(list)) {
        list.items.reverse()
        return null
      }
      if (name === 'reverseOrder') {
        return { revOrder: true } as RevMarker
      }
      if (name === 'shuffle' && isList(list)) {
        // 确定性打乱（动画需要可复现）
        for (let i = list.items.length - 1; i > 0; i--) {
          const j = (i * 7 + 3) % (i + 1)
          ;[list.items[i], list.items[j]] = [list.items[j], list.items[i]]
        }
        return null
      }
    }
    return NOT_HANDLED
  }

  /** 统一比较：支持 lambda 比较器 / keyExtract 键提取器 / 匿名 Comparator / reverseOrder / compareTo / 自然序 */
  private compareWithCmp(x: JVal, y: JVal, cmp: JVal | 'reverse' | undefined, countCmp = true): number {
    if (countCmp) this.t.cnt('比较')
    if (cmp === 'reverse' || isRevMarker(cmp)) {
      return -this.compareWithCmp(x, y, null, false)
    }
    if (cmp && isObj(cmp)) {
      return Math.sign(toNum(this.callInstanceValue(cmp, 'compare', [x, y])))
    }
    if (cmp && isLambda(cmp)) {
      let res = 0
      if (cmp.keyExtract) {
        const kx = this.evalLambda(cmp, [x])
        const ky = this.evalLambda(cmp, [y])
        if ((typeof kx === 'number' || typeof kx === 'boolean') && (typeof ky === 'number' || typeof ky === 'boolean')) {
          res = toNum(kx) - toNum(ky)
        } else {
          const sx = show(kx)
          const sy = show(ky)
          res = sx < sy ? -1 : sx > sy ? 1 : 0
        }
      } else {
        res = toNum(this.evalLambda(cmp, [x, y]))
      }
      if (cmp.rev) res = -res
      if (res === 0 && cmp.nextCmp) return this.compareWithCmp(x, y, cmp.nextCmp, false)
      return Math.sign(res)
    }
    if (isObj(x) && isObj(y)) {
      const cd = this.classMap.get(x.cls)
      const m = cd?.methods.find((mm) => mm.name === 'compareTo' && !mm.ctor)
      if (m) return Math.sign(toNum(this.callMethod(m, [y], x)))
    }
    if ((typeof x === 'number' || typeof x === 'boolean') && (typeof y === 'number' || typeof y === 'boolean')) {
      return Math.sign(toNum(x) - toNum(y))
    }
    const sx = show(x)
    const sy = show(y)
    return sx < sy ? -1 : sx > sy ? 1 : 0
  }

  /** List 排序：优先使用 list.cmp（Comparator / lambda），其次元素 compareTo 或自然序 */
  private sortList(list: JList): void {
    const items = list.items
    if (items.length <= 1) return
    list.items = items.slice().sort((x, y) => this.compareWithCmp(x, y, list.cmp))
  }

  private isDelimChar(ch: string, delim?: string): boolean {
    if (!delim) return /\s/.test(ch)
    return delim.includes(ch)
  }

  private peekScannerToken(sc: JScanner, delim?: string): { tok: string; nextPos: number } | null {
    const d = delim ?? sc.delim
    let i = sc.pos
    while (i < sc.raw.length && this.isDelimChar(sc.raw[i], d)) i++
    if (i >= sc.raw.length) return null
    let j = i
    while (j < sc.raw.length && !this.isDelimChar(sc.raw[j], d)) j++
    return { tok: sc.raw.slice(i, j), nextPos: j }
  }

  private readScannerToken(sc: JScanner, line: number, delim?: string): string {
    const p = this.peekScannerToken(sc, delim)
    if (p) {
      sc.pos = p.nextPos
      return p.tok
    }
    if (sc.autoFallback && this.inputArr.length > 0) {
      return String(this.inputArr[sc.fallbackIdx++ % this.inputArr.length])
    }
    throw new JavaError('Scanner 输入已读完：请在「标准输入 (System.in)」或「输入」面板补充数据', line)
  }

  private builtinInstance(base: JVal, name: string, e: Extract<Expr, { k: 'call' }>): JVal {
    const A = () => e.args.map((a) => this.eval(a))

    if (isLambda(base) || isRevMarker(base)) {
      const asLam = (): JLambda =>
        isLambda(base)
          ? base
          : { lambda: true, params: ['_a', '_b'], body: { k: 'num', v: 0, line: e.line }, keyExtract: true, rev: true }
      if (name === 'reversed') {
        if (isRevMarker(base)) return null
        return { ...base, rev: !base.rev } as JLambda
      }
      if (name === 'thenComparing' || name === 'thenComparingInt' || name === 'thenComparingLong' || name === 'thenComparingDouble') {
        const a = A()
        const nxt = isLambda(a[0]) ? ({ ...a[0], keyExtract: a[0].params.length === 1 } as JLambda) : undefined
        const cur = asLam()
        return { ...cur, nextCmp: nxt } as JLambda
      }
    }

    if (isWriter(base)) {
      const a = A()
      if (name === 'println' || name === 'print' || name === 'write' || name === 'append') {
        this.t.out(a.map(show).join(''))
        return name === 'append' ? base : null
      }
      if (name === 'printf' || name === 'format') {
        const text = a.length ? jFormat(show(a[0]), a.slice(1)).replace(/\r?\n$/, '') : ''
        this.t.out(text)
        return base
      }
      if (name === 'flush' || name === 'close') return null
      throw new JavaError(`Writer 没有方法 "${name}"`, e.line)
    }

    if (isScanner(base)) {
      const parseIntTok = (tok: string, radix: number): number => {
        if (!Number.isInteger(radix) || radix < 2 || radix > 36) {
          throw new JavaError(`Scanner 非法进制: ${radix}`, e.line)
        }
        const valid =
          radix <= 10
            ? new RegExp(`^[+-]?[0-${radix - 1}]+$`)
            : new RegExp(`^[+-]?[0-9a-${String.fromCharCode(86 + radix)}]+$`, 'i')
        if (!valid.test(tok)) {
          throw new JavaError(`Scanner 期望整数，实际读到 "${tok}"`, e.line)
        }
        return Math.trunc(parseInt(tok, radix))
      }
      const isIntTok = (tok: string, radix = 10): boolean => {
        if (!Number.isInteger(radix) || radix < 2 || radix > 36) return false
        const valid =
          radix <= 10
            ? new RegExp(`^[+-]?[0-${radix - 1}]+$`)
            : new RegExp(`^[+-]?[0-9a-${String.fromCharCode(86 + radix)}]+$`, 'i')
        return valid.test(tok)
      }
      const isNumTok = (tok: string): boolean => {
        if (!tok.length) return false
        const n = Number(tok)
        return Number.isFinite(n)
      }
      switch (name) {
        case 'next':
          return this.readScannerToken(base, e.line)
        case 'nextInt':
        case 'nextLong':
        case 'nextShort':
        case 'nextByte':
        case 'nextBigInteger': {
          const a = A()
          const radix = a.length ? Math.trunc(toNum(a[0])) : 10
          const tok = this.readScannerToken(base, e.line)
          return parseIntTok(tok, radix)
        }
        case 'nextDouble':
        case 'nextFloat':
        case 'nextBigDecimal': {
          const tok = this.readScannerToken(base, e.line)
          const n = Number(tok)
          if (!Number.isFinite(n)) throw new JavaError(`Scanner 期望浮点数，实际读到 "${tok}"`, e.line)
          return n
        }
        case 'nextBoolean': {
          const tok = this.readScannerToken(base, e.line).toLowerCase()
          if (tok === 'true') return true
          if (tok === 'false') return false
          throw new JavaError(`Scanner 期望布尔值，实际读到 "${tok}"`, e.line)
        }
        case 'nextLine':
        case 'readLine': {
          if (base.pos >= base.raw.length) {
            if (base.kind === 'reader') return null
            if (base.autoFallback && this.inputArr.length > 0) {
              return String(this.inputArr[base.fallbackIdx++ % this.inputArr.length])
            }
            throw new JavaError('Scanner.nextLine() 输入已读完', e.line)
          }
          const nl = base.raw.indexOf('\n', base.pos)
          if (nl < 0) {
            const line = base.raw.slice(base.pos).replace(/\r$/, '')
            base.pos = base.raw.length
            return line
          }
          const line = base.raw.slice(base.pos, nl).replace(/\r$/, '')
          base.pos = nl + 1
          return line
        }
        case 'read': {
          if (base.pos >= base.raw.length) return -1
          return base.raw.charCodeAt(base.pos++)
        }
        case 'ready':
          return base.pos < base.raw.length
        case 'lines': {
          const rest = base.pos >= base.raw.length ? [] : base.raw.slice(base.pos).split(/\r?\n/)
          base.pos = base.raw.length
          return { list: true, items: rest, elemType: { k: 'string' } } as JList
        }
        case 'hasNext':
        case 'hasMoreTokens':
        case 'hasMoreElements':
          return this.peekScannerToken(base) !== null
        case 'nextToken':
        case 'nextElement': {
          const a = A()
          const d = typeof a[0] === 'string' ? a[0] : undefined
          return this.readScannerToken(base, e.line, d)
        }
        case 'countTokens': {
          let cnt = 0
          let cur = base.pos
          while (cur < base.raw.length) {
            while (cur < base.raw.length && this.isDelimChar(base.raw[cur], base.delim)) cur++
            if (cur >= base.raw.length) break
            cnt++
            while (cur < base.raw.length && !this.isDelimChar(base.raw[cur], base.delim)) cur++
          }
          return cnt
        }
        case 'hasNextInt':
        case 'hasNextLong':
        case 'hasNextShort':
        case 'hasNextByte':
        case 'hasNextBigInteger': {
          const a = A()
          const radix = a.length ? Math.trunc(toNum(a[0])) : 10
          const p = this.peekScannerToken(base)
          return p !== null && isIntTok(p.tok, radix)
        }
        case 'hasNextDouble':
        case 'hasNextFloat':
        case 'hasNextBigDecimal': {
          const p = this.peekScannerToken(base)
          return p !== null && isNumTok(p.tok)
        }
        case 'hasNextBoolean': {
          const p = this.peekScannerToken(base)
          return p !== null && /^(true|false)$/i.test(p.tok)
        }
        case 'hasNextLine':
          return base.pos < base.raw.length
        case 'close':
        case 'reset':
          return null
        case 'useDelimiter':
        case 'useLocale':
        case 'useRadix':
          A()
          return base
      }
      throw new JavaError(`Scanner 没有方法 "${name}"`, e.line)
    }

    if (isArr(base)) {
      if (name === 'clone' && e.args.length === 0) {
        const out: JArr = { arr: true, elems: base.elems.slice(), elemType: base.elemType }
        return out
      }
      if (name === 'length' && e.args.length === 0) {
        return base.elems.length
      }
      throw new JavaError(`数组没有方法 "${name}"`, e.line)
    }
    if (isMap(base)) {
      const findK = (kv: JVal) => base.entries.findIndex((e) => show(e.k) === show(kv))
      const insertSorted = (k: JVal, v: JVal) => {
        const idx = base.entries.findIndex((e) =>
          typeof e.k === 'number' && typeof k === 'number' ? k < e.k : show(k) < show(e.k),
        )
        if (idx < 0) base.entries.push({ k, v })
        else base.entries.splice(idx, 0, { k, v })
      }
      switch (name) {
        case 'put': {
          const a = A()
          const i = findK(a[0])
          if (i >= 0) {
            const old = base.entries[i].v
            base.entries[i].v = a[1]
            return old
          }
          if (base.sorted) insertSorted(a[0], a[1])
          else base.entries.push({ k: a[0], v: a[1] })
          return null
        }
        case 'putIfAbsent': {
          const a = A()
          const i = findK(a[0])
          if (i >= 0) return base.entries[i].v
          if (base.sorted) insertSorted(a[0], a[1])
          else base.entries.push({ k: a[0], v: a[1] })
          return null
        }
        case 'get': {
          const i = findK(A()[0])
          return i >= 0 ? base.entries[i].v : null
        }
        case 'getOrDefault': {
          const a = A()
          const i = findK(a[0])
          return i >= 0 ? base.entries[i].v : a[1]
        }
        case 'containsKey':
          return findK(A()[0]) >= 0
        case 'containsValue':
          return base.entries.some((e) => show(e.v) === show(A()[0]))
        case 'remove': {
          const i = findK(A()[0])
          if (i < 0) return null
          return base.entries.splice(i, 1)[0].v
        }
        case 'size':
          return base.entries.length
        case 'isEmpty':
          return base.entries.length === 0
        case 'clear':
          base.entries.length = 0
          return null
        case 'keySet':
          return { list: true, items: base.entries.map((e) => e.k), elemType: { k: 'obj', name: 'Object' } } as JList
        case 'values':
          return { list: true, items: base.entries.map((e) => e.v), elemType: { k: 'obj', name: 'Object' } } as JList
        case 'entrySet':
          return {
            list: true,
            items: base.entries.map((e) => ({ entry: true, k: e.k, v: e.v }) as JEntry),
            elemType: { k: 'obj', name: 'Map.Entry' },
          } as JList
        case 'firstKey':
          return base.entries[0]?.k ?? null
        case 'lastKey':
          return base.entries[base.entries.length - 1]?.k ?? null
      }
      throw new JavaError(`Map 没有方法 "${name}"`, e.line)
    }
    if (isEntry(base)) {
      switch (name) {
        case 'getKey':
          return base.k
        case 'getValue':
          return base.v
        case 'setValue': {
          const old = base.v
          base.v = A()[0]
          return old
        }
      }
      throw new JavaError(`Map.Entry 没有方法 "${name}"`, e.line)
    }
    if (isList(base)) {
      // 容器语义：双端队列（Queue/Deque/ArrayDeque/LinkedList）
      if (base.kind === 'deque') {
        const back = () => base.items[base.items.length - 1] ?? null
        switch (name) {
          case 'offer':
          case 'offerLast':
          case 'addLast':
          case 'add':
            base.items.push(A()[0])
            return true
          case 'offerFirst':
          case 'addFirst':
          case 'push':
            base.items.unshift(A()[0])
            return true
          case 'poll':
          case 'pollFirst':
          case 'removeFirst':
          case 'pop':
            return base.items.shift() ?? null
          case 'pollLast':
          case 'removeLast':
            return base.items.pop() ?? null
          case 'peek':
          case 'peekFirst':
          case 'element':
          case 'getFirst':
            return base.items[0] ?? null
          case 'peekLast':
          case 'getLast':
            return back()
          case 'remove':
            return base.items.shift() ?? null
        }
      }
      // 栈（Stack/Vector）
      if (base.kind === 'stack') {
        switch (name) {
          case 'push':
          case 'add':
          case 'addElement':
            base.items.push(A()[0])
            return A()[0]
          case 'pop':
          case 'remove':
            return base.items.pop() ?? null
          case 'peek':
            return base.items[base.items.length - 1] ?? null
        }
      }
      // 优先队列：poll/peek 取最小（按比较器）
      if (base.kind === 'pq') {
        switch (name) {
          case 'offer':
          case 'add':
            base.items.push(A()[0])
            return true
          case 'poll': {
            if (!base.items.length) return null
            let best = 0
            for (let i = 1; i < base.items.length; i++)
              if (this.lessThan(base.items[i], base.items[best], base)) best = i
            return base.items.splice(best, 1)[0] ?? null
          }
          case 'peek': {
            if (!base.items.length) return null
            let best = 0
            for (let i = 1; i < base.items.length; i++)
              if (this.lessThan(base.items[i], base.items[best], base)) best = i
            return base.items[best] ?? null
          }
        }
      }
      switch (name) {
        case 'add': {
          const v = A()[0]
          if (base.kind === 'set' || base.kind === 'treeset') {
            const kv = show(v)
            if (base.items.some((x) => show(x) === kv)) return false
            if (base.kind === 'treeset') {
              const idx = base.items.findIndex((x) =>
                typeof x === 'number' && typeof v === 'number' ? v < x : kv < show(x),
              )
              if (idx < 0) base.items.push(v)
              else base.items.splice(idx, 0, v)
              return true
            }
          }
          base.items.push(v)
          return true
        }
        case 'get':
          return base.items[Math.trunc(toNum(A()[0]))] ?? null
        case 'set': {
          const a = A()
          base.items[Math.trunc(toNum(a[0]))] = a[1]
          return a[1]
        }
        case 'size':
          return base.items.length
        case 'isEmpty':
          return base.items.length === 0
        case 'clear':
          base.items.length = 0
          return null
        case 'remove': {
          const a = A()
          if (typeof a[0] === 'number') return base.items.splice(Math.trunc(a[0]), 1)[0] ?? null
          const idx = base.items.findIndex((x) => show(x) === show(a[0]))
          if (idx >= 0) base.items.splice(idx, 1)
          return null
        }
        case 'contains':
          return base.items.some((x) => show(x) === show(A()[0]))
        case 'sort': {
          const a = A()
          base.cmp = a[0] === null ? null : isRevMarker(a[0]) ? 'reverse' : a[0]
          this.sortList(base)
          base.cmp = null
          return null
        }
      }
      throw new JavaError(`${base.kind === 'pq' ? 'PriorityQueue' : 'List'} 没有方法 "${name}"`, e.line)
    }
    if (isSb(base)) {
      switch (name) {
        case 'append': {
          base.s += show(A()[0])
          return base
        }
        case 'toString':
          return base.s
        case 'length':
          return base.s.length
        case 'reverse':
          base.s = base.s.split('').reverse().join('')
          return base
        case 'charAt':
          return base.s[Math.trunc(toNum(A()[0]))] ?? ''
      }
      throw new JavaError(`StringBuilder 没有方法 "${name}"`, e.line)
    }
    if (typeof base === 'string') {
      switch (name) {
        case 'length':
          return base.length
        case 'charAt':
          return base[Math.trunc(toNum(A()[0]))] ?? ''
        case 'substring': {
          const a = A().map(toNum)
          return a.length > 1 ? base.slice(a[0], a[1]) : base.slice(a[0])
        }
        case 'equals':
          return base === show(A()[0])
        case 'indexOf':
          return base.indexOf(show(A()[0]))
        case 'toUpperCase':
          return base.toUpperCase()
        case 'toLowerCase':
          return base.toLowerCase()
        case 'trim':
          return base.trim()
        case 'replace': {
          const a = A()
          return base.split(show(a[0])).join(show(a[1]))
        }
        case 'contains':
          return base.includes(show(A()[0]))
        case 'isEmpty':
          return base.length === 0
        case 'toCharArray':
          return { arr: true, elems: base.split(''), elemType: { k: 'prim', name: 'char' } } as JArr
        case 'startsWith':
          return base.startsWith(show(A()[0]))
        case 'compareTo':
          return base < show(A()[0]) ? -1 : base > show(A()[0]) ? 1 : 0
        case 'split': {
          const sep = show(A()[0])
          // 正则按字面量处理（刷题常用 split(",") / split(" ")）
          const esc = sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          const parts = base.split(new RegExp(esc))
          while (parts.length > 0 && parts[parts.length - 1] === '') parts.pop()
          return { arr: true, elems: parts, elemType: { k: 'string' } } as JArr
        }
        case 'getMessage':
          return base
        case 'repeat': {
          const n = Math.max(0, Math.trunc(toNum(A()[0])))
          return base.repeat(n)
        }
      }
      throw new JavaError(`String 没有方法 "${name}"`, e.line)
    }
    // 用户类实例未定义该方法
    if (isObj(base)) throw new JavaError(`类 ${base.cls} 没有方法 "${name}"`, e.line)
    throw new JavaError(`不支持在 ${typeof base} 上调用 "${name}"`, e.line)
  }

  /** 优先队列的「小于」比较：统一委托给 compareWithCmp */
  private lessThan(x: JVal, y: JVal, list: JList): boolean {
    return this.compareWithCmp(x, y, list.cmp) < 0
  }

  /** 求 lambda 值：绑定参数后在当前作用域链上执行 */
  private evalLambda(lam: JLambda, args: JVal[]): JVal {
    this.push()
    try {
      lam.params.forEach((p, i) => this.declare(p, { k: 'prim', name: 'int' }, args[i] ?? null))
      try {
        if (typeof lam.body === 'object' && lam.body !== null && (lam.body as Stmt).k === 'block') {
          this.execStmt(lam.body as Stmt)
          return null
        }
        if (typeof lam.body === 'object' && lam.body !== null && 'k' in lam.body && (lam.body as Expr).k !== undefined) {
          const b = lam.body as Expr
          if ((b as { k: string }).k === 'block') {
            this.execStmt(b as unknown as Stmt)
            return null
          }
          return this.eval(b)
        }
        return this.eval(lam.body as Expr)
      } catch (err) {
        if (err instanceof ReturnSig) return err.v
        throw err
      }
    } finally {
      this.pop()
    }
  }

  lookupSafe(name: string): JVal {
    return this.lookup(name)
  }
  typeOf(name: string): PType | undefined {
    return this.lookupType(name)
  }
  fmt(v: Value): string {
    return show(v as JVal)
  }
}

const NOT_HANDLED = Symbol('not-handled')

/** String.format：%d %s %f %c %b，支持宽度与精度 */
function jFormat(fmt: string, args: JVal[]): string {
  let i = 0
  return fmt.replace(/%([-]?)(\d+)?(?:\.(\d+))?([dsfbc%])/g, (_m, left, w, prec, conv) => {
    if (conv === '%') return '%'
    const v = args[i++]
    let out: string
    switch (conv) {
      case 'd':
        out = String(Math.trunc(toNum(v)))
        break
      case 's':
        out = show(v)
        break
      case 'f':
        out = toNum(v).toFixed(prec ? Number(prec) : 6)
        break
      case 'b':
        out = String(truthy(v))
        break
      default:
        out = show(v)
    }
    if (w && out.length < Number(w)) out = left ? out.padEnd(Number(w)) : out.padStart(Number(w))
    return out
  })
}
