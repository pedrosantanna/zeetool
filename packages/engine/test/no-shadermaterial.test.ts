import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const thisFile = fileURLToPath(import.meta.url)
const srcDir = resolve(thisFile, '../../src')

function tsFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...tsFiles(full))
    else if (full.endsWith('.ts') && full !== thisFile) out.push(full)
  }
  return out
}

const FORBIDDEN = [/\bShaderMaterial\b/, /\bRawShaderMaterial\b/, /onBeforeCompile/]

describe('engine source uses node materials only', () => {
  it('has TypeScript sources to scan', () => {
    expect(tsFiles(srcDir).length).toBeGreaterThan(0)
  })

  it('never uses ShaderMaterial, RawShaderMaterial or onBeforeCompile', () => {
    const offenders: string[] = []
    for (const file of tsFiles(srcDir)) {
      const text = readFileSync(file, 'utf8')
      for (const re of FORBIDDEN) if (re.test(text)) offenders.push(`${file}: ${re}`)
    }
    expect(offenders).toEqual([])
  })

  it('stage sources exist (guards against scanning an empty tree)', () => {
    expect(tsFiles(join(srcDir, 'stage')).map((f) => f.split('/').pop())).toEqual(
      expect.arrayContaining(['Stage.ts', 'loadMesh.ts']),
    )
  })
})
