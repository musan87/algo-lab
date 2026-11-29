import type React from 'react'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { SPEEDS, Timeline } from './timeline'

export { SPEEDS, Timeline }

export interface UsePlaybackOptions {
  /** 是否在 window 全局监听快捷键；多实例嵌入时可设为 false 并绑定容器 onKeyDown */
  globalHotkeys?: boolean
}

export function usePlayback(tl: Timeline, opts: UsePlaybackOptions = {}) {
  const globalHotkeys = opts.globalHotkeys ?? true
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [, force] = useReducer((x: number) => x + 1, 0)
  const stepRef = useRef(0)
  stepRef.current = step

  const total = tl.total

  // 切换算法 / 换输入时，时间轴重建，指针归零
  useEffect(() => {
    stepRef.current = 0
    setStep(0)
    setPlaying(false)
  }, [tl])

  const goto = useCallback(
    (n: number) => {
      if (!Number.isFinite(n)) return // NaN/Infinity 一律忽略——任何来源的非法跳转都不许把指针打成 0 假死
      const v = Math.max(0, Math.min(total, n))
      setStep(v)
    },
    [total],
  )

  const advance = useCallback(
    (n: number) => {
      if (!Number.isFinite(n) || n <= 0) return
      const v = Math.min(total, stepRef.current + n)
      stepRef.current = v
      setStep(v)
      if (v >= total) setPlaying(false)
    },
    [total],
  )

  const forward = useCallback(() => {
    setPlaying(false)
    advance(1)
  }, [advance])

  const backward = useCallback(() => {
    setPlaying(false)
    goto(stepRef.current - 1)
  }, [goto])

  const toggle = useCallback(() => {
    if (stepRef.current >= total) {
      setStep(0)
      stepRef.current = 0
      setPlaying(true)
      return
    }
    setPlaying((p) => !p)
  }, [total])

  const reset = useCallback(() => {
    setPlaying(false)
    goto(0)
  }, [goto])

  // 播放循环：1x ≈ 每秒 60 个事件
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    let acc = 0
    const loop = (now: number) => {
      const dt = Math.min(120, now - last)
      last = now
      acc += (dt / 1000) * 60 * speed
      const n = Math.floor(acc)
      if (n > 0) {
        acc -= n
        advance(n)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, advance])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent | React.KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const big = total > 400 ? 20 : 5
      switch (e.key) {
        case ' ':
          e.preventDefault()
          toggle()
          break
        case 'ArrowRight':
          e.preventDefault()
          if (e.shiftKey) advance(big)
          else forward()
          break
        case 'ArrowLeft':
          e.preventDefault()
          if (e.shiftKey) goto(stepRef.current - big)
          else backward()
          break
        case 'Home':
          reset()
          break
        case 'End':
          setPlaying(false)
          goto(total)
          break
      }
    },
    [advance, backward, forward, goto, reset, toggle, total],
  )

  // 全局键盘快捷键
  useEffect(() => {
    if (!globalHotkeys) return
    const onKey = (e: KeyboardEvent) => handleKeyDown(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [globalHotkeys, handleKeyDown])

  const bundle = useMemo(() => tl.at(step), [tl, step])
  // 原地增量推进时对象引用不变，靠这个 tick 强制重绘
  useEffect(() => {
    force()
  }, [step])

  return {
    step,
    total,
    bundle,
    playing,
    speed,
    setSpeed,
    goto,
    forward,
    backward,
    toggle,
    reset,
    setPlaying,
    handleKeyDown,
  }
}
