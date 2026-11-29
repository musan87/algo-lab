/**
 * Java 子集：词法 + 语法分析
 * 覆盖刷题/竞赛常用语法：类、静态方法、基本类型、数组、ArrayList、
 * if/while/for/for-each/do-while、return/break/continue、常见运算符，
 * 以及 lambda（比较器）、try/catch/finally、enum、匿名类、可变参数。
 * 不支持：接口、泛型通配符与自定义泛型类、方法引用 ::、Stream API、多线程、包外继承与 super。
 */

export type PType =
  | { k: 'prim'; name: 'int' | 'long' | 'double' | 'boolean' | 'char' }
  | { k: 'string' }
  | { k: 'void' }
  | { k: 'array'; of: PType }
  | { k: 'list'; of: PType; kind?: 'deque' | 'stack' | 'pq' | 'set' | 'treeset' }
  | { k: 'map'; key: PType; val: PType; sorted?: boolean }
  | { k: 'obj'; name: string }

export type Expr =
  | { k: 'num'; v: number; line: number }
  | { k: 'bool'; v: boolean; line: number }
  | { k: 'str'; v: string; line: number }
  | { k: 'chr'; v: string; line: number }
  | { k: 'null'; line: number }
  | { k: 'id'; name: string; line: number }
  | { k: 'bin'; op: string; l: Expr; r: Expr; line: number }
  | { k: 'un'; op: string; e: Expr; prefix: boolean; line: number }
  | { k: 'assign'; op: string; target: Expr; value: Expr; line: number }
  | { k: 'ternary'; c: Expr; a: Expr; b: Expr; line: number }
  | { k: 'index'; arr: Expr; idx: Expr; line: number }
  | { k: 'member'; obj: Expr; name: string; line: number }
  | { k: 'call'; callee: Expr; args: Expr[]; line: number }
  | { k: 'newArr'; of: PType; dims: Expr[]; line: number }
  | { k: 'newList'; of: PType; args: Expr[]; line: number }
  | { k: 'newObj'; cls: string; args: Expr[]; line: number; anon?: ClassDecl }
  | { k: 'lambda'; params: string[]; body: Expr | Stmt; line: number }
  | { k: 'instanceof'; e: Expr; typeName: string; line: number }
  | { k: 'cast'; to: PType; e: Expr; line: number }
  | { k: 'arrlit'; items: Expr[]; line: number }

export type Stmt =
  | { k: 'block'; body: Stmt[]; line: number }
  | { k: 'var'; type: PType; items: { name: string; init: Expr | null }[]; line: number }
  | { k: 'expr'; e: Expr; line: number }
  | { k: 'if'; c: Expr; t: Stmt; f: Stmt | null; line: number }
  | { k: 'while'; c: Expr; body: Stmt; label?: string; line: number }
  | { k: 'do'; body: Stmt; c: Expr; label?: string; line: number }
  | { k: 'for'; init: Stmt | null; c: Expr | null; upd: Expr[]; body: Stmt; label?: string; line: number }
  | { k: 'foreach'; type: PType; name: string; it: Expr; body: Stmt; label?: string; line: number }
  | { k: 'switch'; disc: Expr; cases: { match: Expr | null; body: Stmt[]; line: number }[]; label?: string; line: number }
  | { k: 'throw'; e: Expr; line: number }
  | { k: 'try'; body: Stmt; catches: { varName: string; body: Stmt; line: number }[]; fin: Stmt | null; line: number }
  | { k: 'return'; e: Expr | null; line: number }
  | { k: 'break'; label?: string; line: number }
  | { k: 'continue'; label?: string; line: number }

export interface MethodDecl {
  name: string
  ret: PType
  params: { type: PType; name: string }[]
  body: Stmt
  line: number
  /** 所属类名（类中声明的方法）；顶层方法没有 */
  cls?: string
  /** 构造器 */
  ctor?: boolean
  /** 可变参数：第 va 个参数起打包成数组（f(int... a) → va=0） */
  va?: number
}

/** 枚举声明：常量映射为名字字符串 */
export interface EnumDecl {
  name: string
  constants: string[]
  line: number
}

export interface ClassField {
  type: PType
  name: string
  init: Expr | null
  line: number
  /** static 修饰：属于类而不是实例，程序启动时初始化一次 */
  isStatic?: boolean
}

export interface ClassDecl {
  name: string
  fields: ClassField[]
  methods: MethodDecl[]
  line: number
}

export interface Program {
  classes: ClassDecl[]
  methods: MethodDecl[]
  /** 顶层（无类包裹）的字段声明，作为全局常量处理 */
  globals: ClassField[]
  enums: EnumDecl[]
}

export class JavaError extends Error {
  line: number
  constructor(msg: string, line: number) {
    super(msg)
    this.line = line
  }
}

/* --------------------------------- 词法 --------------------------------- */

interface Tok {
  t: 'id' | 'num' | 'str' | 'chr' | 'op' | 'eof'
  v: string
  n?: number
  line: number
}

const OPS3 = ['>>>=', '>>>', '<<=', '>>=']
const OPS2 = [
  '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=',
  '&=', '|=', '^=', '<<', '>>', '->',
]

export function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  let line = 1
  const n = src.length
  while (i < n) {
    const c = src[i]
    if (c === '\n') {
      line++
      i++
      continue
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      i++
      continue
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      i += 2
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') line++
        i++
      }
      i += 2
      continue
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i
      while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++
      out.push({ t: 'id', v: src.slice(i, j), line })
      i = j
      continue
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let j = i
      let isFloat = false
      while (j < n && /[0-9_.]/.test(src[j])) {
        if (src[j] === '.') isFloat = true
        j++
      }
      if (src[j] === 'e' || src[j] === 'E') {
        isFloat = true
        j++
        if (src[j] === '+' || src[j] === '-') j++
        while (j < n && /[0-9]/.test(src[j])) j++
      }
      let suffix = ''
      if (/[lLfFdD]/.test(src[j] ?? '')) {
        suffix = src[j]
        if (/[fFdD]/.test(suffix)) isFloat = true
        j++
      }
      const raw = src.slice(i, j - (suffix ? 1 : 0))
      out.push({ t: 'num', v: raw, n: Number(raw), line })
      i = j
      continue
    }
    if (c === '"') {
      let j = i + 1
      let s = ''
      while (j < n && src[j] !== '"') {
        if (src[j] === '\\') {
          s += unescape(src[j + 1])
          j += 2
        } else {
          s += src[j]
          j++
        }
      }
      out.push({ t: 'str', v: s, line })
      i = j + 1
      continue
    }
    if (c === "'") {
      let j = i + 1
      let s = ''
      while (j < n && src[j] !== "'") {
        if (src[j] === '\\') {
          s += unescape(src[j + 1])
          j += 2
        } else {
          s += src[j]
          j++
        }
      }
      out.push({ t: 'chr', v: s, line })
      i = j + 1
      continue
    }
    const three = src.slice(i, i + 3)
    if (OPS3.includes(three)) {
      out.push({ t: 'op', v: three, line })
      i += 3
      continue
    }
    const two = src.slice(i, i + 2)
    if (OPS2.includes(two)) {
      out.push({ t: 'op', v: two, line })
      i += 2
      continue
    }
    if (c === '≤') {
      out.push({ t: 'op', v: '<=', line })
      i++
      continue
    }
    if (c === '≥') {
      out.push({ t: 'op', v: '>=', line })
      i++
      continue
    }
    if (c === '≠') {
      out.push({ t: 'op', v: '!=', line })
      i++
      continue
    }
    out.push({ t: 'op', v: c, line })
    i++
  }
  out.push({ t: 'eof', v: '', line })
  return out
}

function unescape(c: string): string {
  switch (c) {
    case 'n':
      return '\n'
    case 't':
      return '\t'
    case 'r':
      return '\r'
    case '0':
      return '\0'
    case '\\':
      return '\\'
    case '"':
      return '"'
    case "'":
      return "'"
    default:
      return c
  }
}

/* --------------------------------- 语法 --------------------------------- */

const MODIFIERS = new Set([
  'public', 'private', 'protected', 'static', 'final', 'abstract', 'synchronized', 'native', 'transient', 'volatile',
])
const PRIM = new Set(['int', 'long', 'double', 'boolean', 'char'])
const KEYWORD_START = new Set([
  'if', 'for', 'while', 'do', 'return', 'break', 'continue', 'new', 'else', 'class', 'this',
])

/** 顶层裸语句的开头关键字（用户只贴方法体片段时自动包成入口方法） */
const TOP_STMT_KEYWORDS = new Set([
  'for', 'while', 'do', 'if', 'return', 'break', 'continue', 'switch', 'try', 'assert', 'throw',
])

interface MembersCtx {
  classes: ClassDecl[]
  cls: ClassDecl | null
  methods: MethodDecl[]
  globals: ClassField[]
  /** 顶层裸语句：用户只贴方法体片段时收集成隐式入口方法 __main__ */
  implicit: Stmt[] | null
  enums: EnumDecl[]
}

class Parser {
  private p = 0
  constructor(private toks: Tok[]) {}

  private peek(o = 0): Tok {
    return this.toks[Math.min(this.p + o, this.toks.length - 1)]
  }
  private at(v: string): boolean {
    const t = this.peek()
    return (t.t === 'op' || t.t === 'id') && t.v === v
  }
  private eat(v: string): boolean {
    if (this.at(v)) {
      this.p++
      return true
    }
    return false
  }
  private expect(v: string): Tok {
    const t = this.peek()
    if (t.v !== v) throw new JavaError(`期望 "${v}"，实际遇到 "${t.v || '文件末尾'}"`, t.line)
    this.p++
    return t
  }
  private line(): number {
    return this.peek().line
  }

  /* ------------------------------ 顶层 ------------------------------ */

  parseFile(): Program {
    const classes: ClassDecl[] = []
    const methods: MethodDecl[] = []
    const enums: EnumDecl[] = []
    const ctx: MembersCtx = { classes, cls: null, methods, globals: [], implicit: null, enums }
    while (this.peek().t !== 'eof') {
      if (this.at('import') || this.at('package')) {
        while (this.peek().t !== 'eof' && !this.at(';')) this.p++
        this.eat(';')
        continue
      }
      this.parseMembers(ctx)
    }
    // 若整段代码没有任何类和显式方法，将顶层非 static 变量声明视为隐式入口的局部变量
    if (classes.length === 0 && methods.length === 0 && ctx.globals.length > 0) {
      const varStmts: Stmt[] = []
      const kept: ClassField[] = []
      for (const g of ctx.globals) {
        if (!g.isStatic) {
          varStmts.push({ k: 'var', type: g.type, items: [{ name: g.name, init: g.init }], line: g.line })
        } else {
          kept.push(g)
        }
      }
      if (varStmts.length > 0) {
        ctx.globals = kept
        ctx.implicit = [...varStmts, ...(ctx.implicit ?? [])]
      }
    }
    // 顶层裸语句 → 隐式入口方法（带一个数组参数 a，接住「输入」面板的数据）
    if (ctx.implicit?.length) {
      methods.push({
        name: '__main__',
        ret: { k: 'void' },
        params: [{ type: { k: 'array', of: { k: 'prim', name: 'int' } }, name: 'a' }],
        body: { k: 'block', body: ctx.implicit, line: ctx.implicit[0].line },
        line: ctx.implicit[0].line,
      })
    }
    return { classes, methods, globals: ctx.globals, enums }
  }

  /** 把 `>>` / `>>>` 拆成两个/三个 `>`（嵌套泛型闭合时用，类型上下文不会有移位运算） */
  private splitShift(): void {
    const t = this.toks[this.p]
    if (t && t.t === 'op' && (t.v === '>>' || t.v === '>>>')) {
      const parts = t.v === '>>' ? 2 : 3
      const repl: Tok[] = Array.from({ length: parts }, () => ({ t: 'op', v: '>', line: t.line }))
      this.toks.splice(this.p, 1, ...repl)
    }
  }

  private skipGenerics() {
    let depth = 0
    do {
      if (this.at('<')) depth++
      else if (this.at('>')) depth--
      else if (this.at('>>')) depth -= 2
      else if (this.at('>>>')) depth -= 3
      this.p++
    } while (depth > 0 && this.peek().t !== 'eof')
  }

  /** 类 / 接口 / 枚举声明（含嵌套）。类被结构化捕获，接口与枚举整体跳过。 */
  private parseClass(classes: ClassDecl[], enums: EnumDecl[], line: number) {
    this.expect('class')
    const nameTok = this.peek()
    if (nameTok.t !== 'id') throw new JavaError('class 后缺少类名', nameTok.line)
    const name = nameTok.v
    this.p++
    if (this.at('<')) this.skipGenerics()
    // extends X implements Y —— 语义不支持，跳过到类体
    while (!this.at('{') && !this.at(';') && this.peek().t !== 'eof') this.p++
    const cls: ClassDecl = { name, fields: [], methods: [], line }
    if (this.eat(';')) {
      classes.push(cls)
      return
    }
    this.expect('{')
    this.parseMembers({ classes, cls, methods: [], globals: [], implicit: null, enums: enums ?? [] })
    this.expect('}')
    classes.push(cls)
  }

  /** enum 声明：常量映射为其名字字符串（不支持带方法/构造器的复杂枚举） */
  private parseEnum(ctx: MembersCtx, line: number) {
    this.expect('enum')
    const nameTok = this.peek()
    if (nameTok.t !== 'id') throw new JavaError('enum 后缺少名称', nameTok.line)
    const name = nameTok.v
    this.p++
    if (this.at('<')) this.skipGenerics()
    while (!this.at('{') && !this.at(';') && this.peek().t !== 'eof') this.p++
    const constants: string[] = []
    if (this.eat(';')) {
      ctx.enums.push({ name, constants, line })
      return
    }
    if (!this.at('{')) {
      ctx.enums.push({ name, constants, line })
      return
    }
    this.p++
    while (!this.at('}') && !this.at(';') && this.peek().t !== 'eof') {
      if (this.peek().t === 'id') {
        constants.push(this.peek().v)
        this.p++
      } else this.p++
    }
    this.eat(';')
    // 枚举体（方法/构造器）不支持：整体跳过
    if (this.at('{')) {
      let depth = 0
      do {
        if (this.at('{')) depth++
        if (this.at('}')) depth--
        this.p++
      } while (depth > 0 && this.peek().t !== 'eof')
    } else this.eat('}')
    ctx.enums.push({ name, constants, line })
  }

  private skipBracedDecl() {
    // 已消费 interface/enum 关键字
    while (!this.at('{') && !this.at(';') && this.peek().t !== 'eof') this.p++
    if (this.eat(';')) return
    if (!this.at('{')) return
    this.p++
    let depth = 1
    while (depth > 0 && this.peek().t !== 'eof') {
      if (this.at('{')) depth++
      else if (this.at('}')) depth--
      this.p++
    }
  }

  private parseMembers(ctx: MembersCtx) {
    while (this.peek().t !== 'eof' && !this.at('}')) {
      const startLine = this.line()
      let sawStatic = false
      while (this.peek().t === 'id' && MODIFIERS.has(this.peek().v)) {
        if (this.peek().v === 'static') sawStatic = true
        this.p++
      }
      if (this.at('@')) {
        this.p++
        this.p++
        // 带参数的注解 @Xxx(...)
        if (this.at('(')) {
          let depth = 0
          do {
            if (this.at('(')) depth++
            if (this.at(')')) depth--
            this.p++
          } while (depth > 0 && this.peek().t !== 'eof')
        }
        continue
      }
      if (this.at('class')) {
        this.parseClass(ctx.classes, ctx.enums, startLine)
        continue
      }
      if (this.at('enum')) {
        this.parseEnum(ctx, startLine)
        continue
      }
      if (this.at('interface')) {
        this.p++
        this.skipBracedDecl()
        continue
      }
      // 构造器：标识符紧跟 '('（仅类体内，如 Edge(int u, int v)）
      if (ctx.cls && this.peek().t === 'id' && this.peek(1).v === '(') {
        const name = this.peek().v
        this.p += 2
        const params = this.parseParams()
        this.expect(')')
        if (this.at('throws')) {
          while (!this.at('{') && this.peek().t !== 'eof') this.p++
        }
        const body = this.parseBlock()
        const vIdx = params.findIndex((pp) => pp.va)
        ctx.cls.methods.push({
          name,
          ret: { k: 'void' },
          params,
          body,
          line: startLine,
          ctor: true,
          cls: ctx.cls.name,
          va: vIdx >= 0 ? vIdx : undefined,
        })
        continue
      }
      // —— 顶层：语句片段 → 隐式入口方法 __main__（贴方法体片段）——
      if (!ctx.cls) {
        const isStmtStart =
          (this.peek().t === 'op' && this.peek().v === '{') ||
          (this.peek().t === 'id' && TOP_STMT_KEYWORDS.has(this.peek().v))
        if (isStmtStart || ctx.implicit !== null) {
          // 方法声明（type name ( ）例外：仍按方法解析
          const save = this.p
          let methodLike = false
          try {
            this.parseType()
            methodLike = this.peek().t === 'id' && this.peek(1).v === '('
          } catch {
            methodLike = false
          }
          this.p = save
          if (!methodLike) {
            if (!ctx.implicit) ctx.implicit = []
            // parseStmt 自带变量声明/空语句/控制流/表达式全部分支
            ctx.implicit.push(this.parseStmt())
            continue
          }
        }
      }
      const declSave = this.p
      let type: PType
      let nameTok: Tok
      try {
        type = this.parseType()
        nameTok = this.peek()
      } catch (err) {
        // 顶层：不是类型开头（dist[0] = 0; 这类语句）→ 按语句收进隐式入口
        if (!ctx.cls && err instanceof JavaError) {
          this.p = declSave
          if (!ctx.implicit) ctx.implicit = []
          ctx.implicit.push(this.parseStmt())
          continue
        }
        throw err
      }
      if (nameTok.t !== 'id') {
        // 顶层：不是「类型 名字」的开头（Arrays.fill(...) 这类表达式语句）
        if (!ctx.cls) {
          this.p = declSave
          if (!ctx.implicit) ctx.implicit = []
          ctx.implicit.push(this.parseStmt())
          continue
        }
        throw new JavaError(`无法识别的成员声明 "${nameTok.v}"`, nameTok.line)
      }
      this.p++
      if (this.at('(')) {
        this.p++
        const params = this.parseParams()
        this.expect(')')
        // 跳过 throws 子句
        if (this.at('throws')) {
          while (!this.at('{') && this.peek().t !== 'eof') this.p++
        }
        const body = this.parseBlock()
        const vIdx = params.findIndex((pp) => pp.va)
        const md: MethodDecl = { name: nameTok.v, ret: type, params, body, line: startLine, va: vIdx >= 0 ? vIdx : undefined }
        if (ctx.cls) {
          md.cls = ctx.cls.name
          ctx.cls.methods.push(md)
        } else {
          ctx.methods.push(md)
        }
        continue
      }
      if (ctx.cls) {
        // 字段声明（可多声明符）：int u, v, weight;  int[] parent;  int x = 3;
        let cur: Tok = nameTok
        for (;;) {
          let init: Expr | null = null
          if (this.eat('=')) init = this.parseExpr()
          ctx.cls.fields.push({ type, name: cur.v, init, line: startLine, isStatic: sawStatic })
          if (!this.eat(',')) break
          cur = this.peek()
          if (cur.t !== 'id') throw new JavaError('字段声明缺少名称', cur.line)
          this.p++
        }
        this.eat(';')
      } else {
        // 顶层字段声明：记录是否带 static（如 static final int INF = ...）
        let cur: Tok = nameTok
        for (;;) {
          let init: Expr | null = null
          if (this.eat('=')) init = this.parseExpr()
          ctx.globals.push({ type, name: cur.v, init, line: startLine, isStatic: sawStatic })
          if (!this.eat(',')) break
          cur = this.peek()
          if (cur.t !== 'id') throw new JavaError('字段声明缺少名称', cur.line)
          this.p++
        }
        this.eat(';')
      }
    }
  }

  private parseParams(): { type: PType; name: string; va?: boolean }[] {
    const params: { type: PType; name: string; va?: boolean }[] = []
    while (!this.at(')')) {
      if (this.at(',')) {
        this.p++
        continue
      }
      const pt = this.parseType()
      // 可变参数：int... a（词法上是三个 '.'）
      let isVa = false
      if (this.at('.')) {
        this.p++
        this.expect('.')
        this.expect('.')
        isVa = true
      }
      let pname = this.peek().v
      if (this.peek().t === 'id') this.p++
      else pname = `arg${params.length}`
      if (this.at('[')) {
        this.p++
        this.expect(']')
      }
      const t = this.maybeArray(pt)
      params.push({ type: isVa ? { k: 'array', of: t } : t, name: pname, va: isVa || undefined })
    }
    return params
  }

  private maybeArray(t: PType): PType {
    let out = t
    while (this.at('[')) {
      this.p++
      this.expect(']')
      out = { k: 'array', of: out }
    }
    return out
  }

  private parseType(allowArray = true): PType {
    const t = this.peek()
    if (t.t !== 'id') throw new JavaError(`期望类型，实际遇到 "${t.v}"`, t.line)
    let base: PType
    if (PRIM.has(t.v)) {
      this.p++
      base = { k: 'prim', name: t.v as 'int' }
    } else if (t.v === 'void') {
      this.p++
      return { k: 'void' }
    } else if (t.v === 'String') {
      this.p++
      base = { k: 'string' }
    } else if (
      (t.v === 'Map' || t.v === 'HashMap' || t.v === 'TreeMap' || t.v === 'LinkedHashMap') &&
      !(t.v === 'Map' && this.peek(1).v === '.')
    ) {
      this.p++
      let key: PType = { k: 'obj', name: 'Integer' }
      let val: PType = { k: 'obj', name: 'Integer' }
      const sorted = t.v === 'TreeMap'
      if (this.at('<')) {
        this.p++
        if (this.at('>')) {
          this.p++ // 菱形 <>
        } else {
          key = this.parseType()
          this.expect(',')
          val = this.parseType()
          this.expectGenericClose()
        }
      }
      base = { k: 'map', key, val, sorted }
    } else if (t.v === 'Set' || t.v === 'HashSet' || t.v === 'TreeSet' || t.v === 'LinkedHashSet') {
      this.p++
      let of: PType = { k: 'obj', name: 'Integer' }
      const kind = t.v === 'TreeSet' ? 'treeset' : 'set'
      if (this.at('<')) {
        this.p++
        if (this.at('>')) {
          this.p++ // 菱形 <>
        } else {
          of = this.parseType()
          this.expectGenericClose()
        }
      }
      base = { k: 'list', of, kind }
    } else if (
      t.v === 'ArrayList' || t.v === 'List' || t.v === 'LinkedList' ||
      t.v === 'Queue' || t.v === 'Deque' || t.v === 'ArrayDeque' ||
      t.v === 'Stack' || t.v === 'PriorityQueue' || t.v === 'Vector'
    ) {
      this.p++
      let kind: 'deque' | 'stack' | 'pq' | undefined
      if (t.v === 'Queue' || t.v === 'Deque' || t.v === 'ArrayDeque' || t.v === 'LinkedList') kind = 'deque'
      else if (t.v === 'Stack' || t.v === 'Vector') kind = 'stack'
      else if (t.v === 'PriorityQueue') kind = 'pq'
      let of: PType = { k: 'obj', name: 'Integer' }
      if (this.at('<')) {
        this.p++
        // 菱形运算符 <> 不写类型参数
        if (this.at('>')) {
          this.p++
        } else {
          of = this.parseType()
          if (this.at('[')) of = this.maybeArray(of)
          this.expectGenericClose()
        }
      }
      base = { k: 'list', of, kind }
    } else {
      this.p++
      let name = t.v
      // 点分类型：Map.Entry<K,V> / java.util.Scanner 这类嵌套或带包名类型
      while (this.at('.') && this.peek(1).t === 'id') {
        name += '.' + this.peek(1).v
        this.p += 2
      }
      // 剥离标准包前缀，使 java.util.Scanner 等价于 Scanner
      const stripped = name.replace(/^(java\.util|java\.lang|java\.io|java\.math)\./, '')
      if (stripped !== name) name = stripped
      // 用户类型也可能带类型参数（Map.Entry<String, Integer>）
      if (this.at('<')) this.skipGenerics()
      if (name === 'String') {
        base = { k: 'string' }
      } else if (name === 'ArrayList' || name === 'List' || name === 'LinkedList') {
        base = { k: 'list', of: { k: 'obj', name: 'Integer' } }
      } else if (name === 'Queue' || name === 'Deque' || name === 'ArrayDeque') {
        base = { k: 'list', of: { k: 'obj', name: 'Integer' }, kind: 'deque' }
      } else if (name === 'Stack' || name === 'Vector') {
        base = { k: 'list', of: { k: 'obj', name: 'Integer' }, kind: 'stack' }
      } else if (name === 'PriorityQueue') {
        base = { k: 'list', of: { k: 'obj', name: 'Integer' }, kind: 'pq' }
      } else if (name === 'Set' || name === 'HashSet' || name === 'LinkedHashSet') {
        base = { k: 'list', of: { k: 'obj', name: 'Integer' }, kind: 'set' }
      } else if (name === 'TreeSet') {
        base = { k: 'list', of: { k: 'obj', name: 'Integer' }, kind: 'treeset' }
      } else if (name === 'Map' || name === 'HashMap' || name === 'LinkedHashMap') {
        base = { k: 'map', key: { k: 'obj', name: 'Integer' }, val: { k: 'obj', name: 'Integer' }, sorted: false }
      } else if (name === 'TreeMap') {
        base = { k: 'map', key: { k: 'obj', name: 'Integer' }, val: { k: 'obj', name: 'Integer' }, sorted: true }
      } else {
        base = { k: 'obj', name }
      }
    }
    return allowArray ? this.maybeArray(base) : base
  }

  /** 泛型闭合：嵌套时 `>>` 是两个 `>`，拆开只消费一个 */
  private expectGenericClose() {
    if (this.at('>')) {
      this.p++
      return
    }
    if (this.at('>>') || this.at('>>>')) {
      this.splitShift()
      this.p++
      return
    }
    const t = this.peek()
    throw new JavaError(`期望 ">"，实际遇到 "${t.v || '文件末尾'}"`, t.line)
  }

  /* ------------------------------ 语句 ------------------------------ */

  private parseBlock(): Stmt {
    const line = this.line()
    this.expect('{')
    const body: Stmt[] = []
    while (this.peek().t !== 'eof' && !this.at('}')) body.push(this.parseStmt())
    this.expect('}')
    return { k: 'block', body, line }
  }

  parseStmt(): Stmt {
    const t = this.peek()
    const line = t.line

    if (this.at('{')) return this.parseBlock()
    if (this.eat(';')) return { k: 'block', body: [], line }

    // 标签语句：name: for(...) / while(...) / do / switch
    if (
      t.t === 'id' &&
      this.peek(1).v === ':' &&
      this.peek(2).t === 'id' &&
      ['for', 'while', 'do', 'switch'].includes(this.peek(2).v)
    ) {
      const label = t.v
      this.p += 2
      const st = this.parseStmt()
      return { ...st, label } as Stmt
    }

    if (this.at('switch')) {
      this.p++
      this.expect('(')
      const disc = this.parseExpr()
      this.expect(')')
      this.expect('{')
      const cases: { match: Expr | null; body: Stmt[]; line: number }[] = []
      while (!this.at('}') && this.peek().t !== 'eof') {
        const cline = this.line()
        let match: Expr | null = null
        if (this.at('case')) {
          this.p++
          match = this.parseExpr()
          this.eat(':')
        } else if (this.at('default')) {
          this.p++
          this.eat(':')
        } else {
          throw new JavaError('switch 里期望 case 或 default', this.line())
        }
        const body: Stmt[] = []
        while (!this.at('}') && !this.at('case') && !this.at('default') && this.peek().t !== 'eof') {
          body.push(this.parseStmt())
        }
        cases.push({ match, body, line: cline })
      }
      this.expect('}')
      return { k: 'switch', disc, cases, line }
    }

    if (this.at('throw')) {
      this.p++
      const e = this.parseExpr()
      this.expect(';')
      return { k: 'throw', e, line }
    }

    if (this.at('try')) {
      this.p++
      const resDecls: Stmt[] = []
      if (this.at('(')) {
        this.p++
        while (!this.at(')') && this.peek().t !== 'eof') {
          const rline = this.line()
          while (this.peek().t === 'id' && MODIFIERS.has(this.peek().v)) this.p++
          const decl = this.tryParseVarDecl(false)
          if (decl) {
            resDecls.push(decl)
          } else {
            const re = this.parseExpr()
            resDecls.push({ k: 'expr', e: re, line: rline })
          }
          if (!this.eat(';')) break
        }
        this.expect(')')
      }
      const body = this.parseBlock()
      const catches: { varName: string; body: Stmt; line: number }[] = []
      while (this.at('catch')) {
        this.p++
        this.expect('(')
        // catch (Exception e) —— 类型忽略（支持 | 多类型）
        while (this.peek().t === 'id' || this.at('.') || this.at('|')) this.p++
        const varName = this.peek().t === 'id' ? this.peek().v : 'e'
        if (this.peek().t === 'id') this.p++
        this.expect(')')
        const cbody = this.parseBlock()
        catches.push({ varName, body: cbody, line: this.line() })
      }
      let fin: Stmt | null = null
      if (this.at('finally')) {
        this.p++
        fin = this.parseBlock()
      }
      const tryStmt: Stmt = { k: 'try', body, catches, fin, line }
      if (resDecls.length) return { k: 'block', body: [...resDecls, tryStmt], line }
      return tryStmt
    }

    if (this.at('if')) {
      this.p++
      this.expect('(')
      const c = this.parseExpr()
      this.expect(')')
      const th = this.parseStmt()
      let f: Stmt | null = null
      if (this.eat('else')) f = this.parseStmt()
      return { k: 'if', c, t: th, f, line }
    }

    if (this.at('while')) {
      this.p++
      this.expect('(')
      const c = this.parseExpr()
      this.expect(')')
      const body = this.parseStmt()
      return { k: 'while', c, body, line }
    }

    if (this.at('do')) {
      this.p++
      const body = this.parseStmt()
      this.expect('while')
      this.expect('(')
      const c = this.parseExpr()
      this.expect(')')
      this.eat(';')
      return { k: 'do', body, c, line }
    }

    if (this.at('for')) {
      this.p++
      this.expect('(')
      // for-each 判定：Type name ':'
      const save = this.p
      let isEach = false
      try {
        if (this.peek().t === 'id') {
          this.parseType()
          if (this.peek().t === 'id' && this.peek(1).v === ':') isEach = true
        }
      } catch {
        isEach = false
      }
      this.p = save
      if (isEach) {
        const type = this.parseType()
        const name = this.peek().v
        this.p++
        this.expect(':')
        const it = this.parseExpr()
        this.expect(')')
        const body = this.parseStmt()
        return { k: 'foreach', type, name, it, body, line }
      }
      let init: Stmt | null = null
      if (!this.at(';')) init = this.parseForInit()
      this.expect(';')
      const c = this.at(';') ? null : this.parseExpr()
      this.expect(';')
      const upd: Expr[] = []
      while (!this.at(')')) {
        upd.push(this.parseExpr())
        if (!this.eat(',')) break
      }
      this.expect(')')
      const body = this.parseStmt()
      return { k: 'for', init, c, upd, body, line }
    }

    if (this.at('return')) {
      this.p++
      if (this.eat(';')) return { k: 'return', e: null, line }
      const e = this.parseExpr()
      this.expect(';')
      return { k: 'return', e, line }
    }

    if (this.at('break')) {
      this.p++
      let label: string | undefined
      if (this.peek().t === 'id') {
        label = this.peek().v
        this.p++
      }
      this.eat(';')
      return { k: 'break', label, line }
    }

    if (this.at('continue')) {
      this.p++
      let label: string | undefined
      if (this.peek().t === 'id') {
        label = this.peek().v
        this.p++
      }
      this.eat(';')
      return { k: 'continue', label, line }
    }

    // 变量声明？Type name (= | , | ; | [ )
    const decl = this.tryParseVarDecl()
    if (decl) return decl

    const e = this.parseExpr()
    this.expect(';')
    return { k: 'expr', e, line }
  }

  private parseForInit(): Stmt {
    const decl = this.tryParseVarDecl(false)
    if (decl) return decl
    const line = this.line()
    const e = this.parseExpr()
    return { k: 'expr', e, line }
  }

  private tryParseVarDecl(expectSemi = true): Stmt | null {
    const save = this.p
    const line = this.line()
    try {
      if (this.peek().t !== 'id' || KEYWORD_START.has(this.peek().v)) return null
      const type = this.parseType()
      if (this.peek().t !== 'id') {
        this.p = save
        return null
      }
      const items: { name: string; init: Expr | null }[] = []
      for (;;) {
        const nm = this.peek().v
        this.p++
        // int a[] 写法
        while (this.at('[')) {
          this.p++
          this.expect(']')
        }
        let init: Expr | null = null
        if (this.eat('=')) init = this.parseExpr()
        items.push({ name: nm, init })
        if (!this.eat(',')) break
      }
      if (expectSemi) this.expect(';')
      return { k: 'var', type, items, line }
    } catch {
      this.p = save
      return null
    }
  }

  /* ------------------------------ 表达式 ----------------------------- */

  parseExpr(): Expr {
    return this.parseAssign()
  }

  private parseAssign(): Expr {
    const left = this.parseTernary()
    const t = this.peek()
    if (t.t === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>='].includes(t.v)) {
      this.p++
      const value = this.parseAssign()
      return { k: 'assign', op: t.v, target: left, value, line: t.line }
    }
    return left
  }

  private parseTernary(): Expr {
    const c = this.parseBin(0)
    if (this.at('?')) {
      const line = this.line()
      this.p++
      const a = this.parseAssign()
      this.expect(':')
      const b = this.parseAssign()
      return { k: 'ternary', c, a, b, line }
    }
    return c
  }

  private static LEVELS: string[][] = [
    ['||'],
    ['&&'],
    ['|'],
    ['^'],
    ['&'],
    ['==', '!='],
    ['<', '>', '<=', '>='],
    ['<<', '>>', '>>>'],
    ['+', '-'],
    ['*', '/', '%'],
  ]

  private parseBin(level: number): Expr {
    if (level >= Parser.LEVELS.length) return this.parseUnary()
    let left = this.parseBin(level + 1)
    for (;;) {
      // instanceof 与关系运算同级
      if (level === 6 && this.peek().t === 'id' && this.peek().v === 'instanceof') {
        const tk = this.peek()
        this.p++
        const tn = this.peek()
        if (tn.t !== 'id') throw new JavaError('instanceof 后需要类型', tk.line)
        this.p++
        if (this.at('[')) {
          this.p++
          this.expect(']')
        }
        left = { k: 'instanceof', e: left, typeName: tn.v, line: tk.line }
        continue
      }
      const t = this.peek()
      if (t.t !== 'op' || !Parser.LEVELS[level].includes(t.v)) break
      this.p++
      const right = this.parseBin(level + 1)
      left = { k: 'bin', op: t.v, l: left, r: right, line: t.line }
    }
    return left
  }

  private parseUnary(): Expr {
    const t = this.peek()
    if (t.t === 'op' && ['!', '-', '+', '~'].includes(t.v)) {
      this.p++
      const e = this.parseUnary()
      return { k: 'un', op: t.v, e, prefix: true, line: t.line }
    }
    if (t.t === 'op' && (t.v === '++' || t.v === '--')) {
      this.p++
      const e = this.parseUnary()
      return { k: 'un', op: t.v, e, prefix: true, line: t.line }
    }
    // 强制类型转换 (int) x
    if (t.v === '(' && this.peek(1).t === 'id' && PRIM.has(this.peek(1).v) && this.peek(2).v === ')') {
      this.p += 3
      const e = this.parseUnary()
      return { k: 'cast', to: { k: 'prim', name: this.toks[this.p - 2].v as 'int' }, e, line: t.line }
    }
    return this.parsePostfix()
  }

  private parsePostfix(): Expr {
    let e = this.parsePrimary()
    for (;;) {
      const t = this.peek()
      if (t.v === '[') {
        this.p++
        const idx = this.parseExpr()
        this.expect(']')
        e = { k: 'index', arr: e, idx, line: t.line }
        continue
      }
      if (t.v === '.') {
        this.p++
        const name = this.peek().v
        this.p++
        if (this.at('(')) {
          this.p++
          const args = this.parseArgs()
          e = { k: 'call', callee: { k: 'member', obj: e, name, line: t.line }, args, line: t.line }
        } else {
          e = { k: 'member', obj: e, name, line: t.line }
        }
        continue
      }
      if (t.v === '(') {
        this.p++
        const args = this.parseArgs()
        e = { k: 'call', callee: e, args, line: t.line }
        continue
      }
      if (t.v === '++' || t.v === '--') {
        this.p++
        e = { k: 'un', op: t.v, e, prefix: false, line: t.line }
        continue
      }
      break
    }
    return e
  }

  private anonSeq = 0

  private parseArgs(): Expr[] {
    const args: Expr[] = []
    while (!this.at(')')) {
      args.push(this.parseExpr())
      if (!this.eat(',')) break
    }
    this.expect(')')
    return args
  }

  /**
   * lambda 探测：(a, b) -> expr / (long a, long b) -> expr / a -> expr
   * 只在确定是 lambda 时才走此分支，否则回落到普通括号表达式。
   */
  private tryParseLambda(): Expr | null {
    // 单参数无括号：id ->
    if (this.peek().t === 'id' && this.peek(1).v === '->' && !KEYWORD_START.has(this.peek().v)) {
      const line = this.peek().line
      const name = this.peek().v
      this.p += 2
      const body = this.at('{') ? this.parseBlock() : this.parseExpr()
      return { k: 'lambda', params: [name], body, line }
    }
    if (!(this.peek().t === 'op' && this.peek().v === '(')) return null
    // 向前扫描 ( id [, id]* ) -> 或 ( 类型 id [, 类型 id]* ) ->
    let j = this.p + 1
    const params: string[] = []
    for (;;) {
      const tk = this.toks[j]
      if (!tk || tk.t !== 'id') return null
      const nx = this.toks[j + 1]
      if (nx && nx.t === 'id') {
        params.push(nx.v) // 类型 + 参数名，取参数名
        j += 2
      } else {
        params.push(tk.v)
        j += 1
      }
      const sep = this.toks[j]
      if (sep && sep.t === 'op' && sep.v === ',') {
        j++
        continue
      }
      break
    }
    const close = this.toks[j]
    if (!close || !(close.t === 'op' && close.v === ')')) return null
    const arrow = this.toks[j + 1]
    if (!arrow || !(arrow.t === 'op' && arrow.v === '->')) return null
    const line = this.peek().line
    this.p = j + 2
    const body = this.at('{') ? this.parseBlock() : this.parseExpr()
    return { k: 'lambda', params, body, line }
  }

  private parsePrimary(): Expr {
    const t = this.peek()
    const line = t.line
    const lam = this.tryParseLambda()
    if (lam) return lam
    if (t.t === 'num') {
      this.p++
      return { k: 'num', v: t.n ?? Number(t.v), line }
    }
    if (t.t === 'str') {
      this.p++
      return { k: 'str', v: t.v, line }
    }
    if (t.t === 'chr') {
      this.p++
      return { k: 'chr', v: t.v, line }
    }
    if (this.at('(')) {
      this.p++
      const e = this.parseExpr()
      this.expect(')')
      return e
    }
    if (this.at('.') && this.peek(1).v === '.' && this.peek(2).v === '.') {
      this.p += 3
      return {
        k: 'arrlit',
        items: [3, 1, 4, 2].map((v) => ({ k: 'num', v, line })),
        line,
      }
    }
    if (this.at('{')) {
      this.p++
      const items: Expr[] = []
      while (!this.at('}')) {
        items.push(this.parseExpr())
        if (!this.eat(',')) break
      }
      this.expect('}')
      return { k: 'arrlit', items, line }
    }
    if (this.at('new')) {
      this.p++
      // new int[n]：类型部分不吞掉方括号，方括号里是维度表达式
      const base = this.parseType(false)
      const of: PType = base
      // 用户类带类型参数：new Comparator<int[]>() {...}
      if (of.k === 'obj' && this.at('<')) this.skipGenerics()
      if (this.at('(')) {
        this.p++
        // 用户类构造器：new Edge(i, j, w)；容器构造器（拷贝 / 比较器）参数保留
        if (of.k === 'obj') {
          const args = this.parseArgs()
          // 匿名类：new Comparator<int[]>() { public int compare(...) {...} }
          if (this.at('{')) {
            const anon: ClassDecl = { name: `Anon${this.anonSeq++}`, fields: [], methods: [], line: t.line }
            this.expect('{')
            this.parseMembers({ classes: [], cls: anon, methods: [], globals: [], implicit: null, enums: [] })
            this.expect('}')
            return { k: 'newObj', cls: of.name, args, line: t.line, anon }
          }
          return { k: 'newObj', cls: of.name, args, line: t.line }
        }
        const args = this.parseArgs()
        return { k: 'newList', of, args, line }
      }
      // new int[]{1, 2} / new int[][]{{1,2},{3,4}} —— 空维度 + 字面量
      if (this.at('[') && this.peek(1).v === ']') {
        while (this.at('[') && this.peek(1).v === ']') {
          this.p += 2
        }
        const lit = this.parsePrimary() // '{' 数组字面量
        if (lit.k !== 'arrlit') throw new JavaError('new T[]{} 缺少数组字面量', t.line)
        return lit
      }
      const dims: Expr[] = []
      while (this.at('[') && this.peek(1).v !== ']') {
        this.p++
        dims.push(this.parseExpr())
        this.expect(']')
      }
      // 尾部空维度：new int[0][] / new int[n][]（合法 Java，内层维度留空，元素类型多包一层 array）
      let elemOf: PType = of
      while (this.at('[') && this.peek(1).v === ']') {
        this.p += 2
        elemOf = { k: 'array', of: elemOf }
      }
      return { k: 'newArr', of: elemOf, dims, line }
    }
    if (t.t === 'id') {
      this.p++
      if (t.v === 'true') return { k: 'bool', v: true, line }
      if (t.v === 'false') return { k: 'bool', v: false, line }
      if (t.v === 'null') return { k: 'null', line }
      return { k: 'id', name: t.v, line }
    }
    throw new JavaError(`无法解析的表达式，遇到 "${t.v || '文件末尾'}"`, line)
  }
}

export function parseJava(src: string): Program {
  const toks = tokenize(src)
  return new Parser(toks).parseFile()
}
