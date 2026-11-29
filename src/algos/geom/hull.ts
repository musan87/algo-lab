import type { AlgoDef } from '../types'
import { pointsSpec, probesSpec } from '../inputSpecs'
import type { Id, PlanePoint } from '../../core/types'

/* --------------------------------- 凸包 --------------------------------- */

const PTS: PlanePoint[] = [
  { id: 'A', x: 60, y: 70 },
  { id: 'B', x: 130, y: 190 },
  { id: 'C', x: 190, y: 50 },
  { id: 'D', x: 250, y: 160 },
  { id: 'E', x: 320, y: 80 },
  { id: 'F', x: 380, y: 200 },
  { id: 'G', x: 100, y: 120 },
  { id: 'H', x: 210, y: 220 },
  { id: 'I', x: 290, y: 190 },
  { id: 'J', x: 160, y: 130 },
]

const HULL_CODE = [
  'long cross(P o, P a, P b) {',
  '    return (a.x-o.x)*(b.y-o.y) - (a.y-o.y)*(b.x-o.x);',
  '}',
  'int[][] convexHull(P[] p) {',
  '    sort(p);                             // 按 x 升序，x 相同按 y',
  '    int k = 0;  P[] h = new P[2 * p.length];',
  '    for (int i = 0; i < p.length; i++) {  // ① 下凸壳',
  '        while (k >= 2 && cross(h[k-2], h[k-1], p[i]) <= 0) k--;',
  '        h[k++] = p[i];',
  '    }',
  '    for (int i = p.length - 2, t = k + 1; i >= 0; i--) {  // ② 上凸壳',
  '        while (k >= t && cross(h[k-2], h[k-1], p[i]) <= 0) k--;',
  '        h[k++] = p[i];',
  '    }',
  '    return Arrays.copyOf(h, k - 1);       // 首尾重合，去掉一个',
  '}',
]

export const convexHull: AlgoDef = {
  id: 'convexHull',
  name: '凸包（Andrew 单调链）',
  cat: 'geom',
  blurb: '按 x 排序后正扫一遍得下凸壳、反扫一遍得上凸壳。叉积 ≤ 0 就弹栈——这就是「拐向不对」的判定。',
  code: HULL_CODE,
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  input: 'scale',
  inputSpec: pointsSpec,
  notes: [
    {
      title: '叉积的几何含义',
      body: 'cross(o,a,b) > 0 表示 a→b 相对 o 是逆时针（左转），< 0 是顺时针（右转），= 0 三点共线。凸包要保证一路左转，所以遇到 ≤ 0 就把栈顶弹掉。',
      exam: 'ICPC 计算几何的第一道门槛。手推时记住「正数左转、负数右转」，符号写反会让凸包包成反向或漏点。',
    },
    {
      title: '为什么扫两遍',
      body: '第一遍正序扫得到下边界（y 较小的一侧），第二遍逆序扫得到上边界。两段拼起来就是完整凸包，且天然是逆时针顺序。',
    },
    {
      title: '共线点要不要保留',
      body: '判据写 `<= 0` 会把共线点弹掉（凸包顶点最少）；写 `< 0` 则保留共线点。题目若要求「凸包上的所有点」就必须用后者。',
    },
    {
      title: '常见变形',
      body: '求凸包直径（旋转卡壳）、最小包围矩形、半平面交、凸包面积（鞋带公式）。这些都以凸包为地基。',
    },
  ],
  run(t, input) {
    const pts = (input?.custom?.points as PlanePoint[] | undefined) ?? PTS
    const ph = t.plane('p', pts, { label: `平面上 ${pts.length} 个点`, unit: 50 })

    t.out(`凸包 · ${pts.length} 个点`)
    t.line(5)
    // 坐标完全重合的点只保留一个：否则「全部重合」的点集会算出含重复顶点的假凸包
    const seenXY = new Set<string>()
    const uniq: PlanePoint[] = []
    for (const p of pts) {
      const k = `${p.x},${p.y}`
      if (seenXY.has(k)) continue
      seenXY.add(k)
      uniq.push(p)
    }
    const sorted = [...uniq].sort((a, b) => a.x - b.x || a.y - b.y)
    t.out(`按 x 排序：${sorted.map((p) => p.id).join(' → ')}`)
    for (const p of sorted) ph.hi(p.id, 'visit')

    const cross = (o: PlanePoint, a: PlanePoint, b: PlanePoint) =>
      (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)

    const P = new Map(sorted.map((p) => [p.id, p]))
    const h: Id[] = []
    const seg = (a: Id, b: Id, st: 'ok' | 'dim') => ph.seg(a, b, st)

    // 点不足 3 个（含全部重合）时凸包退化：直接给结论，别走单调链算出重复顶点
    if (sorted.length < 3) {
      t.line(6)
      t.vars({ k: 0 })
      t.line(15)
      t.vars({ k: sorted.length })
      ph.ptr('i', null)
      ph.unhi()
      if (sorted.length === 2) ph.seg(sorted[0].id, sorted[1].id, 'ok')
      ph.poly(sorted.map((p) => p.id))
      for (const p of sorted) ph.hi(p.id, 'path')
      const shape = sorted.length === 1 ? '一个点' : '一条线段'
      t.out(`不同位置的点只有 ${sorted.length} 个，凸包退化为${shape}`)
      t.out(`凸包顶点：${sorted.map((p) => p.id).join(' → ') || '（空）'}`)
      t.out('提示：至少需要 3 个不重合的点，才能围出有面积的凸包')
      return
    }

    const lowerFinal = new Set<string>() // 下凸壳最终边（规范化 key），上链弹栈别把它们抹灰

    t.line(7)
    t.out('—— ① 正序扫下凸壳 ——')
    let quizzedHull = false
    for (const p of sorted) {
      t.line(8)
      t.vars({ p: p.id, k: h.length })
      ph.ptr('i', p.id)
      while (h.length >= 2) {
        const o = P.get(h[h.length - 2]) as PlanePoint
        const a = P.get(h[h.length - 1]) as PlanePoint
        const c = cross(o, a, p)
        t.cnt('叉积判定')
        if (c > 0) break
        t.line(8)
        t.vars({ k: h.length, p: p.id, top: a.id, c })
        if (!lowerFinal.has([h[h.length - 2], h[h.length - 1]].sort().join('|')))
          seg(h[h.length - 2], h[h.length - 1], 'dim')
        ph.hi(h[h.length - 1], 'dim')
        t.out(`  弹掉 ${a.id}：cross(${o.id},${a.id},${p.id}) = ${c} ≤ 0（右转或共线）`)
        if (!quizzedHull) {
          quizzedHull = true
          t.quiz({
            q: 'Andrew 求凸包时 cross(o,a,b) ≤ 0 就把栈顶 a 弹掉，这判定的是什么？',
            options: [
              'a 处出现右转或三点共线，a 不在凸包边界上（会被包进内部或边上）',
              'a 处左转，说明 a 是凸包顶点必须保留',
              'a 到 b 的距离太近，需要去重',
            ],
            answer: 0,
            hint: '凸包要求一路「左转」。cross > 0 是左转保留；≤ 0 说明在当前方向上是右转或共线，a 会落进凸包内部或被两端点连线覆盖，因此弹出。',
          })
        }
        h.pop()
      }
      h.push(p.id)
      t.line(9)
      t.vars({ k: h.length, p: p.id })
      if (h.length >= 2) seg(h[h.length - 2], h[h.length - 1], 'ok')
      ph.hi(p.id, 'ok')
      t.out(`  纳入 ${p.id}，下凸壳 = [${h.join(', ')}]`)
    }

    const lowerSize = h.length
    t.out('—— ② 逆序扫上凸壳 ——')
    for (let i = 0; i + 1 < h.length; i++) {
      lowerFinal.add([h[i], h[i + 1]].sort().join('|'))
    }
    for (let i = sorted.length - 2; i >= 0; i--) {
      const p = sorted[i]
      t.line(11)
      t.vars({ p: p.id, k: h.length })
      ph.ptr('i', p.id)
      while (h.length >= lowerSize + 1) {
        const o = P.get(h[h.length - 2]) as PlanePoint
        const a = P.get(h[h.length - 1]) as PlanePoint
        const c = cross(o, a, p)
        t.cnt('叉积判定')
        if (c > 0) break
        t.line(12)
        t.vars({ k: h.length, p: p.id, top: a.id, c })
        if (!lowerFinal.has([h[h.length - 2], h[h.length - 1]].sort().join('|')))
          seg(h[h.length - 2], h[h.length - 1], 'dim')
        ph.hi(h[h.length - 1], 'dim') // 上凸壳弹栈也要标灰，否则整段上链灰着不动
        t.out(`  弹掉 ${a.id}：cross = ${c} ≤ 0`)
        h.pop()
      }
      h.push(p.id)
      t.line(13)
      t.vars({ k: h.length, p: p.id })
      if (h.length >= 2) seg(h[h.length - 2], h[h.length - 1], 'ok')
      ph.hi(p.id, 'ok') // 入栈点标绿，与下凸壳对称
      t.out(`  纳入 ${p.id}，当前链 = [${h.join(', ')}]`)
    }

    t.line(15)
    const hull = h.slice(0, h.length - 1) // 首尾重合，去掉最后一个
    t.vars({ k: hull.length })
    ph.ptr('i', null)
    ph.unhi()
    ph.poly(hull)
    for (const id of hull) ph.hi(id, 'path')
    t.out(`凸包顶点（逆时针）：${hull.join(' → ')}`)
    t.out(`凸包上有 ${hull.length} 个点，其余 ${pts.length - hull.length} 个在内部`)

    // 鞋带公式算面积
    let area2 = 0
    for (let i = 0; i < hull.length; i++) {
      const a = P.get(hull[i]) as PlanePoint
      const b = P.get(hull[(i + 1) % hull.length]) as PlanePoint
      area2 += a.x * b.y - b.x * a.y
    }
    t.out(`凸包面积（鞋带公式）= ${Math.abs(area2) / 2}`)
  },
}

/* ------------------------------ 叉积与点线距离 ----------------------------- */

const CROSS_CODE = [
  'long cross(P a, P b, P p) {',
  '    return (b.x-a.x)*(p.y-a.y) - (b.y-a.y)*(p.x-a.x);',
  '}',
  '// > 0 左侧，< 0 右侧，= 0 共线',
  'double distToLine(P a, P b, P p) {',
  '    double area2 = Math.abs(cross(a, b, p));  // 叉积 = 平行四边形面积',
  '    double len = Math.hypot(b.x-a.x, b.y-a.y);',
  '    return area2 / len;                       // 面积 / 底 = 高',
  '}',
]

export const crossProduct: AlgoDef = {
  id: 'crossProduct',
  name: '叉积与点线距离',
  cat: 'geom',
  blurb: '叉积的符号判左右、绝对值是平行四边形面积。面积除以底长就是点到直线的距离。',
  code: CROSS_CODE,
  complexity: { time: 'O(1)', space: 'O(1)' },
  theory: () => 1,
  input: 'scale',
  inputSpec: probesSpec,
  notes: [
    {
      title: '一个叉积三种用法',
      body: '符号 → 点在线段哪一侧（判断凸性、判断线段相交）；绝对值 → 平行四边形面积（两倍三角形面积）；除以底长 → 点到直线距离。计算几何里没有比它更常用的工具。',
      exam: 'ICPC 必备。判断两线段是否相交：两次跨立试验，即 cross(a,b,c) 与 cross(a,b,d) 异号，且 cross(c,d,a) 与 cross(c,d,b) 异号。',
    },
    {
      title: '为什么能算面积',
      body: '叉积的几何意义就是「以 a→b 和 a→p 为邻边的平行四边形有向面积」。三角形是它的一半，所以 |cross|/2 就是三角形面积，无需海伦公式。',
    },
    {
      title: '精度与整数',
      body: '坐标是整数时优先用 long 存叉积，避免浮点误差。只有最后算距离除法时才转 double。这是计算几何少踩坑的关键习惯。',
    },
  ],
  run(t, input) {
    const a: PlanePoint = { id: 'A', x: 80, y: 200 }
    const b: PlanePoint = { id: 'B', x: 340, y: 90 }
    const probes =
      (input?.custom?.probes as PlanePoint[] | undefined) ?? [
        { id: 'P1', x: 150, y: 90 },
        { id: 'P2', x: 260, y: 220 },
        { id: 'P3', x: 210, y: 145 },
      ]
    const ph = t.plane('p', [a, b, ...probes], { label: `线段 AB 与 ${probes.length} 个探测点`, unit: 50 })
    ph.seg('A', 'B', 'ok')
    ph.hi(['A', 'B'], 'active')

    const cross = (o: PlanePoint, x: PlanePoint, y: PlanePoint) =>
      (x.x - o.x) * (y.y - o.y) - (x.y - o.y) * (y.x - o.x)

    t.out(`线段 AB，判断 ${probes.length} 个点在它的哪一侧`)
    let quizzedCross = false
    for (const p of probes) {
      t.line(2)
      const c = cross(a, b, p)
      t.vars({ p: p.id, c })
      t.cnt('叉积')
      const side = c > 0 ? '左侧' : c < 0 ? '右侧' : '共线'
      // 左/右/共线是三种合法的几何分类结果，统一中性高亮；语义靠标签区分，不用 ok/err
      ph.hi(p.id, 'active')
      ph.seg(a.id, p.id, 'dim')
      t.out(`cross(A,B,${p.id}) = ${c} → ${side}`)
      if (!quizzedCross) {
        quizzedCross = true
        t.quiz({
          q: 'cross(A,B,P) = (B−A)×(P−A) > 0 时，点 P 在有向线段 A→B 的哪一侧？',
          options: ['左侧', '右侧', '只能确定共线'],
          answer: 0,
          hint: '叉积为正表示 A→B 与 A→P 是逆时针关系，P 落在 A→B 的左半平面。为负是右侧，等于 0 三点共线。',
        })
      }

      t.line(6)
      const area2 = Math.abs(c)
      t.vars({ p: p.id, area2 })
      t.line(7)
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      t.vars({ p: p.id, len: Math.round(len * 100) / 100 })
      t.line(8)
      const dist = area2 / len
      t.vars({ p: p.id, dist: Math.round(dist * 100) / 100 })
      ph.lbl(p.id, `${p.id} ${side} d=${dist.toFixed(1)}`)
      t.out(`  平行四边形面积 = ${area2}，AB 长 = ${len.toFixed(2)}`)
      t.out(`  点 ${p.id} 到直线 AB 的距离 = ${area2} / ${len.toFixed(2)} = ${dist.toFixed(2)}`)
    }
    t.out('提示：把「左/右」换成「同号/异号」就是线段相交的跨立试验')
  },
}
