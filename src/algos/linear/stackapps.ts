import type { AlgoDef } from '../types'
import { strSpec } from '../inputSpecs'

/* ------------------------------- 括号匹配 ------------------------------- */

const SAMPLES = ['{[()()]}', '([)]', '(((']

const BR_CODE = [
  'boolean isValid(String s) {',
  '    Deque<Character> st = new ArrayDeque<>();',
  '    for (int i = 0; i < s.length(); i++) {',
  '        char c = s.charAt(i);',
  '        if (c == \'(\' || c == \'[\' || c == \'{\') {',
  '            st.push(c);                        // 左括号入栈',
  '        } else {',
  '            if (st.isEmpty()) return false;    // 右括号多余',
  '            char top = st.pop();',
  '            if (!match(top, c)) return false;  // 左右类型不匹配',
  '        }',
  '    }',
  '    return st.isEmpty();                       // 栈空才合法',
  '}',
]

export const bracketMatch: AlgoDef = {
  id: 'bracket',
  name: '括号匹配（栈）',
  cat: 'linear',
  blurb: '左括号入栈，右括号出栈配对。栈空且字符串扫完才合法。',
  code: BR_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  theory: (n) => n * 2,
  input: 'scale',
  inputSpec: strSpec('输入括号串（(){}[]）', '({[]})()'),
  notes: [
    {
      title: '三种失败情形',
      body: '① 右括号多余（栈空还来右括号）；② 类型不匹配（弹出的是 ( 却遇到 ]）；③ 左括号多余（扫完栈不空）。三种都要单独判，漏一个就会挂。',
      exam: '408 与笔试都爱考：给出序列判断是否合法，或问「栈内最多同时有几个元素」。',
    },
    {
      title: '栈深度的含义',
      body: '扫描过程中栈的最大深度就是最大嵌套层数。这个量在编译器里用于估算表达式求值所需的空间。',
    },
    {
      title: '只有一种括号时可以用计数器',
      body: '若只需判断单一括号，用平衡计数器（遇左 +1、遇右 −1，中途为负或末尾非零即非法）就够了，O(1) 空间。但多种括号必须用栈，因为要记住「类型 + 顺序」。',
    },
    {
      title: '同样的模型还能干什么',
      body: 'HTML/XML 标签配对、代码块缩进校验、编辑器自动补全、撤销栈。凡是「后进先出 + 配对」的场景都是这个模式。',
    },
  ],
  run(t, input) {
    const customStr = input?.custom?.str as string | undefined
    const pick = Math.floor(Math.abs(Number(input.arr[0] ?? 0))) % SAMPLES.length
    const s = customStr ?? SAMPLES[pick]
    const sv = t.str('s', [{ label: '表达式', cells: s.split('') }], { label: '待检查的括号串' })
    const stv = t.sq('st', 'stack', { label: '栈（存左括号）', title: '栈顶' })
    const stack: string[] = []
    const pair: Record<string, string> = { ')': '(', ']': '[', '}': '{' }

    t.out(`括号匹配 · 串 = "${s}"`)
    let ok = true

    for (let i = 0; i < s.length; i++) {
      t.line(3)
      const c = s[i]
      sv.ptr('i', { row: 0, col: i })
      sv.hi(0, i, 'active')
      t.line(4)
      t.vars({ i, c, depth: stack.length })
      if (!'()[]{}'.includes(c)) {
        // 非括号字符（表达式里的字母/数字/运算符）不参与匹配，静默跳过
        sv.unhi()
        continue
      }
      if (c === '(' || c === '[' || c === '{') {
        t.line(6)
        stack.push(c)
        stv.push(c)
        t.vars({ i, c, depth: stack.length })
        t.out(`${i}: '${c}' 是左括号，入栈`)
      } else {
        t.line(8)
        if (stack.length === 0) {
          sv.hi(0, i, 'err')
          t.out(`${i}: '${c}' 是右括号但栈已空 → 不合法`)
          ok = false
          break
        }
        t.line(9)
        const top = stack.pop() as string
        stv.pop()
        t.vars({ i, c, top, depth: stack.length })
        t.line(10)
        t.vars({ i, c, top, match: pair[c] === top, depth: stack.length })
        if (pair[c] !== top) {
          sv.hi(0, i, 'err')
          t.out(`${i}: '${c}' 需要 '${pair[c]}'，但栈顶是 '${top}' → 不合法`)
          ok = false
          break
        }
        sv.hi(0, i, 'ok')
        t.out(`${i}: '${c}' 与栈顶 '${top}' 配对成功`)
      }
      sv.unhi()
    }

    sv.ptr('i', null)
    if (ok) {
      // 只有没在循环里提前返回，才真正执行到 line 13「return st.isEmpty()」
      t.line(13)
      if (stack.length > 0) {
        t.vars({ i: s.length, depth: stack.length, left: stack.join('') })
        t.out(`串扫完但栈内还剩 ${stack.length} 个左括号 [${stack.join(', ')}] → 不合法`)
        ok = false
      } else {
        t.vars({ i: s.length, depth: 0 })
        t.out('串扫完且栈空 → 合法')
      }
    }
    t.out(ok ? '结论：括号完全匹配 ✓' : '结论：不合法 ✗')
    if (ok) for (let i = 0; i < s.length; i++) sv.hi(0, i, 'ok')
  },
}

/* ----------------------------- 中缀转后缀 ------------------------------ */

const EXPR = '3+5*(2-8)/4'

const POST_CODE = [
  'String infixToPostfix(String s) {',
  '    StringBuilder out = new StringBuilder();',
  '    Deque<Character> ops = new ArrayDeque<>();',
  '    for (char c : s.toCharArray()) {',
  '        if (isDigit(c)) { out.append(c); }        // 操作数直接输出',
  '        else if (c == \'(\') ops.push(c);          // 左括号无条件入栈',
  '        else if (c == \')\') {',
  '            while (ops.peek() != \'(\') out.append(ops.pop());',
  '            ops.pop();                             // 弹出并丢弃 \'(\'',
  '        } else {                                   // 运算符',
  '            while (!ops.isEmpty() && prec(ops.peek()) >= prec(c))',
  '                out.append(ops.pop());             // 栈顶优先级不低于它，先输出',
  '            ops.push(c);',
  '        }',
  '    }',
  '    while (!ops.isEmpty()) out.append(ops.pop());',
  '    return out.toString();',
  '}',
]

export const infixToPostfix: AlgoDef = {
  id: 'postfix',
  name: '中缀转后缀（调度场）',
  cat: 'linear',
  blurb: '操作数直接输出，运算符按优先级进出栈，括号控制作用域。转完即可用栈求值。',
  code: POST_CODE,
  complexity: { time: 'O(n)', space: 'O(n)' },
  theory: (n) => n * 2,
  input: 'scale',
  inputSpec: strSpec('输入中缀表达式（+ - * / ( )）', '3+5*(2-8)/4'),
  notes: [
    {
      title: '为什么后缀表达式更容易求值',
      body: '后缀（逆波兰）没有括号、没有优先级。从左到右扫，遇操作数入栈、遇运算符弹出两个数算完压回，最后栈里剩一个数就是结果。这是编译器与计算器的标准做法。',
      exam: '408 高频：给中缀表达式写出后缀形式，或给后缀形式求值。',
    },
    {
      title: '运算符出栈的条件',
      body: '栈顶运算符优先级 ≥ 当前运算符时出栈。`>=` 而不是 `>` 才能保证同级运算符左结合（a-b-c 必须先算 a-b）。右结合运算符（如 ^）改用 `>`。',
    },
    {
      title: '括号的处理',
      body: '左括号入栈时优先级视为最低，从而挡住其它运算符出栈；遇到右括号就一直弹到左括号为止，再把左括号丢掉（后缀里不需要括号）。',
    },
    {
      title: '扫描结束后别忘清栈',
      body: '循环结束后栈里可能还压着运算符，必须全部弹出追加到输出末尾——这是手写时最容易漏的一步。',
    },
  ],
  run(t, input) {
    const customStr = input?.custom?.str as string | undefined
    const expr = customStr ?? EXPR
    const sv = t.str('s', [{ label: '中缀', cells: expr.split('') }], { label: '中缀表达式' })
    const ops = t.sq('ops', 'stack', { label: '运算符栈', title: '栈顶' })
    const out = t.sq('out', 'queue', { label: '后缀输出', title: '输出' })
    const prec = (c: string) => (c === '+' || c === '-' ? 1 : c === '*' || c === '/' ? 2 : 0)
    const stack: string[] = []
    const output: string[] = []
    const emit = (c: string) => {
      output.push(c)
      out.push(c)
    }

    t.out(`中缀转后缀 · 表达式 "${expr}"`)
    let badParen = false // 右括号找不到匹配的左括号时置位，收尾不再误报
    for (let i = 0; i < expr.length; i++) {
      const c = expr[i]
      t.line(4)
      sv.ptr('i', { row: 0, col: i })
      if (c === ' ') continue // 空格不参与转换，静默跳过（视图仍显示完整表达式）
      sv.hi(0, i, 'active')
      if (/[0-9]/.test(c)) {
        t.line(5)
        emit(c) // 先输出，再采集变量，outN 才是更新后的长度
        t.vars({ c, outN: output.length })
        t.out(`${i}: '${c}' 是操作数 → 直接输出`)
      } else if (c === '(') {
        t.line(6)
        stack.push(c)
        ops.push(c)
        t.vars({ c, top: c, depth: stack.length, outN: output.length })
        t.out(`${i}: '(' 入栈`)
      } else if (c === ')') {
        t.line(7)
        t.vars({ c, top: stack.length ? stack[stack.length - 1] : null, outN: output.length })
        while (stack.length > 0 && stack[stack.length - 1] !== '(') {
          t.line(8)
          const top = stack.pop() as string
          ops.pop()
          emit(top)
          t.vars({ c, top, outN: output.length, depth: stack.length })
          t.out(`  弹出 '${top}' 输出`)
        }
        t.line(9)
        if (stack.length === 0) {
          // 右括号没有对应的左括号：明确报错，不再硬弹空栈
          sv.hi(0, i, 'err')
          t.out(`${i}: ')' 找不到匹配的左括号 → 括号不匹配`)
          sv.ptr('i', null)
          return
        }
        stack.pop()
        ops.pop()
        t.vars({ c, top: '(', depth: stack.length, outN: output.length })
        t.out(`  弹出并丢弃 '('`)
      } else if (c === '+' || c === '-' || c === '*' || c === '/') {
        t.line(10)
        t.vars({ c, top: stack.length ? stack[stack.length - 1] : null, depth: stack.length, outN: output.length })
        while (
          stack.length > 0 &&
          stack[stack.length - 1] !== '(' &&
          prec(stack[stack.length - 1]) >= prec(c)
        ) {
          t.line(11)
          const top = stack.pop() as string
          ops.pop()
          emit(top)
          t.vars({ c, top, outN: output.length, depth: stack.length })
          t.out(`  栈顶 '${top}' 优先级 ≥ '${c}'，先输出`)
        }
        t.line(13)
        stack.push(c)
        ops.push(c)
        t.vars({ c, top: c, depth: stack.length, outN: output.length })
        t.out(`  '${c}' 入栈`)
      } else {
        // 其余字符（字母变量等）视作操作数直接输出
        sv.hi(0, i, 'active')
        emit(c)
        t.vars({ c, outN: output.length })
        t.out(`${i}: '${c}' 是操作数 → 直接输出`)
      }
      sv.unhi()
    }
    t.line(16)
    t.vars({ top: stack.length ? stack[stack.length - 1] : null, depth: stack.length, outN: output.length })
    while (stack.length > 0) {
      const top = stack.pop() as string
      ops.pop()
      if (top === '(') {
        t.vars({ top, depth: stack.length, outN: output.length })
        t.out(`收尾：栈里残留 '(' → 左括号多余，括号不匹配`)
        badParen = true
        continue
      }
      emit(top)
      t.vars({ top, depth: stack.length, outN: output.length })
      t.out(`收尾：弹出 '${top}'`)
    }
    sv.ptr('i', null)
    if (badParen) t.out('表达式括号不匹配（左括号多余），后缀结果不完整，仅供演示')
    t.out(`后缀表达式 = ${output.join(' ')}`)
  },
}
