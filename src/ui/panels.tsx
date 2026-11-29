import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AlgoDef } from '../algos/types'
import type { Quiz } from '../core/types'
import { NO_SCALE } from '../algos/scenarios'
import { JAVA_TEMPLATES } from '../algos/custom'
import { HI_CSS, HI_TEXT } from '../viz/colors'
import { Icon } from './Icon'

/* --------------------------------- 代码面板 -------------------------------- */

const KW = new Set([
  'static', 'void', 'int', 'long', 'double', 'char', 'boolean', 'String',
  'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue',
  'new', 'class', 'public', 'private', 'final', 'null', 'true', 'false',
  'this', 'int[]', 'float', 'short', 'byte',
])

function tokenize(src: string) {
  const parts: { t: string; c?: string }[] = []
  const re = /(\/\/.*$)|([A-Za-z_$][\w$]*)|(\d+(?:\.\d+)?)|(\s+)|([^\s])/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    if (m[1]) parts.push({ t: m[1], c: 'cm' })
    else if (m[2]) parts.push({ t: m[2], c: KW.has(m[2]) ? 'kw' : undefined })
    else if (m[3]) parts.push({ t: m[3], c: 'num' })
    else parts.push({ t: m[0] })
  }
  return parts
}

export function CodePanel({
  def,
  line,
  touched,
  vars,
  varsLine,
  varsChanged,
  callStack,
  breakpoints,
  onJump,
  onJumpVar,
  onToggleBreakpoint,
}: {
  def: AlgoDef
  line: number
  touched: number[]
  /** 当前观测行的变量快照（内置算法埋点 / 自定义代码解释器发出） */
  vars: Record<string, string>
  /** 快照所属的代码行：只在 varsLine === line 时显示子行，无观测的行不残留旧值 */
  varsLine: number
  /** 与上一次快照相比值发生变化的变量名，加亮提示 */
  varsChanged: string[]
  /** 当前活跃调用栈帧 */
  callStack?: string[]
  /** 断点行号（播放到这些行自动暂停） */
  breakpoints: number[]
  onJump: (line: number) => void
  onJumpVar?: (varName: string) => void
  onToggleBreakpoint: (line: number) => void
}) {
  const hangOn = line > 0 && varsLine === line && Object.keys(vars).length > 0
  const bpSet = new Set(breakpoints)
  return (
    <div className="code">
      {callStack && callStack.length > 0 && (
        <div className="call-stack-bar" title="当前方法调用栈（栈底 → 栈顶）">
          <span className="cs-depth">栈深 {callStack.length}</span>
          <span className="cs-frames">{callStack.join(' → ')}</span>
        </div>
      )}
      {def.code.map((src, i) => {
        const n = i + 1
        const isActive = line === n
        const hasBp = bpSet.has(n)
        return (
          <div key={n}>
            <div
              className={[
                'code-line',
                isActive ? 'active' : '',
                touched.includes(n) ? 'touched' : '',
                hasBp ? 'has-bp' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onJump(n)}
              title="点击跳到该行的下一次执行处（到底后回绕到首次执行）"
            >
              <span
                className={'bp' + (hasBp ? ' on' : '')}
                title={hasBp ? '取消断点' : '在此行打断点（播放到此暂停）'}
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleBreakpoint(n)
                }}
              >
                {hasBp ? '●' : '·'}
              </span>
              <span className="no">{n}</span>
              <span className="src">
                {tokenize(src).map((p, k) =>
                  p.c ? (
                    <span key={k} className={p.c}>
                      {p.t}
                    </span>
                  ) : (
                    <span key={k}>{p.t}</span>
                  ),
                )}
              </span>
            </div>
            {/* 变量快照悬挂子行：宽度 = 整个面板，永不因代码行长被截断 */}
            {isActive && hangOn && (
              <div className="vars-hang" title="该行执行时的变量值；点击变量名跳到该变量下一次值变化处">
                <span className="hang-arrow">↳</span>
                <span className="hang-body">
                  {Object.entries(vars).map(([k, v]) => (
                    <span
                      key={k}
                      className={'var-pill' + (varsChanged.includes(k) ? ' v-changed' : '')}
                      title={`点击跳到 ${k} 下一次值变化处`}
                      onClick={(e) => {
                        e.stopPropagation()
                        onJumpVar?.(k)
                      }}
                    >
                      {k}={v}
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>
        )
      })}
      <div style={{ marginTop: 10, color: 'var(--fg-dim)', fontSize: 11.5, lineHeight: 1.6 }}>
        点击代码行 → 跳到该行<b>下一次</b>执行；点击悬挂变量 → 跳到变量<b>下次变化处</b>；行号左侧圆点打<b>断点</b>。
      </div>
    </div>
  )
}

/* --------------------------------- 统计面板 -------------------------------- */

export function StatsPanel({
  def,
  counts,
  finalCounts,
  step,
  total,
  n,
  lineHits,
  hist,
  histKey,
  inputStats,
  touched,
}: {
  def: AlgoDef
  counts: Record<string, number>
  finalCounts: Record<string, number>
  step: number
  total: number
  n: number
  /** 各代码行执行次数（代码热度排行数据源） */
  lineHits: Record<number, number>
  /** 主操作按播放进度 12 段的分布（直方图数据源） */
  hist: number[]
  /** 直方图对应的操作维度名 */
  histKey: string
  /** 输入摘要：重复值数与相邻逆序对 */
  inputStats: { n: number; dup: number; inv: number }
  /** 已触达代码行集合 */
  touched: number[]
}) {
  // 全量展示：算法用了什么计数维度就显示什么（分块的「定块比较」、Dijkstra 的「松弛」…）
  const keys = Object.keys(finalCounts).filter((k) => (finalCounts[k] ?? 0) > 0 || (counts[k] ?? 0) > 0)
  const max = Math.max(1, ...keys.map((k) => finalCounts[k] ?? 0))
  const theory = !NO_SCALE.has(def.id) && def.theory ? def.theory(n) : undefined
  // 对照曲线的主操作：优先「比较」；没有比较维度的算法（如 Dijkstra 的松弛）取计数最大的维度
  const primaryKey =
    finalCounts['比较'] !== undefined && finalCounts['比较'] > 0
      ? '比较'
      : [...keys].sort((a, b) => (finalCounts[b] ?? 0) - (finalCounts[a] ?? 0))[0]
  const realCmp = finalCounts[primaryKey] ?? 0
  // 可执行行数：排除空行/孤立花括号/纯注释行，覆盖度分母不再虚高
  const execLines = def.code.filter((l) => {
    const t = l.trim()
    return t !== '' && t !== '}' && t !== '{' && t !== '};' && !t.startsWith('//')
  }).length

  return (
    <div>
      <div className="section-title">实时计数</div>
      <div className="stat-grid">
        {keys.map((k) => (
          <div className="stat" key={k}>
            <div className="k">{k}</div>
            <div className="v">
              {counts[k] ?? 0}
              <small> / {finalCounts[k] ?? 0}</small>
            </div>
          </div>
        ))}
        <div className="stat">
          <div className="k">进度</div>
          <div className="v">
            {step}
            <small> / {total}</small>
          </div>
        </div>
      </div>

      <div className="section-title">复杂度</div>
      <div className="row" style={{ gap: 6 }}>
        <span className="chip blue">时间 {def.complexity.time}</span>
        <span className="chip">空间 {def.complexity.space}</span>
      </div>
      {def.complexity.worst && (
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <span className="chip">最好 {def.complexity.best}</span>
          <span className="chip">最坏 {def.complexity.worst}</span>
        </div>
      )}

      {theory === undefined && NO_SCALE.has(def.id) && (
        <div style={{ marginTop: 12, fontSize: 11.5, color: 'var(--fg-dim)', lineHeight: 1.65 }}>
          本算法的规模由内置{def.cat === 'graph' ? '图' : def.cat === 'string' ? '字典树' : '结构'}决定，
          外部 n 不参与复杂度，因此不做实测对照。
        </div>
      )}

      {theory !== undefined && (
        <>
          <div className="section-title">实测 vs 理论</div>
          <div className="bar-row">
            <span>实测{primaryKey}</span>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{
                  width: `${Math.min(100, (realCmp / Math.max(theory, realCmp, 1)) * 100)}%`,
                  background: 'var(--accent)',
                }}
              />
            </div>
            <span style={{ fontFamily: 'var(--mono)', textAlign: 'right' }}>{realCmp}</span>
          </div>
          <div className="bar-row">
            <span>理论量级</span>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{
                  width: `${Math.min(100, (theory / Math.max(theory, realCmp, 1)) * 100)}%`,
                  background: 'var(--pivot)',
                }}
              />
            </div>
            <span style={{ fontFamily: 'var(--mono)', textAlign: 'right' }}>
              ≈{Math.round(theory)}
            </span>
          </div>
          <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--fg-dim)', lineHeight: 1.6 }}>
            输入规模 n = {n}（{def.maxN ? `演示上限 ${def.maxN}` : '未截断'}）。理论量级按时间复杂度 {def.complexity.time} 估算，实测为真实{primaryKey}次数。
            {realCmp > theory * 1.6 && ' 注意：本组输入触发了接近最坏情况的分支。'}
          </div>
        </>
      )}

      <div className="section-title">各计数占比</div>
      <div className="bars">
        {keys.map((k, i) => (
          <div className="bar-row" key={k}>
            <span>{k}</span>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{
                  width: `${((finalCounts[k] ?? 0) / max) * 100}%`,
                  background: ['var(--warn)', 'var(--danger)', 'var(--ok)'][i % 3],
                }}
              />
            </div>
            <span style={{ fontFamily: 'var(--mono)', textAlign: 'right' }}>
              {finalCounts[k] ?? 0}
            </span>
          </div>
        ))}
      </div>

      {/* ---------------- 新增：执行足迹 / 代码热度 / 操作分布 / 输入摘要 ---------------- */}
      <div className="section-title">执行足迹（当前进度）</div>
      <div className="stat-grid">
        <div className="stat">
          <div className="k">触达可执行行</div>
          <div className="v">
            {touched.length}
            <small> / {execLines}</small>
          </div>
        </div>
        <div className="stat">
          <div className="k">覆盖度</div>
          <div className="v">
            {Math.min(100, Math.round((touched.length / Math.max(1, execLines)) * 100))}
            <small> %</small>
          </div>
        </div>
      </div>

      <div className="section-title">代码热度 TOP5（整次运行）</div>
      <div className="bars">
        {Object.entries(lineHits)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([ln, hits], i) => {
            const maxHit = Math.max(...Object.values(lineHits), 1)
            const src = (def.code[Number(ln) - 1] ?? '').trim()
            return (
              <div className="bar-row" key={ln} title={`第 ${ln} 行：${src}`}>
                <span style={{ maxWidth: 44, flex: 'none' }}>行 {ln}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${(hits / maxHit) * 100}%`,
                      background: ['var(--accent)', 'var(--warn)', 'var(--ok)', 'var(--danger)', 'var(--pivot)'][i % 5],
                    }}
                  />
                </div>
                <span style={{ fontFamily: 'var(--mono)', textAlign: 'right' }}>{hits}</span>
              </div>
            )
          })}
        {Object.keys(lineHits).length === 0 && <div className="empty">尚未执行</div>}
      </div>

      {histKey && (
        <>
          <div className="section-title">操作分布（{histKey}）</div>
          <div className="hist" title={`主操作「${histKey}」按播放进度均分 12 段的分布`}>
            {hist.map((v, i) => {
              const mx = Math.max(...hist, 1)
              return (
                <div
                  key={i}
                  className="hist-bar"
                  style={{
                    height: `${Math.max(4, (v / mx) * 100)}%`,
                    opacity: v === 0 ? 0.25 : 1,
                  }}
                  title={`第 ${i + 1}/12 段：${v} 次`}
                />
              )
            })}
          </div>
          <div style={{ marginTop: 4, fontSize: 11, color: 'var(--fg-dim)' }}>
            播放进度 →（12 等分）。柱高 = 该段{histKey}次数；能看出工作量集中在哪个阶段。
          </div>
        </>
      )}

      {def.input === 'array' && (
        <>
          <div className="section-title">输入摘要</div>
          <div className="stat-grid">
            <div className="stat">
              <div className="k">元素个数</div>
              <div className="v">{inputStats.n}</div>
            </div>
            <div className="stat">
              <div className="k">重复值</div>
              <div className="v">{inputStats.dup}</div>
            </div>
            <div className="stat">
              <div className="k">相邻逆序对</div>
              <div className="v">{inputStats.inv}</div>
            </div>
          </div>
          <div style={{ marginTop: 4, fontSize: 11, color: 'var(--fg-dim)' }}>
            {inputStats.inv === 0 && inputStats.n > 1
              ? '输入完全有序（相邻逆序对为 0）——顺序扫描类算法会走最快路径。'
              : inputStats.dup > 0
                ? `含 ${inputStats.dup} 个重复值——去重/计数类算法的规模会比 n 小。`
                : '相邻逆序对越少，输入越接近有序。'}
          </div>
        </>
      )}
    </div>
  )
}

/* --------------------------------- 考点面板 -------------------------------- */

export function NotesPanel({ def }: { def: AlgoDef }) {
  if (!def.notes?.length) return <div className="empty">该算法暂无考点批注</div>
  return (
    <div>
      {def.notes.map((nt, i) => (
        <div className="note" key={i}>
          <h4>
            <span style={{ color: 'var(--pivot)', marginRight: 6 }}>#{i + 1}</span>
            {nt.title}
          </h4>
          <p>{nt.body}</p>
          {nt.exam && <div className="exam">📌 {nt.exam}</div>}
        </div>
      ))}
    </div>
  )
}

/* ---------------------------------- 日志 ---------------------------------- */

export function LogPanel({ out }: { out: string[] }) {
  if (!out.length) return <div className="empty">还没有输出</div>
  const tail = out.slice(-160)
  return (
    <div>
      {tail.map((l, i) => (
        <div className={'log-line' + (i === tail.length - 1 ? ' last' : '')} key={i}>
          <span className="t">{out.length - tail.length + i + 1}</span>
          <span>{l}</span>
        </div>
      ))}
    </div>
  )
}

/* -------------------------------- 源码编辑器 ------------------------------- */

interface SavedSnippet {
  id: string
  name: string
  code: string
}

const SNIPPET_KEY = 'algo.savedSnippets'

function loadSnippets(): SavedSnippet[] {
  try {
    const raw = localStorage.getItem(SNIPPET_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.name === 'string' && typeof x.code === 'string') : []
  } catch {
    return []
  }
}

function saveSnippets(list: SavedSnippet[]): void {
  try {
    localStorage.setItem(SNIPPET_KEY, JSON.stringify(list))
  } catch {
    /* file:// 或沙箱禁用 localStorage 时忽略 */
  }
}

export function SourcePanel({
  draft,
  setDraft,
  onRun,
  err,
  onTemplate,
  stdinText = '',
  setStdinText,
}: {
  draft: string
  setDraft: (v: string) => void
  onRun: () => void
  err: string | null
  /** 从模板库或收藏夹载入一段示例代码（覆盖当前草稿） */
  onTemplate: (code: string) => void
  stdinText?: string
  setStdinText?: (v: string) => void
}) {
  const taRef = useRef<HTMLTextAreaElement | null>(null)
  const gutterRef = useRef<HTMLDivElement | null>(null)
  const [snippets, setSnippets] = useState<SavedSnippet[]>(() => loadSnippets())
  const [naming, setNaming] = useState(false)
  const [snipName, setSnipName] = useState('')
  const [activeSnipId, setActiveSnipId] = useState('')

  useEffect(() => {
    saveSnippets(snippets)
  }, [snippets])

  useEffect(() => {
    if (gutterRef.current && taRef.current) {
      gutterRef.current.scrollTop = taRef.current.scrollTop
    }
  }, [draft])

  const lineCount = useMemo(() => Math.max(1, draft.split('\n').length), [draft])

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget
    const start = ta.selectionStart
    const end = ta.selectionEnd
    if (e.key === 'Tab') {
      e.preventDefault()
      if (e.shiftKey) {
        // Shift+Tab 减少当前行最多 4 个前导空格
        const lineStart = draft.lastIndexOf('\n', start - 1) + 1
        const before = draft.slice(0, lineStart)
        const line = draft.slice(lineStart)
        const m = line.match(/^( {1,4}|\t)/)
        if (!m) return
        const cut = m[0].length
        const next = before + line.slice(cut)
        setDraft(next)
        requestAnimationFrame(() => {
          ta.selectionStart = Math.max(lineStart, start - cut)
          ta.selectionEnd = Math.max(lineStart, end - cut)
        })
        return
      }
      const next = draft.slice(0, start) + '    ' + draft.slice(end)
      setDraft(next)
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 4
      })
      return
    }
    if (e.key === 'Enter') {
      // 自动继承当前行前导缩进
      const lineStart = draft.lastIndexOf('\n', start - 1) + 1
      const line = draft.slice(lineStart, start)
      const indent = line.match(/^\s*/)?.[0] ?? ''
      const extra = line.trimEnd().endsWith('{') ? '    ' : ''
      if (!indent && !extra) return
      e.preventDefault()
      const ins = '\n' + indent + extra
      const next = draft.slice(0, start) + ins + draft.slice(end)
      setDraft(next)
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + ins.length
      })
    }
  }

  const commitSave = () => {
    const name = snipName.trim() || `代码片段 ${snippets.length + 1}`
    const id = 'u_' + Date.now().toString(36)
    const next = [{ id, name, code: draft }, ...snippets.slice(0, 29)]
    setSnippets(next)
    setActiveSnipId(id)
    setSnipName('')
    setNaming(false)
  }

  const removeActiveSnippet = () => {
    if (!activeSnipId) return
    setSnippets((prev) => prev.filter((x) => x.id !== activeSnipId))
    setActiveSnipId('')
  }

  return (
    <div className="inputs">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="section-title" style={{ margin: 0 }}>
          Java 源码
        </div>
        <span style={{ fontSize: 11, color: 'var(--fg-dim)' }}>支持 Tab 缩进 · {lineCount} 行</span>
      </div>

      <div className="code-editor-wrap">
        <div className="code-gutter" ref={gutterRef} aria-hidden>
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={taRef}
          className="code-edit"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleEditorKeyDown}
          onScroll={(e) => {
            if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop
          }}
          spellCheck={false}
          placeholder="在这里粘贴你的 Java 方法…"
        />
      </div>

      {setStdinText && /\b(Scanner|BufferedReader|InputStreamReader)\b|System\.in/.test(draft) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)' }}>
              标准输入 (System.in)
            </span>
            <span style={{ fontSize: 11, color: 'var(--fg-dim)' }}>
              供 Scanner / BufferedReader 读取；留空则自动使用「输入」面板数组
            </span>
          </div>
          <textarea
            className="field"
            style={{ width: '100%', minHeight: 54, resize: 'vertical', fontFamily: 'var(--mono)', fontSize: 12 }}
            value={stdinText}
            onChange={(e) => setStdinText(e.target.value)}
            placeholder="例如：10 3（空格或换行分隔，供 sc.nextInt() 等依次读取）"
          />
        </div>
      )}

      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn primary" onClick={onRun}>
          运行 ▶
        </button>
        <select
          className="field"
          style={{ maxWidth: 186, fontSize: 11.5 }}
          value=""
          title="载入内置模板或我的收藏（覆盖当前草稿）"
          onChange={(e) => {
            const val = e.target.value
            const sn = snippets.find((x) => x.id === val)
            if (sn) {
              setActiveSnipId(sn.id)
              onTemplate(sn.code)
              return
            }
            const tp = JAVA_TEMPLATES.find((x) => x.id === val)
            if (tp) {
              setActiveSnipId('')
              onTemplate(tp.code)
            }
          }}
        >
          <option value="">载入模板 / 收藏…</option>
          {snippets.length > 0 && (
            <optgroup label="★ 我的收藏">
              {snippets.map((sn) => (
                <option key={sn.id} value={sn.id}>
                  ★ {sn.name}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="内置演示模板">
            {JAVA_TEMPLATES.map((tp) => (
              <option key={tp.id} value={tp.id}>
                {tp.name}
              </option>
            ))}
          </optgroup>
        </select>
        <button
          className="btn sm"
          onClick={() => setNaming((v) => !v)}
          title="将当前草稿保存到本地收藏夹"
        >
          ★ 收藏
        </button>
        {activeSnipId && (
          <button
            className="btn sm"
            style={{ color: 'var(--danger)' }}
            onClick={removeActiveSnippet}
            title="删除当前选中的本地收藏"
          >
            删除收藏
          </button>
        )}
      </div>

      {naming && (
        <div className="row">
          <input
            className="field"
            style={{ flex: 1, fontSize: 12 }}
            value={snipName}
            onChange={(e) => setSnipName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitSave()
              if (e.key === 'Escape') setNaming(false)
            }}
            placeholder="给这段代码起个名字（回车保存）…"
            autoFocus
          />
          <button className="btn sm primary" onClick={commitSave}>
            保存
          </button>
          <button className="btn sm" onClick={() => setNaming(false)}>
            取消
          </button>
        </div>
      )}

      {err && <div className="err-box">{err}</div>}
      <div style={{ fontSize: 11.5, color: 'var(--fg-dim)', lineHeight: 1.75 }}>
        入口写 <code>static void solve(int[] a)</code> 或完整 <code>main</code> 程序，支持自定义类（含
        ListNode 链表 / TreeNode 树 / Edge 图边集自动成像）。
      </div>
    </div>
  )
}

/* --------------------------------- 提问浮层 -------------------------------- */

export function QuizBox({
  quiz,
  onAnswer,
  onClose,
  onResume,
}: {
  quiz: Quiz
  /** 任一选项被点击（答对答错都算已作答），App 据此解除播放压制 */
  onAnswer: () => void
  /** 手动关闭（×）＝跳过此题，同样解除播放压制 */
  onClose: () => void
  /** 答题后继续播放：关闭浮层并恢复播放 */
  onResume: () => void
}) {
  const [pick, setPick] = useState<number | null>(null)
  return (
    <div className="quiz">
      <h4>
        <Icon name="bolt" size={15} style={{ color: 'var(--pivot)' }} />
        {quiz.q}
        <button className="icon-btn" style={{ marginLeft: 'auto', width: 24, height: 24 }} onClick={onClose}>
          <Icon name="close" size={13} />
        </button>
      </h4>
      <div className="quiz-opts">
        {quiz.options.map((o, i) => (
          <button
            key={i}
            className={
              'quiz-opt' + (pick === null ? '' : i === quiz.answer ? ' right' : pick === i ? ' wrong' : '')
            }
            onClick={() => {
              setPick(i)
              onAnswer()
            }}
          >
            {String.fromCharCode(65 + i)}. {o}
          </button>
        ))}
      </div>
      {pick !== null && (
        <div className="quiz-fb-row">
          <div className="quiz-fb" style={{ color: pick === quiz.answer ? 'var(--ok)' : 'var(--danger)' }}>
            {pick === quiz.answer ? '✓ 正确。' : `✗ 正确答案是 ${String.fromCharCode(65 + quiz.answer)}。`}
            {quiz.hint ?? ''}
          </div>
          <button className="btn sm" onClick={onResume}>
            继续播放 ▶
          </button>
        </div>
      )}
    </div>
  )
}

/* ------------------------------ 高亮语义图例 ------------------------------ */

/** 画布下方的一行颜色图例：9 种高亮语义（比较/写入/就位/…）在此统一说明，避免「颜色全靠猜」 */
export function HiLegend() {
  const keys = Object.keys(HI_TEXT) as (keyof typeof HI_TEXT)[]
  return (
    <div className="hi-legend" title="可视化区里各种颜色的含义">
      <b>高亮</b>
      {keys.map((k) => (
        <span key={k}>
          <i style={{ background: HI_CSS[k] }} />
          {HI_TEXT[k]}
        </span>
      ))}
    </div>
  )
}
