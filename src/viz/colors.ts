import type { HiState } from '../core/types'

export const HI_CSS: Record<HiState, string> = {
  cmp: 'var(--warn)',
  swap: 'var(--swap)',
  ok: 'var(--ok)',
  pivot: 'var(--pivot)',
  active: 'var(--accent)',
  visit: 'var(--visit)',
  path: 'var(--path)',
  dim: 'var(--line-2)',
  err: 'var(--danger)',
}

export const HI_TEXT: Record<HiState, string> = {
  cmp: '比较',
  swap: '写入',
  ok: '就位',
  pivot: '基准',
  active: '当前',
  visit: '已访问',
  path: '解路径',
  dim: '排除',
  err: '冲突',
}

/** 状态 → 填充色（带透明度，保证节点上的文字可读） */
export function fillOf(st?: HiState): string {
  if (!st) return 'var(--bg-3)'
  return `color-mix(in srgb, ${HI_CSS[st]} 26%, var(--bg-1))`
}

export function strokeOf(st?: HiState): string {
  if (!st) return 'var(--line-2)'
  return HI_CSS[st]
}
