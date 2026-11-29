import type { Bundle, Event } from './types'
import type { ViewSpec } from './tracer'
import { applyEvent, cloneBundle, initBundle } from './reducer'

export const SPEEDS = [0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8, 16]

/**
 * 时间轴：init + 事件日志 → 任意 step 的状态
 * 策略：正向短距离推进用「原地增量应用」（O(1)）；
 *      回退/远距离跳转用「最近关键帧 + 重放」（按需懒构建关键帧，避免构造时全量 clone 阻塞主线程）。
 */
export class Timeline {
  readonly total: number
  private readonly init: Bundle
  private readonly events: Event[]
  private readonly kf: { at: number; state: Bundle }[] = []
  private readonly kfInterval: number
  private maxKfAt = 0
  private cursorAt = 0
  private cursorState: Bundle

  constructor(specs: ViewSpec[], events: Event[]) {
    this.init = initBundle(specs)
    this.events = events
    this.total = events.length
    this.cursorState = cloneBundle(this.init)

    // 数据量过大时关闭关键帧，避免多份大数组快照吃掉内存
    let heavy = false
    for (const v of Object.values(this.init.views)) {
      if (v.kind === 'array' && v.values.length > 6000) heavy = true
      if (v.kind === 'matrix' && v.cells.length * v.cells[0].length > 8000) heavy = true
    }
    const steps = events.length
    if (!heavy && steps > 0 && steps <= 200_000) {
      const count = Math.max(2, Math.min(96, Math.ceil(steps / 400)))
      this.kfInterval = Math.max(1, Math.floor(steps / count))
      this.kf.push({ at: 0, state: cloneBundle(this.init) })
      this.maxKfAt = 0
    } else {
      this.kfInterval = 0
    }
  }

  private advanceAndCache(state: Bundle, from: number, to: number): void {
    for (let i = from; i < to; i++) {
      applyEvent(state, this.events[i])
      const step = i + 1
      if (this.kfInterval > 0 && step % this.kfInterval === 0 && step > this.maxKfAt) {
        this.kf.push({ at: step, state: cloneBundle(state) })
        this.maxKfAt = step
      }
    }
  }

  /**
   * 定位到第 step 步的状态。
   *
   * ⚠️ **返回的是内部可变引用**：连续前进（增量 <= 4000 步）时会原地推进同一个
   * Bundle 并返回它。因此不要同时持有两次调用的结果：
   * `const s1 = tl.at(10); const s2 = tl.at(11);` 会让 s1 与 s2 指向同一对象。
   * 播放热路径依赖这一特性避免每帧深拷贝；需要长期持有请改用 snapshotAt()。
   */
  at(step: number): Bundle {
    const s = Math.max(0, Math.min(this.total, step | 0))
    if (s === this.cursorAt) return this.cursorState

    if (s > this.cursorAt && s - this.cursorAt <= 4000) {
      this.advanceAndCache(this.cursorState, this.cursorAt, s)
      this.cursorAt = s
      return this.cursorState
    }

    let base: Bundle
    let from = 0
    if (this.kf.length) {
      let lo = 0
      let hi = this.kf.length - 1
      let k = 0
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (this.kf[mid].at <= s) {
          k = mid
          lo = mid + 1
        } else {
          hi = mid - 1
        }
      }
      base = cloneBundle(this.kf[k].state)
      from = this.kf[k].at
    } else {
      base = cloneBundle(this.init)
    }
    this.advanceAndCache(base, from, s)
    this.cursorAt = s
    this.cursorState = base
    return base
  }

  /** 返回可安全长期持有的独立快照（深拷贝）；供无头 SDK / 同时比较多个步骤的场景使用 */
  snapshotAt(step: number): Bundle {
    return cloneBundle(this.at(step))
  }

  initialState(): Bundle {
    return this.init
  }
}
