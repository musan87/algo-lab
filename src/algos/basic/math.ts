import type { AlgoDef } from '../types'
import { hashSpec, tupleSpec } from '../inputSpecs'

/* ------------------------------- GCD / LCM ------------------------------ */

const GCD_CODE = [
  'int gcd(int a, int b) {',
  '    while (b != 0) {',
  '        int t = a % b;      // 余数',
  '        a = b;',
  '        b = t;              // 辗转相除，规模指数级下降',
  '    }',
  '    return a;',
  '}',
  'int lcm(int a, int b) {',
  '    return a / gcd(a, b) * b;   // 先除后乘，防溢出',
  '}',
]

export const gcdLcm: AlgoDef = {
  id: 'gcd',
  name: 'GCD 与 LCM（辗转相除）',
  cat: 'basic',
  blurb: 'gcd(a,b) = gcd(b, a mod b)，反复取余直到 0。复杂度 O(log min(a,b))。',
  code: GCD_CODE,
  complexity: { time: 'O(log min(a,b))', space: 'O(1)' },
  theory: (n) => Math.log2(Math.max(2, n)),
  input: 'scale',
  inputSpec: tupleSpec(['a', 'b'], '1071 462', [
    [1, 99999],
    [1, 99999],
  ]),
  notes: [
    {
      title: '为什么取余能加速',
      body: 'a mod b 一定小于 b，所以每轮两个数中较小的那个至少减半（斐波那契数对是最坏情况），因此只需 O(log) 轮。朴素地从 1 枚举到 min(a,b) 是 O(n)。',
      exam: '408 与竞赛都常用。手算时按 (a,b) → (b,a%b) 逐行写，直到余数为 0。',
    },
    {
      title: 'LCM 为什么要先除后乘',
      body: 'a * b 可能溢出 int（甚至 long）。写成 a / gcd(a,b) * b，先除必能整除，中间结果不会超过答案本身。',
    },
    {
      title: '扩展欧几里得',
      body: '不仅能求 gcd，还能同时求出 ax + by = gcd(a,b) 的一组解，进而求模逆元。这是解同余方程与 RSA 的基础。',
    },
  ],
  run(t, input) {
    const args = input?.custom?.args as number[] | undefined
    const a0 = args?.[0] ?? 1071
    const b0 = args?.[1] ?? 462
    // 先空跑一遍得到真实步数：过程表的行数随输入伸缩（默认 1071/462 正好 3 步）
    let pa = a0
    let pb = b0
    let steps = 0
    while (pb !== 0) {
      const pr = pa % pb
      pa = pb
      pb = pr
      steps++
    }
    const rows = Math.max(1, steps)
    const m = t.matrix('steps', rows, 3, {
      label: '辗转相除过程：每行 (a, b, a mod b)',
      rowLabels: Array.from({ length: rows }, (_, i) => `第${i + 1}步`),
      colLabels: ['a', 'b', 'a % b'],
      fill: null,
    })

    t.out(`gcd(${a0}, ${b0})`)
    let a = a0
    let b = b0
    let step = 0
    while (b !== 0 && step < rows) {
      t.line(2)
      t.vars({ a, b, step })
      t.line(3)
      const r = a % b
      t.vars({ a, b, r })
      m.cell(step, 0, a)
      m.cell(step, 1, b, 'cmp')
      m.cell(step, 2, r, 'ok')
      t.cnt('取余')
      t.out(`  (${a}, ${b}) → 余数 ${r}`)
      t.line(4)
      a = b
      t.line(5)
      b = r
      step++
    }
    t.line(7)
    t.vars({ a, b0, gcd: a })
    // 收尾清掉整张过程表的 cmp/ok：只保留「最后一行 = 最终答案」的配色
    m.unhi()
    if (step > 0) {
      // 最后一行的 b 才是 GCD（a 是上一轮的余数、r=0 只是终止条件）——别标反
      m.cell(step - 1, 0, undefined, 'dim')
      m.cell(step - 1, 1, undefined, 'ok')
      m.cell(step - 1, 2, undefined, 'dim')
    }
    t.out(`gcd = ${a}`)

    t.line(10)
    const l = (a0 / a) * b0
    t.vars({ a: a0, b: b0, lcm: l })
    t.out(`lcm(${a0}, ${b0}) = ${a0} / ${a} × ${b0} = ${l}`)
    t.out(`验证：${a0} × ${b0} = ${a0 * b0}，gcd × lcm = ${a * l}`)
  },
}

/* ------------------------------- 进制转换 ------------------------------ */

const RADIX_CODE = [
  'String toBase(int n, int base) {',
  '    if (n == 0) return "0";',
  '    StringBuilder sb = new StringBuilder();',
  '    while (n > 0) {',
  '        sb.append(DIGITS[n % base]);   // 取最低位',
  '        n /= base;                     // 右移一位（base 进制下）',
  '    }',
  '    return sb.reverse().toString();    // 逆序才是结果',
  '}',
  'int toDecimal(String s, int base) {',
  '    int v = 0;',
  '    for (char c : s.toCharArray())',
  '        v = v * base + valueOf(c);     // 秦九韶算法',
  '    return v;',
  '}',
]

export const radixConvert: AlgoDef = {
  id: 'radix',
  name: '进制转换',
  cat: 'basic',
  blurb: '除基取余、逆序排列。反向用秦九韶（v = v*base + 当前位）累加回来。',
  code: RADIX_CODE,
  complexity: { time: 'O(log_base n)', space: 'O(log n)' },
  theory: (n) => Math.log2(Math.max(2, n)),
  input: 'scale',
  inputSpec: tupleSpec(['n', 'base'], '2024 16', [
    [0, 99999],
    [2, 16],
  ]),
  notes: [
    {
      title: '为什么要逆序',
      body: '取余先得到的是最低位，而书写是从高位到低位，所以要反过来。手写时把余数依次写在右侧、最后从右往左读，就不会错。',
    },
    {
      title: '任意进制互转的技巧',
      body: '借助十进制做中转最直观：base1 → 十进制（秦九韶）→ base2（除基取余）。竞赛里常见的是 2/8/16 互转，可以直接按位分组（3 位一组八进制、4 位一组十六进制）。',
    },
    {
      title: '负数与小数',
      body: '负数先按绝对值转换再加负号（补码表示是另一套规则）。小数部分用「乘基取整」，方向与整数相反——这是常见考点。',
    },
  ],
  run(t, input) {
    const args = input?.custom?.args as number[] | undefined
    const n = args?.[0] ?? 2024
    const base = args?.[1] ?? 2
    const digits = '0123456789ABCDEF'
    // 结果框宽度 = n 在 base 进制下的位数（n = 0 时为 1 位）
    let width = 1
    for (let y = n; y >= base; y = Math.floor(y / base)) width++
    const sv = t.str('out', [{ label: '结果', cells: new Array(width).fill('') }], {
      label: `${n} 转成 ${base} 进制（逐位从低位往高位填）`,
    })

    t.out(`进制转换 · ${n} → ${base} 进制`)
    let x = n
    let pos = width - 1 // 从右往左填
    const got: string[] = []
    if (x === 0) {
      t.line(2)
      sv.set(0, 0, '0')
      sv.hi(0, 0, 'ok')
      got.push('0')
      t.out('  n = 0 → 直接返回 "0"')
    }
    while (x > 0) {
      t.line(4)
      const r = x % base
      t.vars({ n: x, base, r })
      t.line(5)
      sv.set(0, pos, digits[r])
      t.vars({ pos, digit: digits[r] })
      sv.hi(0, pos, 'ok')
      got.unshift(digits[r])
      t.cnt('取余')
      t.out(`  ${x} ÷ ${base} = ${Math.floor(x / base)} 余 ${r} → 该位是 ${digits[r]}`)
      t.line(6)
      x = Math.floor(x / base)
      t.vars({ n: x, base })
      pos--
    }
    t.line(8)
    t.out(`结果（低位先得，逆序读取）：${got.join('')}`)
    t.out(`验证：${n} = ${got.map((d, i) => `${d}×${base}^${got.length - 1 - i}`).join(' + ')}`)

    // 转回来（秦九韶）
    t.line(10)
    let v = 0
    for (const d of got) {
      t.line(12)
      t.line(13)
      v = v * base + digits.indexOf(d)
      t.vars({ d, v })
      t.out(`  秦九韶：v = v×${base} + ${d} = ${v}`)
    }
    t.line(14)
    t.vars({ v, n })
    t.out(`转回十进制 = ${v}（应等于 ${n}）`)
  },
}

/* ------------------------------- 字符串哈希 ------------------------------ */

const HASH_CODE = [
  'void build(char[] s) {',
  '    pw[0] = 1;',
  '    for (int i = 1; i <= n; i++) {',
  '        pw[i] = pw[i-1] * B % MOD;          // B 的幂',
  '        h[i]  = (h[i-1] * B + s[i-1]) % MOD; // 前缀哈希',
  '    }',
  '}',
  'int sub(int l, int r) {                      // s[l..r] 的哈希',
  '    return (h[r+1] - h[l] * pw[r-l+1] % MOD + MOD) % MOD;',
  '}',
]

export const stringHash: AlgoDef = {
  id: 'stringHash',
  name: '字符串哈希（滚动哈希）',
  cat: 'string',
  blurb: '把字符串看成 B 进制大数取模。预处理前缀哈希后，任意子串的哈希都能 O(1) 求出。',
  code: HASH_CODE,
  complexity: { time: 'O(n) 预处理 / O(1) 查询', space: 'O(n)' },
  theory: (n) => n,
  input: 'scale',
  inputSpec: hashSpec,
  notes: [
    {
      title: '子串哈希公式的来历',
      body: 'h[i] 表示前 i 个字符的哈希。要去掉前 l 个字符的影响，就要把 h[l] 左移 (r-l+1) 位再相减——这就是 h[l] * pw[r-l+1] 这一项。加 MOD 再取模是为了防止负数。',
      exam: 'ICPC 字符串题的万金油。判断两个子串是否相等、求最长重复子串、回文判定都能用它替代 KMP/Manacher。',
    },
    {
      title: '冲突与双哈希',
      body: '单模数（如 1e9+7）在恶意构造下会冲突。稳妥做法是双哈希（两个不同模数 + 两个底数），或直接用随机底数。自然溢出（unsigned long long）也可但更易被卡。',
    },
    {
      title: '底数怎么选',
      body: 'B 要大于字符集大小（常见 131、13331），且与模数互质。B 取小写字母集边缘值容易在特定模数下退化。',
    },
  ],
  run(t, input) {
    // 查询写死 s[2..5]，串长必须 ≥ 6；专属 hashSpec 已校验长度，这里只做防御回退
    const customStr = input?.custom?.str as string | undefined
    const str = customStr && customStr.length >= 6 ? customStr.slice(0, 10) : 'abcdefgh'
    const n = str.length
    const B = 131
    const MOD = 1000000007

    const sv = t.str('s', [{ label: '字符串', cells: str.split('') }], {
      label: `s = "${str}"，B = ${B}，MOD = 1e9+7`,
    })
    const pw: number[] = [1]
    const h: number[] = [0]
    const pwh = t.array('pw', [1], { label: 'pw[i] = B^i mod MOD' })
    const hh = t.array('h', [0], { label: 'h[i] = 前 i 个字符的哈希' })

    t.out(`字符串哈希 · s = "${str}"`)
    t.line(3)
    t.vars({ n, B })
    for (let i = 1; i <= n; i++) {
      t.line(4)
      pw[i] = (pw[i - 1] * B) % MOD
      t.vars({ i, 'pw[i]': pw[i] })
      t.line(5)
      h[i] = (h[i - 1] * B + str.charCodeAt(i - 1)) % MOD
      t.vars({ i, 'pw[i]': pw[i], 'h[i]': h[i] })
      pwh.set(i, pw[i])
      hh.set(i, h[i])
      hh.hi(i, 'ok')
      t.cnt('哈希计算')
      t.out(`h[${i}] = (h[${i - 1}]×${B} + '${str[i - 1]}'=${str.charCodeAt(i - 1)}) mod MOD = ${h[i]}`)
    }
    // set() 会自带「写入」红底，且逐项 'ok' 会遮蔽后面的查询目标：先整体清干净
    pwh.unhi()
    hh.unhi()

    const l = 2
    const r = 5
    t.line(8)
    t.vars({ l, r })
    t.line(9) // 公式本体是 return 行，查询计算落在这一行
    const left = (h[l] * pw[r - l + 1]) % MOD
    const val = (h[r + 1] - left + MOD) % MOD
    t.vars({ l, r, 'h[r+1]': h[r + 1], val })
    for (let i = l; i <= r; i++) sv.hi(0, i, 'cmp')
    hh.hi(r + 1, 'ok')
    hh.hi(l, 'cmp') // h[l] 是公式的减数分量，不是「基准」
    t.out(`子串 s[${l}..${r}] = "${str.slice(l, r + 1)}" 的哈希：`)
    t.out(`  h[${r + 1}] − h[${l}] × pw[${r - l + 1}] = ${h[r + 1]} − ${left} = ${val}`)
    t.out('验证：若两段子串哈希相等，就可以认为它们内容相同（O(1) 比较）')
  },
}

/* -------------------------- 扩展欧几里得与模逆元 ------------------------- */

const EXGCD_CODE = [
  'int exgcd(int a, int b) {',
  '    if (b == 0) { x = 1; y = 0; return a; } // 递归基',
  '    int d = exgcd(b, a % b);                // 先递归到底',
  '    int x1 = x, y1 = y, q = a / b;',
  '    x = y1;                                 // 回代系数 x',
  '    y = x1 - q * y1;                        // 回代系数 y',
  '    return d;',
  '}',
  'int modInverse(int a, int m) {',
  '    int d = exgcd(a, m);                    // 互质才有逆元',
  '    return d == 1 ? (x % m + m) % m : -1;',
  '}',
]

export const exgcd: AlgoDef = {
  id: 'exgcd',
  name: '扩展欧几里得与模逆元',
  cat: 'basic',
  blurb:
    '在辗转相除回溯时递推 x = y₁, y = x₁ − ⌊a/b⌋·y₁，同步求出 ax + by = gcd(a,b) 的特解与模逆元。',
  code: EXGCD_CODE,
  complexity: { time: 'O(log min(a,b))', space: 'O(log min(a,b))' },
  theory: (n) => Math.log2(Math.max(2, n)),
  input: 'scale',
  inputSpec: tupleSpec(['a', 'b'], '35 18', [
    [1, 99999],
    [1, 99999],
  ]),
  notes: [
    {
      title: '为什么回溯时能直接算出 (x, y)',
      body: '设下一层求出 b·x₁ + (a mod b)·y₁ = d。把 a mod b = a − ⌊a/b⌋·b 代入并整理：a·y₁ + b·(x₁ − ⌊a/b⌋·y₁) = d，因此本层系数必为 x = y₁、y = x₁ − ⌊a/b⌋·y₁。',
      exam: '竞赛必考：手写填表法自底向上回代，也是解线性同余方程 ax ≡ c (mod m) 的唯一标准工具。',
    },
    {
      title: '模逆元的充要条件与正数化',
      body: 'ax ≡ 1 (mod m) 等价于 ax + my = 1，由裴蜀定理可知当且仅当 gcd(a, m) = 1 时有解。求出的 x 可能是负数，用 (x % m + m) % m 归一化到 [0, m−1]。',
      exam: '高频坑点：m 不一定是质数，费马小定理 a^(m-2) 会失效，此时必须用扩展欧几里得求逆元。',
    },
    {
      title: '通解怎么写',
      body: '求出特解 (x₀, y₀) 后，令 stepX = b / d，stepY = a / d，则所有整数解为 x = x₀ + k·stepX, y = y₀ − k·stepY。最小非负整数解即 (x₀ % stepX + stepX) % stepX。',
    },
  ],
  run(t, input) {
    const args = input?.custom?.args as number[] | undefined
    const a0 = args?.[0] ?? 35
    const b0 = args?.[1] ?? 18

    // 先收集完整递归调用链，确定回溯表格行数
    const frames: { a: number; b: number; q: number }[] = []
    let pa = a0
    let pb = b0
    while (pb !== 0) {
      frames.push({ a: pa, b: pb, q: Math.floor(pa / pb) })
      const r = pa % pb
      pa = pb
      pb = r
    }
    frames.push({ a: pa, b: 0, q: 0 })

    const m = t.matrix('ex', frames.length, 5, {
      label: '扩展欧几里得：下行递推 (a,b,q) → 上行回代 (x,y)',
      rowLabels: frames.map((_, i) => `层${i + 1}`),
      colLabels: ['a', 'b', 'q=⌊a/b⌋', 'x', 'y'],
      fill: null,
    })

    t.out(`扩展欧几里得 · 求 ${a0}x + ${b0}y = gcd(${a0}, ${b0})`)
    t.line(10)
    t.vars({ a: a0, m: b0 })

    // 第一阶段：自顶向下递推压栈
    for (let i = 0; i < frames.length; i++) {
      const { a, b, q } = frames[i]
      t.pushFrame(`exgcd(${a}, ${b})`)
      t.line(1)
      t.vars({ a, b })
      m.cell(i, 0, a, 'active')
      m.cell(i, 1, b, 'active')
      if (b === 0) {
        t.line(2)
        m.cell(i, 2, '—', 'dim')
        m.cell(i, 3, 1, 'ok')
        m.cell(i, 4, 0, 'ok')
        t.cnt('递归层')
        t.out(`触底 b = 0：gcd = ${a}，设初始系数 x = 1, y = 0`)
        t.vars({ a, b, x: 1, y: 0 })
      } else {
        m.cell(i, 2, q, 'cmp')
        t.cnt('递归层')
        t.line(3)
        t.out(`向下递归：exgcd(${b}, ${a % b})（本层 q = ⌊${a}/${b}⌋ = ${q}）`)
      }
    }

    // 第二阶段：自底向上回代 (x, y)
    let x = 1
    let y = 0
    const d = frames[frames.length - 1].a
    t.popFrame()
    for (let i = frames.length - 2; i >= 0; i--) {
      const { a, b, q } = frames[i]
      t.line(4)
      const x1 = x
      const y1 = y
      t.vars({ a, b, q, x1, y1 })
      t.line(5)
      x = y1
      m.cell(i, 3, x, 'swap')
      t.line(6)
      y = x1 - q * y1
      m.cell(i, 4, y, 'ok')
      t.cnt('回代')
      t.vars({ a, b, x, y })
      t.out(`回代层 ${i + 1}：x = ${x}, y = ${x1} − ${q}×${y1} = ${y}（验算 ${a}×(${x}) + ${b}×(${y}) = ${a * x + b * y}）`)
      t.line(7)
      t.popFrame()
    }

    m.unhi()
    m.cell(0, 3, undefined, 'ok')
    m.cell(0, 4, undefined, 'ok')
    t.line(11)
    const inv = d === 1 ? ((x % b0) + b0) % b0 : -1
    t.vars({ d, x, y, inv })
    if (d === 1) {
      t.out(`gcd = 1，故 ${a0} 在模 ${b0} 下的逆元 = (${x} mod ${b0} + ${b0}) mod ${b0} = ${inv}`)
      t.out(`验证：(${a0} × ${inv}) mod ${b0} = ${(a0 * inv) % b0}`)
    } else {
      t.out(`gcd(${a0}, ${b0}) = ${d} ≠ 1，不互质，模逆元不存在（返回 -1）`)
    }
  },
}
