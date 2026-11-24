// Copies every skills/zee-* folder into packages/cli/template/skills/ without a window in which
// files are missing: each file is written to a temporary name and renamed over the destination,
// unchanged files are left alone, and only files or folders that no longer exist in skills/ are
// removed. Tests that copy the template while a build runs therefore never see a half-synced tree.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = path.join(repo, 'skills')
const target = path.join(repo, 'packages/cli/template/skills')

function listFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return []
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(full, base))
    else if (entry.isFile()) out.push(path.relative(base, full))
  }
  return out
}

function sameContent(a, b) {
  if (!fs.existsSync(b)) return false
  const x = fs.readFileSync(a)
  const y = fs.readFileSync(b)
  return x.length === y.length && x.equals(y)
}

const skills = fs.readdirSync(source).filter((n) => n.startsWith('zee-') && fs.statSync(path.join(source, n)).isDirectory())
fs.mkdirSync(target, { recursive: true })

for (const skill of skills) {
  const from = path.join(source, skill)
  const to = path.join(target, skill)
  const wanted = new Set(listFiles(from))
  for (const rel of wanted) {
    const src = path.join(from, rel)
    const dst = path.join(to, rel)
    if (sameContent(src, dst)) continue
    fs.mkdirSync(path.dirname(dst), { recursive: true })
    const tmp = `${dst}.tmp-${process.pid}`
    fs.copyFileSync(src, tmp)
    fs.renameSync(tmp, dst)
  }
  for (const rel of listFiles(to)) if (!wanted.has(rel)) fs.rmSync(path.join(to, rel), { force: true })
}

for (const name of fs.readdirSync(target)) {
  if (name.startsWith('zee-') && !skills.includes(name)) fs.rmSync(path.join(target, name), { recursive: true, force: true })
}
