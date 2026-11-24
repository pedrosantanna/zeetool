// Packaging check: builds every package, packs engine, app and cli with `pnpm pack`, installs the
// tarballs into a fresh temporary project with npm, then runs `zee-tool init` and `zee-tool validate`.
// Nothing is published. Usage: pnpm pack:check
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGES = ['@zee-tool/engine', '@zee-tool/app', 'zee-tool']

function run(cmd, args, cwd, label) {
  console.log(`\n$ ${cmd} ${args.join(' ')}   (${label})`)
  try {
    return execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  } catch (err) {
    process.stdout.write(String(err.stdout ?? ''))
    process.stderr.write(String(err.stderr ?? ''))
    throw new Error(`${label} failed (exit ${err.status})`)
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zee-pack-check-'))
const packDir = path.join(tmp, 'tarballs')
const project = path.join(tmp, 'project')
fs.mkdirSync(packDir)
fs.mkdirSync(project)
console.log(`Working in ${tmp}`)

run('pnpm', ['-r', 'build'], repo, 'build all packages')

const tarballs = []
for (const pkg of PACKAGES) {
  const before = new Set(fs.readdirSync(packDir))
  run('pnpm', ['--filter', pkg, 'pack', '--pack-destination', packDir], repo, `pack ${pkg}`)
  const created = fs.readdirSync(packDir).filter((f) => !before.has(f) && f.endsWith('.tgz'))
  if (created.length !== 1) throw new Error(`expected one tarball for ${pkg}, found ${created.length}`)
  tarballs.push(path.join(packDir, created[0]))
  console.log(`packed ${created[0]} (${fs.statSync(tarballs.at(-1)).size} bytes)`)
}

fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ name: 'zee-pack-check-project', private: true, version: '0.0.0' }, null, 2))
// --prefer-offline uses cached metadata; a stale cache can miss a recent third-party version (ETARGET),
// so retry once with a normal install against the same registry.
const installArgs = ['install', ...tarballs, '--no-audit', '--no-fund']
let install
try {
  install = run('npm', [...installArgs, '--prefer-offline'], project, 'npm install tarballs')
} catch (err) {
  console.log(`${err.message}; retrying without --prefer-offline`)
  install = run('npm', installArgs, project, 'npm install tarballs (retry)')
}
console.log(install.trim() || '(npm install finished)')

const init = run('npx', ['--no-install', 'zee-tool', 'init'], project, 'zee-tool init')
console.log(init.trim())
const validate = run('npx', ['--no-install', 'zee-tool', 'validate'], project, 'zee-tool validate')
console.log(validate.trim())

for (const dir of ['objects', 'scenes', 'skills']) {
  if (!fs.existsSync(path.join(project, 'zee', dir))) throw new Error(`init did not create zee/${dir}`)
}
console.log(`\nPACK CHECK OK (${tarballs.map((t) => path.basename(t)).join(', ')})`)
console.log(`Temporary files left in ${tmp}`)
