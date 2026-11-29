/**
 * 一键自测：tsc 类型检查 + 四套 esbuild 测试（engine / java / syntax / audit）。
 * 用法：npm test            —— 全量
 *       npm test -- audit   —— 只跑某一套
 */
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const TMP = path.join(ROOT, '.tmp')
mkdirSync(TMP, { recursive: true })

const only = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const suites = only.length ? only : ['engine', 'java', 'syntax', 'audit']

const run = (cmd) => execSync(cmd, { cwd: ROOT, stdio: 'inherit' })

console.log('=== tsc --noEmit ===')
run('npx tsc --noEmit')

let failed = 0
for (const name of suites) {
  const out = path.join(TMP, `${name}.test.mjs`)
  console.log(`\n=== ${name}.test ===`)
  try {
    run(`npx esbuild scripts/${name}.test.ts --bundle --platform=node --format=esm --outfile="${out}" --log-level=error`)
    run(`node "${out}"`)
  } catch {
    failed++
  }
}

if (failed) {
  console.log(`\n✗ ${failed} 套测试失败`)
  process.exit(1)
}
console.log(`\n✓ 全部通过（tsc + ${suites.join(' / ')}）`)
