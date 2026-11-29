export type InputMode = 'random' | 'sorted' | 'reverse' | 'nearly' | 'dup' | 'custom'

export const MODE_LABEL: Record<InputMode, string> = {
  random: '随机',
  sorted: '已有序',
  reverse: '逆序',
  nearly: '近乎有序',
  dup: '大量重复',
  custom: '自定义',
}

function mulberry32(a: number) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 生成可视化用的数组：值域 5..99，保证两位数便于阅读 */
export function buildArray(mode: InputMode, n: number, seed: number, custom: string): number[] {
  if (mode === 'custom') {
    const parsed = custom
      .split(/[^0-9.-]+/)
      .map((x) => Number(x))
      .filter((x) => Number.isFinite(x))
      .slice(0, 4096)
    if (parsed.length >= 1) return parsed
  }
  const rnd = mulberry32(seed)
  const size = Math.max(2, n)
  const gen = () => 5 + Math.floor(rnd() * 95)
  const arr = Array.from({ length: size }, gen)
  switch (mode) {
    case 'sorted':
      return arr.sort((a, b) => a - b)
    case 'reverse':
      return arr.sort((a, b) => b - a)
    case 'nearly': {
      const s = arr.sort((a, b) => a - b)
      const swaps = Math.max(1, Math.floor(size * 0.06))
      for (let k = 0; k < swaps; k++) {
        const i = Math.floor(rnd() * (size - 1))
        const tmp = s[i]
        s[i] = s[i + 1]
        s[i + 1] = tmp
      }
      return s
    }
    case 'dup':
      return arr.map(() => 5 + Math.floor(rnd() * 4) * 20)
    default:
      return arr
  }
}
