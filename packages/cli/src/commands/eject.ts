import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { WorkspacePaths } from '@zee-tool/engine'
import { resolveWorkspace } from '../workspace/paths.js'

export interface EjectOptions {
  cwd: string
  workspace?: string
  force?: boolean
}

export interface EjectResult {
  /** Absolute path of the ejected app, <ws.root>/app. */
  root: string
  files: string[]
}

const EXCLUDED_TOP = new Set([
  'node_modules',
  'dist',
  'dist-node',
  'dist-types',
  'test',
  'test-results',
  'e2e',
  'playwright.config.ts',
  'vitest.config.ts',
  'tsconfig.test.json',
  'tsconfig.node.json',
  'package.json', // rewritten
  'tsconfig.json', // generated: the packaged one extends the monorepo base config
  'vite.config.ts', // generated
])

const DEV_DEPS = [
  '@tailwindcss/vite',
  '@types/node',
  '@types/react',
  '@types/react-dom',
  '@vitejs/plugin-react',
  'tailwindcss',
  'vite',
] as const

const EJECTED_VITE_CONFIG = `import { defineConfig } from 'vite'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { workspacePlugin } from './src/vite/workspacePlugin.ts'

// \`zee-tool dev\` sets ZEE_WORKSPACE to the zee/ folder. Running \`pnpm dev\` from here
// directly falls back to the parent folder, which is the workspace.
const root = path.resolve(process.env.ZEE_WORKSPACE ?? path.join(import.meta.dirname, '..'))
const workspace = {
  root,
  objects: path.join(root, 'objects'),
  scenes: path.join(root, 'scenes'),
  shaders: path.join(root, 'shaders'),
  presets: path.join(root, 'presets'),
  renders: path.join(root, 'renders'),
  skills: path.join(root, 'skills'),
  config: path.join(root, 'zee.config.ts'),
}

export default defineConfig({
  plugins: [react(), tailwindcss(), workspacePlugin(workspace)],
  server: { port: 3002 },
  build: { chunkSizeWarningLimit: 2048 },
})
`

const EJECTED_TSCONFIG = {
  compilerOptions: {
    strict: true,
    module: 'ESNext',
    moduleResolution: 'Bundler',
    target: 'ES2022',
    lib: ['ES2022', 'DOM'],
    skipLibCheck: true,
    esModuleInterop: true,
    isolatedModules: true,
    forceConsistentCasingInFileNames: true,
    allowImportingTsExtensions: true,
    jsx: 'react-jsx',
    noEmit: true,
    types: ['vite/client'],
  },
  include: ['src', 'vite.config.ts'],
}

function ejectedMd(): string {
  return `# Ejected Zee Tool app

This folder is a copy of the Zee Tool app (\`@zee-tool/app\`), made by \`zee-tool eject\`.
You own it now: edit anything under \`src/\`.

## What was copied
- \`src/\`, \`index.html\`, \`tsconfig.json\` from the packaged app
- \`package.json\` rewritten: name \`zee-app\`, private, scripts \`dev\` and \`build\`, runtime dependencies plus \`@zee-tool/engine\` pinned to the version you ejected from
- \`vite.config.ts\` generated: no engine source aliases (the engine comes from \`node_modules\`), and the workspace plugin imported from \`src/vite/workspacePlugin.ts\`
- Not copied: tests, e2e, Playwright and Vitest configs, build output

## How to run
- \`zee-tool dev\` now serves this folder (\`zee/app/\`) instead of the packaged app and sets \`ZEE_WORKSPACE\`.
- Or run it yourself: \`cd zee/app && npm install && npm run dev\`. \`npm run build\` produces \`dist/\`.

## Updating
Re-eject with \`zee-tool eject --force\`. This replaces everything in \`zee/app/\`, including your edits, so commit first.
To go back to the packaged app, delete \`zee/app/\`.
`
}

async function pathExists(p: string): Promise<boolean> {
  return fs.stat(p).then(() => true, () => false)
}

async function listFiles(dir: string, base = dir): Promise<string[]> {
  const out: string[] = []
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...(await listFiles(full, base)))
    else out.push(path.relative(base, full).split(path.sep).join('/'))
  }
  return out.sort()
}

export async function runEject(opts: EjectOptions): Promise<EjectResult> {
  const ws: WorkspacePaths = resolveWorkspace(opts.cwd, opts.workspace)
  const target = path.join(ws.root, 'app')
  if (await pathExists(target)) {
    if (!opts.force) throw new EjectExistsError(`zee/app/ already exists at ${target}. Use --force to overwrite.`)
    await fs.rm(target, { recursive: true, force: true })
  }

  const appRoot = path.dirname(fileURLToPath(import.meta.resolve('@zee-tool/app/package.json')))
  const appPkg = JSON.parse(await fs.readFile(path.join(appRoot, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
  const enginePkgUrl = import.meta.resolve('@zee-tool/engine/package.json')
  const engineVersion = (JSON.parse(await fs.readFile(fileURLToPath(enginePkgUrl), 'utf8')) as { version: string }).version
  const rootPkg = await fs
    .readFile(path.resolve(appRoot, '../../package.json'), 'utf8')
    .then((s) => JSON.parse(s) as { devDependencies?: Record<string, string> }, () => ({}) as { devDependencies?: Record<string, string> })

  const real = (name: string, spec: string): string => (spec.startsWith('workspace:') ? (name === '@zee-tool/engine' ? engineVersion : '*') : spec)

  const dependencies: Record<string, string> = {}
  for (const [name, spec] of Object.entries(appPkg.dependencies ?? {})) dependencies[name] = real(name, spec)
  dependencies['@zee-tool/engine'] = engineVersion
  const devDependencies: Record<string, string> = {}
  for (const name of DEV_DEPS) {
    const spec = appPkg.devDependencies?.[name]
    if (spec) devDependencies[name] = real(name, spec)
  }
  const ts = rootPkg.devDependencies?.typescript ?? appPkg.devDependencies?.typescript
  devDependencies.typescript = ts ?? '^5.9.3'

  const pkg = {
    name: 'zee-app',
    version: '0.0.0',
    private: true,
    type: 'module',
    scripts: { dev: 'vite', build: 'vite build' },
    dependencies: sortKeys(dependencies),
    devDependencies: sortKeys(devDependencies),
  }

  await fs.cp(appRoot, target, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(appRoot, src)
      if (rel === '') return true
      const top = rel.split(path.sep)[0]!
      return !EXCLUDED_TOP.has(top)
    },
  })
  await fs.writeFile(path.join(target, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  await fs.writeFile(path.join(target, 'tsconfig.json'), JSON.stringify(EJECTED_TSCONFIG, null, 2) + '\n')
  await fs.writeFile(path.join(target, 'vite.config.ts'), EJECTED_VITE_CONFIG)
  await fs.writeFile(path.join(target, 'EJECTED.md'), ejectedMd())
  return { root: target, files: await listFiles(target) }
}

/** Refusal for an existing zee/app/; the CLI maps it to exit code 2. */
export class EjectExistsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EjectExistsError'
  }
}

function sortKeys(o: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)))
}
