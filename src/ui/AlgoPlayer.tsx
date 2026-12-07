import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MAX_EVENTS } from '../core/tracer'
import { runAlgoTrace } from '../core/runner'
import { SPEEDS, usePlayback } from '../core/player'
import { VIEW_LABEL } from '../core/types'
import { MODE_LABEL, type InputMode } from '../algos/input'
import type { AlgoDef } from '../algos/types'
import { SCENARIO } from '../algos/scenarios'
import { getPresetsForAlgo } from '../algos/presets'
import { ALGOS } from '../algos'
import { makeCustomDef, SAMPLE_JAVA } from '../algos/custom'
import { ViewRenderer } from '../viz/ViewRenderer'
import { CodePanel, HiLegend, LogPanel, NotesPanel, QuizBox, SourcePanel, StatsPanel } from './panels'
import { TracePanel } from './TracePanel'
import { Icon } from './Icon'

export type Tab = 'code' | 'stats' | 'notes' | 'result' | 'log' | 'input' | 'source'

/** 使用查找目标值的算法：输入面板只对这些算法显示「查找目标值」控件 */
const TARGET_ALGOS = new Set(['binarySearch', 'blockSearch', 'twoPointers', 'lowerBound'])

/**
 * 窄屏探测：断点与 styles.css 的手机媒体查询（760px）保持一致。
 * 窄屏下检查器改为底部面板——标签栏常驻、内容按需铺开，动画独占其余高度。
 */
function useNarrowScreen(): boolean {
  const [narrow, setNarrow] = useState(() => {
    // SSR / 非浏览器环境（无 window 或 matchMedia）一律按桌面处理
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia('(max-width: 760px)').matches
  })
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(max-width: 760px)')
    const sync = () => setNarrow(mq.matches)
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return narrow
}

export interface AlgoPlayerProps {
  def: AlgoDef
  mode: InputMode
  setMode: (m: InputMode) => void
  n: number
  setN: (n: number) => void
  seed: number
  setSeed: (fn: number | ((prev: number) => number)) => void
  customText: string
  setCustomText: (s: string) => void
  customApplied: string
  setCustomApplied: (s: string) => void
  targetText: string
  setTargetText: (s: string) => void
  specText: string
  setSpecText: (s: string) => void
  customDraft: string
  setCustomDraft: (s: string) => void
  onRunCustom: (code: string) => void
  runNonce?: number
  quizOn: boolean
  setQuizOn: (fn: boolean | ((prev: boolean) => boolean)) => void
  embed?: boolean
  globalHotkeys?: boolean
  initialStep?: number | null
  onInitialStepConsumed?: () => void
  resetTrigger?: number
  onStepChange?: (step: number, total: number) => void
}

/** 受控算法播放器：整合舞台、播放控制、断点调试器、互动提问与右侧检查器 */
export function AlgoPlayer({
  def,
  mode,
  setMode,
  n,
  setN,
  seed,
  setSeed,
  customText,
  setCustomText,
  customApplied,
  setCustomApplied,
  targetText,
  setTargetText,
  specText,
  setSpecText,
  customDraft,
  setCustomDraft,
  onRunCustom,
  runNonce = 0,
  quizOn,
  setQuizOn,
  embed = false,
  globalHotkeys = true,
  initialStep = null,
  onInitialStepConsumed,
  resetTrigger = 0,
  onStepChange,
}: AlgoPlayerProps) {
  // 记住上次看的面板：手机端下次打开仍停在同一个标签
  const [tab, setTab] = useState<Tab>(() => {
    try {
      return (localStorage.getItem('algo.tab') as Tab | null) ?? 'code'
    } catch {
      return 'code'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('algo.tab', tab)
    } catch {
      /* 隐私模式禁用 localStorage 时忽略 */
    }
  }, [tab])
  const narrow = useNarrowScreen()
  /** 手机端底部面板是否铺开（默认收起，打开即满屏动画） */
  const [sheetOpen, setSheetOpen] = useState(false)
  const sheetMode = narrow && !embed
  const [quizOff, setQuizOff] = useState('')
  const [bps, setBps] = useState<number[]>([])
  const [inspectorOpen, setInspectorOpen] = useState(!embed)

  // 从极简模式切回完整工作台时自动展开右侧检查器；切入极简模式时默认收起以全幅展示动画
  useEffect(() => {
    setInspectorOpen(!embed)
  }, [embed])

  const trace = useMemo(
    () =>
      runAlgoTrace({
        def,
        mode,
        n,
        seed,
        customApplied,
        targetText,
        specText,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, mode, n, seed, customApplied, targetText, runNonce, specText],
  )

  const pb = usePlayback(trace.tl, { globalHotkeys })
  const { bundle, step, total, playing, handleKeyDown: playbackKeyDown } = pb

  useEffect(() => {
    onStepChange?.(step, total)
  }, [step, total, onStepChange])

  const prevResetRef = useRef(resetTrigger)
  useEffect(() => {
    if (resetTrigger !== prevResetRef.current) {
      prevResetRef.current = resetTrigger
      pb.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetTrigger])

  // 步数定位：等目标算法的 trace 就绪后跳一次，然后清除
  useEffect(() => {
    if (initialStep !== null && initialStep > 0) {
      pb.goto(initialStep)
      onInitialStepConsumed?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trace.tl])

  /* ------------------------- 调试器：按行走 / 按行退 / 变量断点 ------------------------- */
  const settleAfterLine = (idx: number): number => {
    const evs = trace.events
    let end = idx + 1
    while (end < evs.length && (evs[end].k === 'vars' || evs[end].k === 'call')) end++
    return end
  }

  const lineStepFrom = (fromStep: number, ln?: number): number | null => {
    const evs = trace.events
    for (let i = Math.max(0, fromStep); i < evs.length; i++) {
      const ev = evs[i]
      if (ev.k !== 'line') continue
      if (ln !== undefined && ev.n !== ln) continue
      return settleAfterLine(i)
    }
    return null
  }

  /** 按行单步（Step Over）：直接快进到下一个 line 事件 */
  const stepOver = () => {
    pb.setPlaying(false)
    const s = lineStepFrom(step)
    pb.goto(s !== null ? Math.min(s, total) : total)
  }

  /** 按行单步后退（Step Back）：退回上一条 line 事件（若当前正在某行末尾，则跳过当前行找再前一条） */
  const stepBackLine = () => {
    pb.setPlaying(false)
    const evs = trace.events
    let curLineIdx = -1
    for (let i = Math.min(step - 1, evs.length - 1); i >= 0; i--) {
      if (evs[i].k === 'line') {
        curLineIdx = i
        break
      }
    }
    if (curLineIdx <= 0) {
      pb.goto(0)
      return
    }
    // 如果当前停在某行刚执行完的位置，继续往前找前一行；否则跳到 curLineIdx 完整状态
    const settledCur = settleAfterLine(curLineIdx)
    if (step >= settledCur) {
      for (let i = curLineIdx - 1; i >= 0; i--) {
        if (evs[i].k === 'line') {
          pb.goto(Math.min(settleAfterLine(i), total))
          return
        }
      }
      pb.goto(0)
      return
    }
    pb.goto(Math.min(settledCur, total))
  }

  /** 点击代码行：跳到该行的下一次执行，到底后回绕到首次执行处 */
  const jumpToLine = (ln: number) => {
    pb.setPlaying(false)
    const s = lineStepFrom(step, ln) ?? lineStepFrom(0, ln)
    if (s !== null) pb.goto(Math.min(s, total))
  }

  /** 变量 Watchpoint：跳到指定变量下一次值变化处（到底回绕） */
  const jumpToVarChange = (varName: string) => {
    pb.setPlaying(false)
    const evs = trace.events
    const curVal = bundle.meta.vars[varName]
    const findNext = (start: number, end: number, initPrev: string | undefined): number | null => {
      let prev = initPrev
      for (let i = start; i < end; i++) {
        const ev = evs[i]
        if (ev.k !== 'vars') continue
        if (varName in ev.m) {
          const val = ev.m[varName]
          if (prev !== undefined && val !== prev) return i + 1
          prev = val
        }
      }
      return null
    }
    const next = findNext(step, evs.length, curVal) ?? findNext(0, step, undefined)
    if (next !== null) pb.goto(Math.min(next, total))
  }

  const toggleBp = (ln: number) =>
    setBps((a) => (a.includes(ln) ? a.filter((x) => x !== ln) : [...a, ln]))

  // 断点命中即暂停：同一步恢复播放不重复压停（否则永远起不来）
  const bpHitRef = useRef(-1)
  useEffect(() => {
    if (!playing || !bps.length) return
    if (bps.includes(bundle.meta.line) && bpHitRef.current !== step) {
      bpHitRef.current = step
      pb.setPlaying(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, step, bundle.meta.line, bps])

  // Shift + ↓ = 按行单步；Shift + ↑ = 按行后退
  const stepOverRef = useRef(stepOver)
  stepOverRef.current = stepOver
  const stepBackRef = useRef(stepBackLine)
  stepBackRef.current = stepBackLine
  useEffect(() => {
    if (!globalHotkeys) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowDown' && e.shiftKey) {
        e.preventDefault()
        stepOverRef.current()
      } else if (e.key === 'ArrowUp' && e.shiftKey) {
        e.preventDefault()
        stepBackRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [globalHotkeys])

  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (globalHotkeys) return
    const tag = (e.target as HTMLElement)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    if (e.key === 'ArrowDown' && e.shiftKey) {
      e.preventDefault()
      stepOverRef.current()
      return
    }
    if (e.key === 'ArrowUp' && e.shiftKey) {
      e.preventDefault()
      stepBackRef.current()
      return
    }
    playbackKeyDown(e)
  }

  // 切换算法时重置断点（若非自定义则确保激活 tab 可用）
  useEffect(() => {
    setBps([])
    if (def.id !== 'custom' && tab === 'source') setTab('code')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def.id])

  // 遇到互动提问：未作答时自动暂停；答过（或跳过）就不再压制播放——否则永远死锁
  const quiz = bundle.meta.quiz
  const [quizSolved, setQuizSolved] = useState(false)
  useEffect(() => {
    if (quiz && quizOn && playing && !quizSolved) pb.setPlaying(false)
    if (!quiz) {
      setQuizOff('')
      setQuizSolved(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz, playing, quizSolved, quizOn])

  // 自定义代码报错时自动切到「源码」tab，让错误提醒可见
  useEffect(() => {
    if (trace.err && def.id === 'custom') {
      setTab('source')
      setInspectorOpen(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trace.err, def.id])

  /**
   * 自定义数组框里给出的元素个数（未经截断）。
   * 注意这里**不能用 trace.n**：trace.n 在 random/已有序等模式下等于上方规模滑块的值，
   * 会把「文本框里有 8 个数」显示成「当前有效 24 个元素」，还会把滑块值误报成规模上限。
   */
  const givenCount = customApplied
    .split(/[^0-9.-]+/)
    .map(Number)
    .filter((x) => Number.isFinite(x)).length
  const customValidCount = def.maxN ? Math.min(givenCount, def.maxN) : givenCount

  const tabList: { id: Tab; label: string }[] = [
    ...(def.id === 'custom' ? [{ id: 'source' as Tab, label: '源码' }] : []),
    { id: 'code', label: '代码' },
    { id: 'stats', label: '统计' },
    { id: 'notes', label: '考点' },
    { id: 'result', label: '结果' },
    { id: 'log', label: '日志' },
    { id: 'input', label: '输入' },
  ]

  const workspaceClass =
    'workspace' +
    (def.id === 'custom' && inspectorOpen ? ' wide' : '') +
    (!inspectorOpen ? ' inspector-collapsed' : '')

  return (
    <div
      className={workspaceClass}
      tabIndex={globalHotkeys ? undefined : 0}
      onKeyDown={globalHotkeys ? undefined : handleContainerKeyDown}
      style={globalHotkeys ? undefined : { outline: 'none' }}
    >
      <section className="stage">
        <div className="stage-head">
          <span className="stage-title">{def.name}</span>
          <span className="blurb">{def.blurb}</span>
          {SCENARIO[def.id] && (
            <span className="scenario-wrap">
              <span className="scenario" title="真实场景（悬浮看完整描述）">
                场景 · {SCENARIO[def.id]}
              </span>
              <span className="scenario-pop">
                <b>真实场景</b>
                {SCENARIO[def.id]}
              </span>
            </span>
          )}
          <span className="chip blue">{def.complexity.time}</span>
          {def.input === 'array' && !def.inputSpec && <span className="chip">n = {trace.n}</span>}
          <span
            className="chip"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setInspectorOpen(true)
              setTab('input')
            }}
            title="点击打开输入面板"
          >
            输入：
            {def.inputSpec
              ? specText.trim() && !trace.inputErr
                ? '自定义'
                : '内置示例'
              : def.input === 'scale'
                ? '内置示例'
                : MODE_LABEL[mode]}
          </span>
          {embed && (
            <button
              className="btn sm"
              onClick={() => setInspectorOpen((v) => !v)}
              title={inspectorOpen ? '收起代码与面板，全宽显示动画' : '展开代码与参数面板'}
            >
              {inspectorOpen ? '收起面板' : '代码 / 输入面板'}
            </button>
          )}
        </div>

        <div className="viz-area">
          {quiz && quizOn && quizOff !== quiz.q && (
            <QuizBox
              key={quiz.q}
              quiz={quiz}
              onAnswer={() => setQuizSolved(true)}
              onClose={() => {
                setQuizOff(quiz.q)
                setQuizSolved(true)
              }}
              onResume={() => {
                setQuizOff(quiz.q)
                setQuizSolved(true)
                pb.setPlaying(true)
              }}
            />
          )}
          {trace.err && (
            <div className="view-card" style={{ borderColor: 'var(--danger)' }}>
              <div className="view-card-head" style={{ color: 'var(--danger)' }}>
                运行出错
              </div>
              <pre style={{ margin: 0, fontSize: 12, color: 'var(--fg-2)', whiteSpace: 'pre-wrap' }}>
                {trace.err}
              </pre>
            </div>
          )}
          {/* 当前步骤解说：跟手播放/拖动时间轴，让每一步的数据变化有文字说明 */}
          {(() => {
            const outs = bundle.meta.out
            const last = outs[outs.length - 1]
            if (!last) return null
            return (
              <div className="step-caption" title={last}>
                {last}
              </div>
            )
          })()}
          {trace.specs.map((sp) => {
            const st = bundle.views[sp.id]
            if (!st) return null
            return (
              <div className="view-card" key={sp.id}>
                <div className="view-card-head">
                  {sp.label}
                  <span className="tag">
                    {sp.kind === 'array'
                      ? `n=${(st as { values?: unknown[] }).values?.length ?? 0}`
                      : VIEW_LABEL[sp.kind]}
                  </span>
                </div>
                <ViewRenderer state={st} />
              </div>
            )
          })}
          {trace.specs.length === 0 && total > 0 && !trace.err && (
            <div className="view-card" style={{ gap: 12 }}>
              <div className="view-card-head">
                标量程序实时状态
                <span className="tag">无数组/图结构 · 变量与调用栈跟踪</span>
              </div>
              {bundle.meta.callStack.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 11.5, color: 'var(--fg-dim)' }}>当前调用栈</div>
                  <div style={{ fontFamily: 'var(--mono)', fontSize: 12.5, color: 'var(--fg)' }}>
                    {bundle.meta.callStack.join('  →  ')}
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11.5, color: 'var(--fg-dim)' }}>
                  当前行变量{bundle.meta.line > 0 ? `（第 ${bundle.meta.line} 行）` : ''}
                </div>
                {Object.keys(bundle.meta.vars).length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {Object.entries(bundle.meta.vars).map(([k, v]) => {
                      const changed = bundle.meta.varsChanged.includes(k)
                      return (
                        <div
                          key={k}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 8,
                            background: changed ? 'var(--accent-dim)' : 'var(--bg-2)',
                            border: `1px solid ${changed ? 'var(--accent)' : 'var(--line)'}`,
                            fontFamily: 'var(--mono)',
                            fontSize: 12.5,
                          }}
                        >
                          <span style={{ color: 'var(--fg-dim)', marginRight: 6 }}>{k} =</span>
                          <span style={{ color: 'var(--fg)', fontWeight: 600 }}>{v}</span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: 'var(--fg-dim)' }}>当前步骤暂无局部变量快照</div>
                )}
              </div>
              {bundle.meta.out.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 11.5, color: 'var(--fg-dim)' }}>标准输出</div>
                  <pre
                    style={{
                      margin: 0,
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'var(--bg-2)',
                      border: '1px solid var(--line)',
                      fontFamily: 'var(--mono)',
                      fontSize: 12,
                      color: 'var(--fg)',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {bundle.meta.out.join('\n')}
                  </pre>
                </div>
              )}
            </div>
          )}
          {total === 0 && !trace.err && (
            <div className="empty">该输入没有产生可播放的步骤</div>
          )}
          {trace.truncated && (
            <div className="empty">
              事件已超出 {MAX_EVENTS.toLocaleString()} 上限，动画截断（统计仍为全量）
            </div>
          )}
        </div>

        {/* 手机上颜色图例并入「统计」面板，不再常驻动画区 */}
        {!narrow && <HiLegend />}

        <div className="controls">
          <div className="play-btns">
            <button className="pbtn" title="回到开头 (Home)" onClick={pb.reset}>
              <Icon name="first" size={15} />
            </button>
            <button className="pbtn" title="按行后退：回到上一行代码 (Shift+↑)" onClick={stepBackLine}>
              <Icon name="stepback" size={15} />
            </button>
            <button className="pbtn" title="上一步 (←)" onClick={pb.backward}>
              <Icon name="back" size={15} />
            </button>
            <button className="pbtn main" title="播放 / 暂停 (空格)" onClick={pb.toggle}>
              <Icon name={playing ? 'pause' : 'play'} size={18} />
            </button>
            <button className="pbtn" title="下一步 (→)" onClick={pb.forward}>
              <Icon name="fwd" size={15} />
            </button>
            <button className="pbtn" title="按行单步：快进到下一行代码 (Shift+↓)" onClick={stepOver}>
              <Icon name="stepover" size={15} />
            </button>
            <button className="pbtn" title="跳到结尾 (End)" onClick={() => pb.goto(total)}>
              <Icon name="last" size={15} />
            </button>
          </div>

          <div className="speed-box">
            <span style={{ fontSize: 11.5, color: 'var(--fg-dim)' }}>速度</span>
            <select
              value={pb.speed}
              onChange={(e) => pb.setSpeed(Number(e.target.value))}
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </div>

          <div className="timeline">
            <input
              type="range"
              min={0}
              max={Math.max(1, total)}
              value={step}
              onChange={(e) => pb.goto(Number(e.target.value))}
            />
            <div className="timeline-meta">
              <span>
                step {step} / {total}
              </span>
              <span>{total > 0 ? Math.round((step / total) * 100) : 0}%</span>
            </div>
          </div>

          <button
            className={'btn sm' + (quizOn ? ' primary' : '')}
            title="课堂提问：播放到考点自动弹题并暂停。关掉即为「沉浸看动画」模式"
            onClick={() => setQuizOn((v) => !v)}
          >
            提问 {quizOn ? '开' : '关'}
          </button>
        </div>
      </section>

      {/* ---------------------------- 检查器 ---------------------------- */}
      {(inspectorOpen || sheetMode) && (
        <aside
          className={'inspector' + (sheetMode ? ' sheet' + (sheetOpen ? ' open' : '') : '')}
        >
          <div className="tabs">
            {tabList.map((t) => (
              <button
                key={t.id}
                className={'tab' + (tab === t.id ? ' on' : '')}
                onClick={() => {
                  if (!sheetMode) {
                    setTab(t.id)
                    return
                  }
                  // 手机上：点当前标签＝收起面板，点其它标签＝切换并铺开
                  if (sheetOpen && tab === t.id) setSheetOpen(false)
                  else {
                    setTab(t.id)
                    setSheetOpen(true)
                  }
                }}
              >
                {t.label}
                {t.id === 'notes' && def.notes?.length ? (
                  <span className="badge">{def.notes.length}</span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="tab-body">
            {tab === 'source' && (
              <SourcePanel
                draft={customDraft}
                setDraft={setCustomDraft}
                onTemplate={(code) => setCustomDraft(code)}
                onRun={() => {
                  onRunCustom(customDraft)
                  setTab('code')
                }}
                err={trace.err}
                stdinText={specText}
                setStdinText={setSpecText}
              />
            )}
            {tab === 'code' && (
              <CodePanel
                def={def}
                line={bundle.meta.line}
                touched={bundle.meta.touched}
                vars={bundle.meta.vars}
                varsLine={bundle.meta.varsLine}
                varsChanged={bundle.meta.varsChanged}
                callStack={bundle.meta.callStack}
                breakpoints={bps}
                onJump={jumpToLine}
                onJumpVar={jumpToVarChange}
                onToggleBreakpoint={toggleBp}
              />
            )}
            {tab === 'stats' && (
              <>
                {narrow && <HiLegend />}
                <StatsPanel
                  def={def}
                  counts={bundle.meta.counts}
                  finalCounts={trace.finalCounts}
                  step={step}
                  total={total}
                  n={trace.n}
                  lineHits={trace.stats.lineHits}
                  hist={trace.stats.hist}
                  histKey={trace.stats.histKey}
                  inputStats={trace.stats.input}
                  touched={bundle.meta.touched}
                />
              </>
            )}
            {tab === 'notes' && <NotesPanel def={def} />}
            {tab === 'result' && <LogPanel out={bundle.meta.out} />}
            {tab === 'log' && (
              <TracePanel
                events={trace.events}
                src={def.code}
                isCustom={def.id === 'custom'}
                step={step}
                counts={bundle.meta.counts}
                playing={playing}
                onGoto={pb.goto}
              />
            )}
            {tab === 'input' && (
              <div className="inputs">
                {(() => {
                  const presets = getPresetsForAlgo(def)
                  if (!presets.length) return null
                  return (
                    <>
                      <div className="section-title">典型反例 / 边界预设</div>
                      <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                        {presets.map((pr) => (
                          <button
                            key={pr.label}
                            className="btn sm"
                            title={pr.hint}
                            onClick={() => {
                              if (pr.spec !== undefined) setSpecText(pr.spec)
                              if (pr.arr !== undefined) {
                                setCustomText(pr.arr)
                                setCustomApplied(pr.arr)
                                setMode('custom')
                              }
                              if (pr.target !== undefined) setTargetText(pr.target)
                            }}
                          >
                            {pr.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )
                })()}
                {def.inputSpec ? (
                  <>
                    <div className="section-title">专属数据输入</div>
                    <div style={{ fontSize: 11.5, color: 'var(--fg-dim)', lineHeight: 1.6, marginBottom: 6 }}>
                      {def.inputSpec.hint}
                    </div>
                    <textarea
                      className="field"
                      style={{ width: '100%', minHeight: 90, resize: 'vertical', fontFamily: 'var(--mono)' }}
                      value={specText}
                      onChange={(e) => setSpecText(e.target.value)}
                      placeholder={def.inputSpec.placeholder}
                    />
                    {trace.inputErr && (
                      <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--danger)' }}>
                        ⚠ {trace.inputErr}（已回退到内置示例数据）
                      </div>
                    )}
                    {!trace.inputErr && specText.trim() && (
                      <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--ok)' }}>
                        ✓ 已按输入数据重新运行
                      </div>
                    )}
                  </>
                ) : def.input === 'scale' ? (
                  <>
                    <div className="section-title">数据输入</div>
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--fg-2)',
                        lineHeight: 1.7,
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: 'var(--bg-2)',
                        border: '1px solid var(--line)',
                      }}
                    >
                      本算法使用<b>内置数据结构</b>（图 / 树 / 几何点集等），没有外部输入数组可调。
                      切换到「数组类」算法（排序 / 查找 / DP 等）即可使用数据来源、规模与自定义数组。
                    </div>
                  </>
                ) : (
                  <>
                    {def.id === 'custom' && (
                      <>
                        <div className="section-title">标准输入 (System.in)</div>
                        <div style={{ fontSize: 11.5, color: 'var(--fg-dim)', lineHeight: 1.6, marginBottom: 6 }}>
                          供 Java 代码中的 <code>new Scanner(System.in)</code> 按空格/换行依次读取；留空则自动按下方输入数组提供数据。
                        </div>
                        <textarea
                          className="field"
                          style={{ width: '100%', minHeight: 62, resize: 'vertical', fontFamily: 'var(--mono)' }}
                          value={specText}
                          onChange={(e) => setSpecText(e.target.value)}
                          placeholder="例如：10 3（空格或换行分隔）"
                        />
                      </>
                    )}
                    <div className="section-title">数据来源</div>
                    <div className="row">
                      <select
                        className="field"
                        value={mode}
                        onChange={(e) => setMode(e.target.value as InputMode)}
                      >
                        {(Object.keys(MODE_LABEL) as InputMode[]).map((m) => (
                          <option key={m} value={m}>
                            {MODE_LABEL[m]}
                          </option>
                        ))}
                      </select>
                      <button
                        className="btn sm"
                        onClick={() => setSeed((s) => s + 1)}
                        title="换一组随机数据"
                      >
                        换一组
                      </button>
                    </div>

                    <div className="section-title">
                      规模 n = {n}
                      {def.maxN ? `（上限 ${def.maxN}）` : ''}
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={def.maxN ?? 2000}
                      value={n}
                      onChange={(e) => setN(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--accent)' }}
                    />
                    <div className="row" style={{ gap: 6 }}>
                      {[8, 16, 24, 40, 80, 200, 1000]
                        .filter((v) => !def.maxN || v <= def.maxN)
                        .map((v) => (
                          <button
                            key={v}
                            className={'btn sm' + (n === v ? ' primary' : '')}
                            onClick={() => setN(v)}
                          >
                            {v}
                          </button>
                        ))}
                    </div>

                    <div className="section-title">自定义数组</div>
                    <textarea
                      className="field"
                      style={{ width: '100%', minHeight: 62, resize: 'vertical' }}
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      placeholder="用空格或逗号分隔，例如：5 3 8 1 9"
                    />
                    <div className="row">
                      <button
                        className="btn primary"
                        onClick={() => {
                          setCustomApplied(customText)
                          setMode('custom')
                        }}
                      >
                        应用
                      </button>
                      <span style={{ fontSize: 11.5, color: 'var(--fg-dim)' }}>
                        当前有效：{customValidCount} 个元素
                        {def.maxN && givenCount > def.maxN
                          ? `（输入 ${givenCount} 个，超出上限 ${def.maxN}，已截断）`
                          : ''}
                      </span>
                    </div>

                    {TARGET_ALGOS.has(def.id) && (
                      <>
                        <div className="section-title">查找目标值</div>
                        <div className="row">
                          <input
                            className="field"
                            style={{ width: 100 }}
                            value={targetText}
                            placeholder="留空=自动"
                            onChange={(e) => setTargetText(e.target.value)}
                          />
                          <span style={{ fontSize: 11.5, color: 'var(--fg-dim)' }}>
                            留空时自动取中间元素
                          </span>
                        </div>
                      </>
                    )}

                    <div className="section-title">种子</div>
                    <div className="row">
                      <input
                        className="field"
                        style={{ width: 90 }}
                        value={seed}
                        onChange={(e) => setSeed(Number(e.target.value) || 1)}
                      />
                      <span style={{ fontSize: 11.5, color: 'var(--fg-dim)' }}>
                        同一种子 + 同一模式 = 同一组数据，便于反复对比
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  )
}

export interface StandaloneAlgoPlayerProps {
  initialAlgoId?: string
  initialMode?: InputMode
  initialN?: number
  initialSeed?: number
  initialSpec?: string
  initialJavaSrc?: string
  initialStep?: number
  embed?: boolean
  globalHotkeys?: boolean
}

/** 开箱即用的自包含独立播放器组件：支持在任意 React 页面嵌入指定算法或自定义 Java 沙盘 */
export function StandaloneAlgoPlayer({
  initialAlgoId = 'quick',
  initialMode = 'random',
  initialN = 24,
  initialSeed = 7,
  initialSpec = '',
  initialJavaSrc = SAMPLE_JAVA,
  initialStep,
  embed = true,
  globalHotkeys = false,
}: StandaloneAlgoPlayerProps) {
  const [mode, setMode] = useState<InputMode>(initialMode)
  const [n, setN] = useState(initialN)
  const [seed, setSeed] = useState(initialSeed)
  const [customText, setCustomText] = useState('5 3 8 1 9 2 7 4')
  const [customApplied, setCustomApplied] = useState('5 3 8 1 9 2 7 4')
  const [targetText, setTargetText] = useState('')
  const [specText, setSpecText] = useState(initialSpec)
  const [customSrc, setCustomSrc] = useState(initialJavaSrc)
  const [customDraft, setCustomDraft] = useState(initialJavaSrc)
  const [runNonce, setRunNonce] = useState(0)
  const [quizOn, setQuizOn] = useState(true)
  const [pendingStep, setPendingStep] = useState<number | null>(
    initialStep && initialStep > 0 ? initialStep : null,
  )

  const def = useMemo(() => {
    if (initialAlgoId === 'custom') return makeCustomDef(customSrc)
    return ALGOS.find((a) => a.id === initialAlgoId) ?? ALGOS[0]
  }, [initialAlgoId, customSrc])

  return (
    <AlgoPlayer
      def={def}
      mode={mode}
      setMode={setMode}
      n={Math.min(n, def.maxN ?? n)}
      setN={setN}
      seed={seed}
      setSeed={setSeed}
      customText={customText}
      setCustomText={setCustomText}
      customApplied={customApplied}
      setCustomApplied={setCustomApplied}
      targetText={targetText}
      setTargetText={setTargetText}
      specText={specText}
      setSpecText={setSpecText}
      customDraft={customDraft}
      setCustomDraft={setCustomDraft}
      onRunCustom={(code) => {
        setCustomSrc(code)
        setRunNonce((x) => x + 1)
      }}
      runNonce={runNonce}
      quizOn={quizOn}
      setQuizOn={setQuizOn}
      embed={embed}
      globalHotkeys={globalHotkeys}
      initialStep={pendingStep}
      onInitialStepConsumed={() => setPendingStep(null)}
    />
  )
}
