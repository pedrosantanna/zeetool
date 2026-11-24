import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runEject } from '../src/commands/eject.js'
import { resolveAppRoot } from '../src/commands/dev.js'
import { runInit } from '../src/commands/init.js'
import { parseArgs } from '../src/index.js'

let tmp: string
beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-eject-')))
})
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true })
})

async function listFiles(dir: string, base = dir): Promise<string[]> {
  const out: string[] = []
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...(await listFiles(full, base)))
    else out.push(path.relative(base, full).split(path.sep).join('/'))
  }
  return out.sort()
}

describe('runEject', () => {
  it('copies the app source without tests, build output or node_modules', async () => {
    const ws = await runInit({ cwd: tmp })
    const r = await runEject({ cwd: tmp })
    expect(r.root).toBe(path.join(ws.root, 'app'))
    const files = await listFiles(r.root)
    for (const f of ['index.html', 'package.json', 'vite.config.ts', 'tsconfig.json', 'EJECTED.md', 'src/main.tsx', 'src/App.tsx', 'src/vite/workspacePlugin.ts']) {
      expect(files).toContain(f)
    }
    expect(files.filter((f) => /(^|\/)(node_modules|dist|dist-node|test|e2e)\//.test(f))).toEqual([])
    for (const f of ['playwright.config.ts', 'vitest.config.ts', 'tsconfig.test.json', 'tsconfig.node.json']) {
      expect(files).not.toContain(f)
    }
  })

  it('rewrites package.json', async () => {
    await runInit({ cwd: tmp })
    const r = await runEject({ cwd: tmp })
    const pkg = JSON.parse(await fs.readFile(path.join(r.root, 'package.json'), 'utf8'))
    const engine = JSON.parse(await fs.readFile(new URL('../../engine/package.json', import.meta.url), 'utf8'))
    expect(pkg.name).toBe('zee-app')
    expect(pkg.private).toBe(true)
    expect(pkg.scripts).toEqual({ dev: 'vite', build: 'vite build' })
    expect(pkg.dependencies['@zee-tool/engine']).toBe(engine.version)
    expect(pkg.dependencies.react).toBeTruthy()
    expect(pkg.dependencies.chokidar).toBeTruthy()
    expect(pkg.devDependencies.vite).toBeTruthy()
    expect(pkg.devDependencies['@vitejs/plugin-react']).toBeTruthy()
    expect(pkg.devDependencies['@tailwindcss/vite']).toBeTruthy()
    expect(pkg.devDependencies.typescript).toBeTruthy()
    expect(pkg.devDependencies.vitest).toBeUndefined()
    expect(pkg.devDependencies['@playwright/test']).toBeUndefined()
    expect(JSON.stringify(pkg)).not.toContain('workspace:')
    expect(pkg.exports).toBeUndefined()
  })

  it('generates a vite config without engine source aliases', async () => {
    await runInit({ cwd: tmp })
    const r = await runEject({ cwd: tmp })
    const cfg = await fs.readFile(path.join(r.root, 'vite.config.ts'), 'utf8')
    expect(cfg).not.toContain('../engine')
    expect(cfg).toContain("./src/vite/workspacePlugin.ts")
    expect(cfg).toContain('ZEE_WORKSPACE')
    expect(cfg).toContain('workspacePlugin(')
    expect(await fs.readFile(path.join(r.root, 'tsconfig.json'), 'utf8')).not.toContain('extends')
    const md = await fs.readFile(path.join(r.root, 'EJECTED.md'), 'utf8')
    expect(md).toContain('--force')
    expect(md).toContain('zee-tool dev')
  })

  it('refuses when zee/app already exists, unless force', async () => {
    const ws = await runInit({ cwd: tmp })
    await runEject({ cwd: tmp })
    await expect(runEject({ cwd: tmp })).rejects.toThrow(
      `zee/app/ already exists at ${path.join(ws.root, 'app')}. Use --force to overwrite.`,
    )
    await fs.writeFile(path.join(ws.root, 'app', 'stale.txt'), 'x')
    await runEject({ cwd: tmp, force: true })
    await expect(fs.stat(path.join(ws.root, 'app', 'index.html'))).resolves.toBeTruthy()
  })

  it('init --eject runs init then eject', async () => {
    const ws = await runInit({ cwd: tmp, eject: true })
    await expect(fs.stat(path.join(ws.root, 'app', 'package.json'))).resolves.toBeTruthy()
    await expect(fs.stat(path.join(ws.root, 'objects'))).resolves.toBeTruthy()
  })
})

describe('resolveAppRoot', () => {
  it('uses zee/app when it exists, else the packaged app', async () => {
    const ws = await runInit({ cwd: tmp })
    const packaged = resolveAppRoot(ws)
    expect(packaged.ejected).toBe(false)
    expect(packaged.root).not.toContain(tmp)
    await runEject({ cwd: tmp })
    expect(resolveAppRoot(ws)).toEqual({ root: path.join(ws.root, 'app'), ejected: true })
  })
})

describe('parseArgs', () => {
  it('knows the eject command', () => {
    expect(parseArgs(['eject', '--force']).command).toBe('eject')
  })
})
