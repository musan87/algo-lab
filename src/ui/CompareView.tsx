import { useEffect, useMemo, useRef, useState } from 'react'
import { Tracer } from '../core/tracer'
import { Timeline } from '../core/player'
import type { AlgoDef } from '../algos/types'
import type { ArrayState, VizState } from '../core/types'
import { buildArray, MODE_LABEL, type InputMode } from '../algos/input'
import { ArrayViz } from '../viz/ArrayViz'
import { Icon } from './Icon'

interface Pane {
  def: AlgoDef
  tl: Timeline
  total: number
  final: Record<string, number>
  hasArray: boolean
}

function buildPane(def: AlgoDef, arr: number[]): Pane {
  const t = new Tracer()
  try {
    // 各候选算法按自己的 maxN 截断——串用宿主面板的截断会导致对比规模被当前算法污染
    def.run(t, { arr: arr.slice(0, def.maxN ?? Infinity) })
  } catch {
    /* 单个算法失败不影响其它面板 */
  }
  const hasArray = t.specs.some((s) => s.kind === 'array')
  return { def, tl: new Timeline(t.specs, t.events), total: t.events.length, final: t.counts, hasArray }
}

export function CompareView({
  mode,
  n,
  seed,
  customApplied,
  candidates,
  ids,
  setIds,
  onExit,
}: {
  /** 宿主输入参数：每栏默认沿用，也可单独换数据模式做「同算法不同输入」对比 */
  mode: InputMode
  n: number
  seed: number
  customApplied: string
  candidates: AlgoDef[]
  ids: string[]
  setIds: (v: string[]) => void
  onExit: () => void
}) {
  // 每栏独立的数据模式：默认跟随宿主（不覆盖时即「不同算法同一输入」）
  const [pmodes, setPmodes] = useState<Record<number, InputMode>>({})
  const modeOf = (i: number): InputMode => pmodes[i] ?? mode
  const modeEpoch = Object.values(pmodes).join(',')

  const built = useMemo(
    () =>
      ids
        .map((id, i) => {
          const def = candidates.find((c) => c.id === id) ?? candidates[0]
          if (!def) return null
          const arr = buildArray(modeOf(i), n, seed, customApplied).slice(0, def.maxN ?? Infinity)
          return { pane: buildPane(def, arr), arr }
        })
        .filter((x): x is { pane: Pane; arr: number[] } => !!x),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids.join('|'), modeEpoch, mode, n, seed, customApplied, candidates],
  )
  const panes = built.map((b) => b.pane)

  // 主操作胜出角标：必须「同维度 + 同规模」才有可比性。
  // 跨算法比「比较」和「写入」、或拿 8 个元素比 24 个元素，都会得出荒谬的「最少」。
  const primary = panes.map((p) => {
    const keys = Object.keys(p.final).filter((k) => (p.final[k] ?? 0) > 0)
    const k = (p.final['比较'] ?? 0) > 0 ? '比较' : [...keys].sort((a, b) => (p.final[b] ?? 0) - (p.final[a] ?? 0))[0]
    return k ? { k, v: p.final[k] ?? 0 } : null
  })
  const nOf = (i: number) => built[i]?.arr.length ?? 0
  const sameN = built.length > 1 && built.every((b) => b.arr.length === built[0].arr.length)
  const sameDim = primary.length > 1 && primary.every((x) => !!x && x.k === primary[0]?.k)
  const minV = Math.min(...primary.map((x) => x?.v ?? Infinity))
  const minCount = primary.filter((x) => x && x.v === minV).length
  const comparable = sameN && sameDim && primary.every(Boolean) && minCount === 1
  const winnerIdx = comparable ? primary.findIndex((x) => x !== null && x.v === minV) : -1

  const [prog, setProg] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const progRef = useRef(0)
  progRef.current = prog

  // 各面板事件总数不同，按进度对齐；「一步」取最长面板走 1 个事件
  const maxTotal = Math.max(1, ...panes.map((p) => p.total))
  const stepProg = (dir: 1 | -1) => {
    setPlaying(false)
    const v = Math.max(0, Math.min(1, progRef.current + dir / maxTotal))
    progRef.current = v
    setProg(v)
  }

  useEffect(() => {
    setProg(0)
    progRef.current = 0
    setPlaying(false)
  }, [ids.join('|'), modeEpoch, mode, n, seed, customApplied])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(80, now - last)
      last = now
      const next = Math.min(1, progRef.current + (dt / 6000) * speed)
      progRef.current = next
      setProg(next)
      if (next >= 1) {
        setPlaying(false)
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%' }}>
      <div className="stage-head" style={{ paddingBottom: 4 }}>
        <span className="stage-title">多算法并排对比</span>
        <span className="blurb">
          按进度百分比对齐；每栏可单独换数据模式——固定同一算法、左「随机」右「已有序」，最好/最坏情况一眼见高下。
        </span>
        <button className="btn sm" onClick={onExit}>
          退出对比
        </button>
      </div>

      <div className="cmp-grid">
        {panes.map((p, idx) => {
          const step = Math.round(prog * p.total)
          const b = p.tl.at(step)
          const arrView = Object.values(b.views).find((v): v is ArrayState => v.kind === 'array')
          // 计数维度跟随算法实际用了什么（比较/交换/松弛/搬移…），不再写死「比较/交换」
          const dims = Object.keys(p.final).filter((k) => (p.final[k] ?? 0) > 0)
          return (
            <div className="cmp-card" key={p.def.id + idx}>
              <div className="cmp-head">
                <select
                  className="field"
                  style={{ padding: '2px 6px', fontSize: 11.5, maxWidth: 132 }}
                  value={p.def.id}
                  onChange={(e) => {
                    const next = ids.slice()
                    next[idx] = e.target.value
                    setIds(next)
                  }}
                >
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  className="field"
                  style={{ padding: '2px 6px', fontSize: 11.5, maxWidth: 96 }}
                  value={modeOf(idx)}
                  title="本栏的数据模式：选「已有序」vs「随机」即可对比最好/最坏情况"
                  onChange={(e) => setPmodes((m) => ({ ...m, [idx]: e.target.value as InputMode }))}
                >
                  {(Object.keys(MODE_LABEL) as InputMode[]).map((m) => (
                    <option key={m} value={m}>
                      {MODE_LABEL[m]}
                    </option>
                  ))}
                </select>
                <span className="spacer" />
                {idx === winnerIdx && (
                  <span
                    className="chip green"
                    title={`同维度（${primary[idx]?.k}）且同规模下次数最少`}
                  >
                    最少 {primary[idx]?.k} {primary[idx]?.v}
                  </span>
                )}
                {p.def.maxN !== undefined && n > p.def.maxN && (
                  <span className="chip" title="该算法演示规模有上限，输入已被截断">
                    n = {p.def.maxN}（截断）
                  </span>
                )}
                <span className="chip blue">{p.def.complexity.time}</span>
              </div>
              <div className="cmp-stats">
                {dims.map((k) => (
                  <span key={k}>
                    {k} <b>{b.meta.counts[k] ?? 0}</b>
                  </span>
                ))}
                <span>
                  步 <b>{step}</b>/{p.total}
                </span>
              </div>
              <div style={{ flex: 1, minHeight: 0 }}>
                {arrView ? (
                  <ArrayViz s={arrView} />
                ) : (
                  <div className="empty">该算法没有数组视图</div>
                )}
              </div>
              <div className="cmp-foot">
                {dims.map((k) => (
                  <span key={k}>
                    总计 {k} {p.final[k] ?? 0}
                  </span>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="controls">
        <div className="play-btns">
          <button
            className="pbtn"
            title="回到开头"
            onClick={() => {
              setPlaying(false)
              setProg(0)
              progRef.current = 0
            }}
          >
            <Icon name="first" size={15} />
          </button>
          <button className="pbtn" title="上一步" onClick={() => stepProg(-1)}>
            <Icon name="back" size={15} />
          </button>
          <button
            className="pbtn main"
            onClick={() => {
              if (progRef.current >= 1) {
                setProg(0)
                progRef.current = 0
              }
              setPlaying((v) => !v)
            }}
          >
            <Icon name={playing ? 'pause' : 'play'} size={18} />
          </button>
          <button className="pbtn" title="下一步" onClick={() => stepProg(1)}>
            <Icon name="fwd" size={15} />
          </button>
          <button
            className="pbtn"
            title="跳到结尾"
            onClick={() => {
              setPlaying(false)
              setProg(1)
              progRef.current = 1
            }}
          >
            <Icon name="last" size={15} />
          </button>
        </div>
        <div className="timeline">
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(prog * 1000)}
            onChange={(e) => {
              const v = Number(e.target.value) / 1000
              progRef.current = v
              setProg(v)
            }}
          />
          <div className="timeline-meta">
            <span>进度 {Math.round(prog * 100)}%</span>
            <span>
              n = {n} · {panes.length} 个算法
              {comparable ? '' : ' · 跨维度/跨规模不加角标'}
            </span>
          </div>
        </div>
        <div className="speed-box">
          <span style={{ fontSize: 11.5, color: 'var(--fg-dim)' }}>速度</span>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.1, 0.25, 0.5, 1, 2, 4].map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}

export type { VizState }
