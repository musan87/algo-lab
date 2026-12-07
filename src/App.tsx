import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MODE_LABEL, type InputMode } from './algos/input'
import { ALGOS } from './algos'
import { CATS } from './algos/types'
import { makeCustomDef, SAMPLE_JAVA } from './algos/custom'
import { CompareView } from './ui/CompareView'
import { AlgoPlayer } from './ui/AlgoPlayer'
import { exportStageSnapshot } from './ui/exportView'
import { Icon } from './ui/Icon'

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSetItem(key: string, val: string): void {
  try {
    localStorage.setItem(key, val)
  } catch {
    /* file:// 或沙箱 iframe 禁用 localStorage 时静默忽略 */
  }
}

export default function App() {
  const [embedMode, setEmbedMode] = useState(() => {
    const sp = new URLSearchParams(location.search)
    return sp.get('embed') === '1' || sp.get('minimal') === '1'
  })
  /** 手机端（≤760px）算法目录以抽屉形式滑出，桌面端该状态不产生任何布局影响 */
  const [navOpen, setNavOpen] = useState(false)
  const [theme, setTheme] = useState<'dark' | 'light'>(
    () => (safeGetItem('algo.theme') as 'dark' | 'light') ?? 'dark',
  )
  const [algoId, setAlgoId] = useState(() => safeGetItem('algo.last') ?? 'quick')
  const [mode, setMode] = useState<InputMode>('random')
  const [n, setN] = useState(24)
  const [seed, setSeed] = useState(7)
  const [customText, setCustomText] = useState('5 3 8 1 9 2 7 4')
  const [customApplied, setCustomApplied] = useState('5 3 8 1 9 2 7 4')
  const [targetText, setTargetText] = useState('')
  // ?src=<encodeURIComponent(Java 源码)>：直接带代码打开（可分享自定义代码链接）
  const [customSrc, setCustomSrc] = useState(() => {
    const s = new URLSearchParams(location.search).get('src')
    return s ? s : SAMPLE_JAVA
  })
  const [customDraft, setCustomDraft] = useState(customSrc)
  const [runNonce, setRunNonce] = useState(0)
  const [compareOn, setCompareOn] = useState(false)
  const [cmpIds, setCmpIds] = useState<string[]>(['quick', 'merge', 'insertion', 'bubble'])
  const [q, setQ] = useState('')
  /** 课堂提问总开关：关闭后播放不再弹题、也不因题目暂停（沉浸看动画模式） */
  const [quizOn, setQuizOn] = useState(true)
  /** 专属输入区（inputSpec）的原始文本：实时 parse 驱动重跑 */
  const [specText, setSpecText] = useState('')
  /** 顶栏轻提示（复制链接等） */
  const [toast, setToast] = useState('')
  /** 侧栏分类折叠状态；搜索时强制展开，避免匹配项被藏进收起的分组里 */
  const [collapsedCats, setCollapsedCats] = useState<string[]>(() => {
    const saved = safeGetItem('algo.collapsedCats')
    if (!saved) return []
    try {
      const parsed: unknown = JSON.parse(saved)
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  })
  const [resetTrigger, setResetTrigger] = useState(0)
  const [pendingStep, setPendingStep] = useState<number | null>(null)
  const stepRef = useRef(0)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    safeSetItem('algo.theme', theme)
  }, [theme])
  useEffect(() => {
    safeSetItem('algo.last', algoId)
  }, [algoId])
  useEffect(() => {
    safeSetItem('algo.collapsedCats', JSON.stringify(collapsedCats))
  }, [collapsedCats])

  // 手机端抽屉支持 Esc 关闭：键盘用户不必回到顶栏再点一次菜单按钮
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && navOpen) setNavOpen(false)
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [navOpen])

  const customDef = useMemo(() => makeCustomDef(customSrc), [customSrc])
  const algoList = useMemo(() => [customDef, ...ALGOS], [customDef])
  const def = algoList.find((a) => a.id === algoId) ?? ALGOS[0]

  // 切换到有演示上限的算法时，把当前规模钳回上限内
  useEffect(() => {
    if (def.maxN && n > def.maxN) setN(def.maxN)
  }, [def, n])

  // 切换算法时清空专属输入（独立于 n：拖动规模滑块不清空专属输入）。
  // 例外：深链带来的 spec 要先落地一次（挂载时 setAlgoId 会额外触发一轮 def.id 变化）
  const specFromUrlRef = useRef<string | null>(null)
  useEffect(() => {
    if (specFromUrlRef.current !== null) {
      setSpecText(specFromUrlRef.current)
      specFromUrlRef.current = null
    } else {
      setSpecText('')
    }
  }, [def.id])

  // 深链：?algo=quick&step=120 只在挂载时解析一次。
  const urlAlgoRef = useRef<string | null>(null)
  const urlStepRef = useRef<number | null>(null)
  useEffect(() => {
    const sp = new URLSearchParams(location.search)
    const a = sp.get('algo')
    if (a && algoList.some((x) => x.id === a)) {
      setAlgoId(a)
      urlAlgoRef.current = a
    } else {
      urlAlgoRef.current = algoId
    }
    if (sp.get('compare') === '1') setCompareOn(true)
    const th = sp.get('theme')
    if (th === 'light' || th === 'dark') setTheme(th)
    const st = Number(sp.get('step'))
    if (Number.isFinite(st) && st > 0) urlStepRef.current = st
    // 输入侧参数：自定义数据 / 规模 / 种子 / 数据模式（分享链接一键复现同一画面）
    const md = sp.get('mode')
    if (md && md in MODE_LABEL) setMode(md as InputMode)
    const nn = Number(sp.get('n'))
    if (Number.isFinite(nn) && nn >= 2) setN(Math.min(2000, Math.round(nn)))
    const sd = Number(sp.get('seed'))
    if (Number.isFinite(sd) && sd !== 0) setSeed(Math.round(sd))
    const arrParam = sp.get('arr')
    if (arrParam) {
      setCustomText(arrParam)
      setCustomApplied(arrParam)
    }
    const spText = sp.get('spec')
    if (spText) {
      specFromUrlRef.current = spText
      setSpecText(spText)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 当目标算法的 def.id 就绪后，把 URL 的 step 传给 AlgoPlayer 执行一次
  useEffect(() => {
    if (urlStepRef.current !== null && urlAlgoRef.current === def.id) {
      setPendingStep(urlStepRef.current)
      urlStepRef.current = null
    }
  }, [def.id])

  const grouped = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return CATS.map((c) => ({
      cat: c,
      items: algoList.filter(
        (a) =>
          a.cat === c.id &&
          (!kw || a.name.toLowerCase().includes(kw) || a.blurb.toLowerCase().includes(kw)),
      ),
    })).filter((g) => g.items.length > 0)
  }, [q, algoList])

  /* --------------------------- 构建深链 / 嵌入链接 --------------------------- */
  const buildStateUrl = useCallback(
    (opts: { embed?: boolean } = {}) => {
      const u = new URL(location.href)
      const sp = u.searchParams
      sp.set('algo', def.id)
      sp.set('step', String(stepRef.current))
      sp.set('theme', theme)
      if (def.id === 'custom') sp.set('src', customSrc)
      else sp.delete('src')
      if (def.inputSpec && specText.trim()) sp.set('spec', specText)
      else sp.delete('spec')
      if (def.input === 'array' && !def.inputSpec) {
        sp.set('mode', mode)
        sp.set('n', String(n))
        sp.set('seed', String(seed))
        if (mode === 'custom') sp.set('arr', customApplied)
        else sp.delete('arr')
      } else {
        sp.delete('mode')
        sp.delete('n')
        sp.delete('seed')
        sp.delete('arr')
      }
      if (compareOn && !opts.embed) sp.set('compare', '1')
      else sp.delete('compare')
      if (opts.embed) sp.set('embed', '1')
      else sp.delete('embed')
      sp.delete('minimal')
      return u.toString()
    },
    [def, theme, customSrc, specText, mode, n, seed, customApplied, compareOn],
  )

  const copyText = async (text: string, okMsg: string) => {
    let copied = false
    try {
      await navigator.clipboard.writeText(text)
      copied = true
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        copied = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        copied = false
      }
    }
    const msg = copied ? okMsg : text
    setToast(msg)
    window.setTimeout(() => setToast(''), msg.length > 60 ? 6000 : 2600)
  }

  const shareLink = () =>
    copyText(buildStateUrl({ embed: embedMode }), '链接已复制：打开即可复现当前画面')

  const copyIframe = () => {
    const url = buildStateUrl({ embed: true })
    const html = `<iframe src="${url}" width="100%" height="640" style="border:1px solid #253241;border-radius:12px;" allow="clipboard-write" loading="lazy"></iframe>`
    copyText(html, '已复制 iframe 嵌入代码：可直接粘贴到 Obsidian / Notion / 博客 / 课件')
  }

  const exportPng = async () => {
    try {
      const cap = document.querySelector('.step-caption')?.textContent?.trim() ?? ''
      const totalEl = document.querySelector('.timeline-meta')?.textContent ?? ''
      const m = totalEl.match(/\/\s*(\d+)/)
      const total = m ? Number(m[1]) : stepRef.current
      const file = await exportStageSnapshot(def.name, stepRef.current, total, cap)
      setToast(`已导出高清快照：${file}`)
      window.setTimeout(() => setToast(''), 2600)
    } catch (e) {
      setToast(`导出失败：${e instanceof Error ? e.message : String(e)}`)
      window.setTimeout(() => setToast(''), 3000)
    }
  }

  return (
    <div className={'app' + (embedMode ? ' embed-mode' : '') + (navOpen ? ' nav-open' : '')}>
      {/* ------------------------------- 侧栏（嵌入模式下隐藏） ------------------------------ */}
      {!embedMode && (
        <aside className="sidebar">
          <div className="sidebar-head">
            <div className="brand">
              <span className="brand-mark">λ</span>
              AlgoLab
            </div>
            <div className="search">
              <Icon name="search" size={14} style={{ color: 'var(--fg-dim)' }} />
              <input
                placeholder="搜索算法…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>

          <nav className="algo-list">
            {grouped.map((g) => {
              const collapsed = !q.trim() && collapsedCats.includes(g.cat.id)
              return (
                <div key={g.cat.id}>
                  <button
                    className={'cat-title' + (collapsed ? ' collapsed' : '')}
                    onClick={() =>
                      setCollapsedCats((prev) =>
                        prev.includes(g.cat.id)
                          ? prev.filter((id) => id !== g.cat.id)
                          : [...prev, g.cat.id],
                      )
                    }
                    aria-expanded={!collapsed}
                    title={collapsed ? `展开「${g.cat.name}」` : `收起「${g.cat.name}」`}
                  >
                    <span className="cat-caret" />
                    {g.cat.name}
                    <span className="count">{g.items.length}</span>
                  </button>
                  {!collapsed &&
                    g.items.map((a) => (
                      <button
                        key={a.id}
                        className={'algo-item' + (a.id === algoId ? ' on' : '')}
                        onClick={() => {
                          setAlgoId(a.id)
                          setNavOpen(false)
                        }}
                        title={a.blurb}
                      >
                        <span className="dot" />
                        {a.name}
                      </button>
                    ))}
                </div>
              )
            })}
            {grouped.length === 0 && <div className="empty">没有匹配的算法</div>}
          </nav>

          <div className="sidebar-foot">
            <span>
              <kbd>空格</kbd> 播放
            </span>
            <span>
              <kbd>←</kbd>
              <kbd>→</kbd> 单步
            </span>
            <span>
              <kbd>⇧</kbd> 跳 10
            </span>
          </div>
        </aside>
      )}

      {/* ------------------------------- 主区 ------------------------------ */}
      <div className="main">
        <header className="topbar">
          {!embedMode && (
            <button
              className="icon-btn nav-toggle"
              onClick={() => setNavOpen(true)}
              aria-label="打开算法目录"
              title="算法目录"
            >
              <Icon name="list" />
            </button>
          )}
          {embedMode ? (
            <div className="brand">
              <span className="brand-mark">λ</span>
              <span>AlgoLab</span>
              <span style={{ color: 'var(--fg-dim)', fontWeight: 400 }}>/ {def.name}</span>
            </div>
          ) : (
            <div className="crumb">
              算法可视化 / <b>{def.cat ? CATS.find((c) => c.id === def.cat)?.name : ''}</b> /{' '}
              <b>{def.name}</b>
            </div>
          )}
          <div className="spacer" />
          <div className="seg">
            <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>
              深色
            </button>
            <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>
              浅色
            </button>
          </div>
          {!embedMode && (
            <>
              <button
                className={'btn sm' + (compareOn ? ' primary' : '')}
                onClick={() => setCompareOn((v) => !v)}
                title="同一份输入，多个算法并排跑"
              >
                {compareOn ? '退出对比' : '并排对比'}
              </button>
              <button
                className="btn sm hide-sm"
                onClick={() => {
                  setCompareOn(false)
                  setEmbedMode(true)
                }}
                title="收起左侧目录，切换为极简嵌入视图"
              >
                极简视图
              </button>
            </>
          )}
          {embedMode && (
            <button
              className="btn sm"
              onClick={() => setEmbedMode(false)}
              title="在当前窗口展开左侧算法目录与完整功能"
            >
              完整工作台
            </button>
          )}
          <button
            className="icon-btn"
            title="导出当前画面高清 PNG 快照"
            onClick={exportPng}
          >
            <Icon name="download" />
          </button>
          <button
            className="icon-btn"
            title="复制当前画面链接（算法 / 步骤 / 输入 / 自定义代码全部带上）"
            onClick={shareLink}
          >
            <Icon name="copy" />
          </button>
          {!embedMode && (
            <button
              className="icon-btn hide-sm"
              title="复制 iframe 嵌入代码（?embed=1 极简模式，可嵌入笔记/博客/课件）"
              onClick={copyIframe}
            >
              <Icon name="code" />
            </button>
          )}
          <button
            className="icon-btn"
            title="重置"
            onClick={() => setResetTrigger((x) => x + 1)}
          >
            <Icon name="reset" />
          </button>
        </header>

        {compareOn && !embedMode ? (
          <div className="workspace" style={{ gridTemplateColumns: '1fr' }}>
            <section
              className="stage"
              style={{ borderTop: 'none', display: 'flex', flexDirection: 'column' }}
            >
              <CompareView
                mode={mode}
                n={n}
                seed={seed}
                customApplied={customApplied}
                candidates={algoList.filter((a) => a.input === 'array' && a.cat !== 'custom' && !a.noCompare)}
                ids={cmpIds}
                setIds={setCmpIds}
                onExit={() => setCompareOn(false)}
              />
            </section>
          </div>
        ) : (
          <AlgoPlayer
            def={def}
            mode={mode}
            setMode={setMode}
            n={n}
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
            embed={embedMode}
            globalHotkeys
            initialStep={pendingStep}
            onInitialStepConsumed={() => setPendingStep(null)}
            resetTrigger={resetTrigger}
            onStepChange={(s) => {
              stepRef.current = s
            }}
          />
        )}
      </div>

      {/* 手机端抽屉的遮罩层：点空白处收起目录（桌面端 CSS 隐藏） */}
      {navOpen && !embedMode && <div className="nav-mask" onClick={() => setNavOpen(false)} />}

      {toast && (
        <div className="toast" onClick={() => setToast('')}>
          {toast}
        </div>
      )}
    </div>
  )
}
